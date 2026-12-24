import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createQaRecord,
  dbAddSpacedQuickNote,
  dbAddStudySeconds,
  dbDeleteErrorLog,
  dbDeleteNote,
  dbDeleteSpacedQuickNote,
  dbLogConfusableMiss,
  dbRecordAttempt,
  dbRecordPageSignal,
  dbResolveConfusable,
  dbReviewErrorLog,
  dbReviewNote,
  dbReviewSpacedQuickNote,
  dbSaveErrorLog,
  dbSaveMockResult,
  dbSaveNote,
  dbSaveQaItems,
  dbSetPageCompleted,
  dbSetSetting,
  dbToggleBookmark,
  dbUpsertMastery,
  DEFAULT_WEEKLY_PLAN,
  exportLearnerBackup,
  getLocalDateKey,
  importLearnerBackup,
  loadLearnerSnapshot,
  transitionQaReview,
  type AttemptRecord,
  type BookmarkRecord,
  type ErrorLogEntry,
  type LastLocation,
  type LearnerSnapshot,
  type MasteryItemKind,
  type MockTestResultRecord,
  type NoteRecord,
  type QaItemRecord,
  type WeeklyPlan,
} from '../data/learnerDb';
import { loadManifest, loadMasterData } from '../data/hskLoader';
import type { CourseManifest, MasterData } from '../types/hsk';
import { setGlobalAudioSpeed, type AudioSpeed } from '../utils/audioEngine';
import { setGlobalSoundEnabled } from '../utils/soundEngine';
import { tr, type UiLang } from '../utils/i18n';
import {
  askMandarinQuestion,
  gradeChineseSentenceBatch,
  type BatchSentenceInput,
  type SentenceGradeResult,
} from '../utils/aiGrader';

export interface GradingJob {
  jobKey: string;
  label: string;
  status: 'running' | 'done' | 'error';
  total: number;
  startedAt: number;
}

const EMPTY_SNAPSHOT: LearnerSnapshot = {
  mastery: {},
  attempts: [],
  pageProgress: {},
  confusableMisses: {},
  bookmarks: {},
  notes: [],
  errorLogs: [],
  spacedItems: [],
  qaItems: [],
  studyLogs: {},
  mockResults: [],
  lessonCovers: {},
  examImages: {},
  examTranscripts: {},
  examAnswers: {},
  exerciseState: {},
  lessonLocations: {},
  activeNavTab: 'today',
  weeklyPlan: DEFAULT_WEEKLY_PLAN,
  lastLocation: null,
  showPinyin: false,
  audioSpeed: 1,
  soundEnabled: true,
  uiLang:
    typeof window !== 'undefined' && window.localStorage.getItem('mandarin_ui_lang') === 'en'
      ? 'en'
      : 'vi',
};

interface LearnerContextValue {
  ready: boolean;
  loadError: string | null;
  manifest: CourseManifest | null;
  master: MasterData | null;
  snapshot: LearnerSnapshot;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  showPinyin: boolean;
  togglePinyin: () => void;
  audioSpeed: AudioSpeed;
  setAudioSpeed: (s: AudioSpeed) => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  uiLang: UiLang;
  setUiLang: (lang: UiLang) => void;
  timerRunning: boolean;
  timerActive: boolean;
  todayTotalSeconds: number;
  toggleTimer: () => void;
  logManualMinutes: (mins: number) => Promise<void>;
  updateWeeklyPlan: (plan: WeeklyPlan) => Promise<void>;
  setLessonCover: (lessonId: string, dataUrl: string | null) => Promise<void>;
  setExamImage: (slotKey: string, dataUrl: string | null) => Promise<void>;
  setExamTranscript: (slotKey: string, text: string) => Promise<void>;
  setExamAnswer: (slotKey: string, answer: string) => Promise<void>;
  getExerciseState: <T>(key: string, fallback: T) => T;
  setExerciseState: (key: string, value: unknown) => void;
  setLessonLocation: (lessonId: string, partId: string, pageId: string) => void;
  setActiveNavTab: (tab: string) => void;
  gradingJobs: Record<string, GradingJob>;
  runBatchSentenceGrading: (params: {
    jobKey: string;
    label: string;
    lessonId?: string;
    items: BatchSentenceInput[];
    onResultsReady?: (results: SentenceGradeResult[]) => void;
  }) => Promise<SentenceGradeResult[]>;
  markMastery: (params: {
    itemId: string;
    kind: MasteryItemKind;
    glyph: string;
    pinyin?: string;
    meaning?: string;
    meaningVi?: string;
    meaningEn?: string;
    lessonId?: string;
    outcome?: 'pass' | 'close' | 'wrong' | 'encounter';
    allowSameDayAdvance?: boolean;
    enrollInReview?: boolean;
    skipWrongIncrement?: boolean;
  }) => Promise<void>;
  logAttempt: (attempt: Omit<AttemptRecord, 'id' | 'updatedAt'>) => Promise<void>;
  recordPageSignal: (
    lessonId: string,
    partId: string,
    pageId: string,
    signal: string,
    requiredCount: number
  ) => Promise<void>;
  markPageComplete: (lessonId: string, partId: string, pageId: string, completed?: boolean) => Promise<void>;
  updateLastLocation: (loc: LastLocation) => Promise<void>;
  logConfusableMiss: (params: {
    itemAId: string;
    itemBId: string;
    itemA: string;
    itemB: string;
    noteVi: string;
  }) => Promise<void>;
  resolveConfusable: (pairKey: string) => Promise<void>;
  toggleSaved: (item: Omit<BookmarkRecord, 'key' | 'createdAt'>) => Promise<boolean>;
  isSaved: (kind: BookmarkRecord['kind'], id: string) => boolean;
  upsertNote: (note: Omit<NoteRecord, 'updatedAt' | 'reviewStageIndex' | 'inReview'>) => Promise<void>;
  reviewNote: (id: string, outcome: 'pass' | 'wrong' | 'snooze') => Promise<void>;
  removeNote: (id: string) => Promise<void>;
  upsertErrorLog: (
    entry: Omit<
      ErrorLogEntry,
      'createdAt' | 'updatedAt' | 'reviewStageIndex' | 'nextReviewDate' | 'lastReviewedDate' | 'inReview'
    > & { createdAt?: number }
  ) => Promise<void>;
  reviewErrorLog: (id: string, outcome: 'pass' | 'wrong' | 'snooze') => Promise<void>;
  removeErrorLog: (id: string) => Promise<void>;
  addQuickNote: (text: string, title?: string) => Promise<void>;
  reviewQuickNote: (id: string, outcome: 'pass' | 'wrong' | 'snooze') => Promise<void>;
  removeQuickNote: (id: string) => Promise<void>;
  askAndSaveQuestion: (params: {
    question: string;
    lessonId?: string;
    contextLabel?: string;
  }) => Promise<QaItemRecord>;
  reviewQaItem: (id: string, outcome: 'pass' | 'wrong' | 'snooze') => Promise<void>;
  removeQaItem: (id: string) => Promise<void>;
  saveMockResult: (res: Omit<MockTestResultRecord, 'id'>) => Promise<void>;
  exportBackup: () => Promise<string>;
  importBackup: (json: string) => Promise<void>;
}

const LearnerContext = createContext<LearnerContextValue | null>(null);

export function LearnerProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [manifest, setManifest] = useState<CourseManifest | null>(null);
  const [master, setMaster] = useState<MasterData | null>(null);
  const [snapshot, setSnapshot] = useState<LearnerSnapshot>(EMPTY_SNAPSHOT);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [timerRunning, setTimerRunning] = useState(true);
  const [userActive, setUserActive] = useState(true);
  const [liveExtraSeconds, setLiveExtraSeconds] = useState(0);
  const [gradingJobs, setGradingJobs] = useState<Record<string, GradingJob>>({});
  const snapshotRef = useRef<LearnerSnapshot>(EMPTY_SNAPSHOT);
  snapshotRef.current = snapshot;

  const toastTimerRef = useRef<number | null>(null);
  const unsavedSecRef = useRef(0);
  const lastActivityRef = useRef(Date.now());
  const windowFocusedRef = useRef(typeof document !== 'undefined' ? !document.hidden : true);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2400);
  }, []);

  useEffect(() => {
    Promise.all([loadManifest(), loadMasterData(), loadLearnerSnapshot()])
      .then(([man, mast, snap]) => {
        setManifest(man);
        setMaster(mast);
        setSnapshot(snap);
        setGlobalAudioSpeed(snap.audioSpeed);
        setGlobalSoundEnabled(snap.soundEnabled);
        if (typeof document !== 'undefined') document.documentElement.lang = snap.uiLang;
        setReady(true);
      })
      .catch((err) => setLoadError(String(err)));
  }, []);

  const flushStudySeconds = useCallback(() => {
    if (unsavedSecRef.current <= 0) return;
    const delta = unsavedSecRef.current;
    unsavedSecRef.current = 0;
    setLiveExtraSeconds((s) => Math.max(0, s - delta));
    dbAddStudySeconds(delta).then((log) => {
      setSnapshot((prev) => ({
        ...prev,
        studyLogs: { ...prev.studyLogs, [log.dateKey]: log },
      }));
    });
  }, []);

  // Track active user presence: tab visibility, window focus, mouse/keyboard/scroll/touch, and playing audio
  useEffect(() => {
    const IDLE_LIMIT_MS = 60_000;
    let lastThrottle = 0;

    const markActive = () => {
      const now = Date.now();
      if (now - lastThrottle < 1000) return;
      lastThrottle = now;
      lastActivityRef.current = now;
      if (!document.hidden && windowFocusedRef.current) {
        setUserActive(true);
      }
    };

    const onFocus = () => {
      windowFocusedRef.current = true;
      lastActivityRef.current = Date.now();
      if (!document.hidden) setUserActive(true);
    };

    const onBlur = () => {
      windowFocusedRef.current = false;
      setUserActive(false);
      flushStudySeconds();
    };

    const onVis = () => {
      if (document.hidden) {
        windowFocusedRef.current = false;
        setUserActive(false);
        flushStudySeconds();
      } else {
        windowFocusedRef.current = document.hasFocus();
        lastActivityRef.current = Date.now();
        if (windowFocusedRef.current) setUserActive(true);
      }
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'pointerdown'] as const;
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('beforeunload', flushStudySeconds);

    const idleCheck = window.setInterval(() => {
      const anyAudioPlaying = Array.from(document.querySelectorAll('audio')).some(
        (el) => !el.paused && !el.ended
      );
      if (anyAudioPlaying && !document.hidden) {
        lastActivityRef.current = Date.now();
        setUserActive(true);
        return;
      }
      const isIdle = Date.now() - lastActivityRef.current > IDLE_LIMIT_MS;
      const shouldBeActive = !document.hidden && windowFocusedRef.current && !isIdle;
      setUserActive((prev) => {
        if (prev && !shouldBeActive) flushStudySeconds();
        return shouldBeActive;
      });
    }, 3000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('beforeunload', flushStudySeconds);
      window.clearInterval(idleCheck);
    };
  }, [flushStudySeconds]);

  const timerActive = timerRunning && userActive;

  useEffect(() => {
    if (!timerActive) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      unsavedSecRef.current += 1;
      setLiveExtraSeconds((s) => s + 1);
      if (unsavedSecRef.current >= 15) {
        flushStudySeconds();
      }
    }, 1000);
    return () => {
      window.clearInterval(id);
      flushStudySeconds();
    };
  }, [timerActive, flushStudySeconds]);

  const todayKey = getLocalDateKey();
  const todayTotalSeconds = (snapshot.studyLogs[todayKey]?.secondsStudied ?? 0) + liveExtraSeconds;

  const toggleTimer = useCallback(() => {
    lastActivityRef.current = Date.now();
    windowFocusedRef.current = true;
    setUserActive(true);
    setTimerRunning((r) => !r);
  }, []);

  const logManualMinutes = useCallback(
    async (mins: number) => {
      const log = await dbAddStudySeconds(mins * 60);
      setSnapshot((prev) => ({
        ...prev,
        studyLogs: { ...prev.studyLogs, [log.dateKey]: log },
      }));
      showToast(
        tr(snapshotRef.current.uiLang, `Đã thêm +${mins} phút`, `Added +${mins} min`)
      );
    },
    [showToast]
  );

  const updateWeeklyPlan = useCallback(async (plan: WeeklyPlan) => {
    await dbSetSetting('weeklyPlan', plan);
    setSnapshot((prev) => ({ ...prev, weeklyPlan: plan }));
  }, []);

  const setLessonCover = useCallback(async (lessonId: string, dataUrl: string | null) => {
    setSnapshot((prev) => {
      const nextCovers = { ...prev.lessonCovers };
      if (dataUrl) nextCovers[lessonId] = dataUrl;
      else delete nextCovers[lessonId];
      dbSetSetting('lessonCovers', nextCovers);
      return { ...prev, lessonCovers: nextCovers };
    });
  }, []);

  const setExamImage = useCallback(async (slotKey: string, dataUrl: string | null) => {
    setSnapshot((prev) => {
      const next = { ...prev.examImages };
      if (dataUrl) next[slotKey] = dataUrl;
      else delete next[slotKey];
      dbSetSetting('examImages', next);
      return { ...prev, examImages: next };
    });
  }, []);

  const setExamTranscript = useCallback(async (slotKey: string, text: string) => {
    setSnapshot((prev) => {
      const next = { ...prev.examTranscripts };
      if (text.trim()) next[slotKey] = text;
      else delete next[slotKey];
      dbSetSetting('examTranscripts', next);
      return { ...prev, examTranscripts: next };
    });
  }, []);

  const setExamAnswer = useCallback(async (slotKey: string, answer: string) => {
    setSnapshot((prev) => {
      const next = { ...prev.examAnswers };
      if (answer.trim()) next[slotKey] = answer.trim().toUpperCase();
      else delete next[slotKey];
      dbSetSetting('examAnswers', next);
      return { ...prev, examAnswers: next };
    });
  }, []);

  const getExerciseState = useCallback(<T,>(key: string, fallback: T): T => {
    const val = snapshotRef.current.exerciseState?.[key];
    return val !== undefined ? (val as T) : fallback;
  }, []);

  const setExerciseState = useCallback((key: string, value: unknown) => {
    setSnapshot((prev) => {
      const next = { ...prev.exerciseState, [key]: value };
      dbSetSetting('exerciseState', next);
      return { ...prev, exerciseState: next };
    });
  }, []);

  const setLessonLocation = useCallback((lessonId: string, partId: string, pageId: string) => {
    setSnapshot((prev) => {
      const cur = prev.lessonLocations[lessonId];
      if (cur && cur.partId === partId && cur.pageId === pageId) return prev;
      const next = { ...prev.lessonLocations, [lessonId]: { partId, pageId } };
      dbSetSetting('lessonLocations', next);
      return { ...prev, lessonLocations: next };
    });
  }, []);

  const setActiveNavTab = useCallback((tab: string) => {
    setSnapshot((prev) => {
      if (prev.activeNavTab === tab) return prev;
      dbSetSetting('activeNavTab', tab);
      return { ...prev, activeNavTab: tab };
    });
  }, []);

  const runBatchSentenceGrading = useCallback(
    async (params: {
      jobKey: string;
      label: string;
      lessonId?: string;
      items: BatchSentenceInput[];
      onResultsReady?: (results: SentenceGradeResult[]) => void;
    }): Promise<SentenceGradeResult[]> => {
      setGradingJobs((prev) => ({
        ...prev,
        [params.jobKey]: {
          jobKey: params.jobKey,
          label: params.label,
          status: 'running',
          total: params.items.length,
          startedAt: Date.now(),
        },
      }));

      try {
        const results = await gradeChineseSentenceBatch(params.items, snapshotRef.current.uiLang);

        // Persist grades into exerciseState even if user switched tabs!
        const gradeMap = Object.fromEntries(results.map((r) => [r.item_id, r]));
        setSnapshot((prev) => {
          const existing = (prev.exerciseState[params.jobKey] as Record<string, unknown>) || {};
          const nextState = {
            ...prev.exerciseState,
            [params.jobKey]: {
              ...existing,
              grades: gradeMap,
              gradedAt: Date.now(),
              frozen: true,
            },
          };
          dbSetSetting('exerciseState', nextState);
          return { ...prev, exerciseState: nextState };
        });

        // Enroll any non-pass sentence into unified SRS automatically
        for (const r of results) {
          const src = params.items.find((it) => it.item_id === r.item_id);
          if (!src) continue;
          const ok = r.status === 'pass';
          await dbRecordAttempt({
            skill: 'grammar',
            exType: 'sentence_grading',
            lessonId: params.lessonId,
            itemId: r.item_id,
            correct: ok,
          });
          if (!ok && (src.sampleAnswer || src.userSentence.trim())) {
            const rec = await dbUpsertMastery({
              itemId: `sent_${params.jobKey}_${r.item_id}`,
              kind: 'sentence',
              glyph: src.sampleAnswer || src.userSentence.trim(),
              meaning: src.prompt,
              lessonId: params.lessonId,
              outcome: 'wrong',
              enrollInReview: true,
            });
            setSnapshot((prev) => ({
              ...prev,
              mastery: { ...prev.mastery, [rec.itemId]: rec },
            }));
          }
        }

        params.onResultsReady?.(results);
        setGradingJobs((prev) => {
          const next = { ...prev };
          delete next[params.jobKey];
          return next;
        });
        showToast(
          tr(
            snapshotRef.current.uiLang,
            `Đã chấm xong: ${params.label}`,
            `Grading complete: ${params.label}`
          )
        );
        return results;
      } catch {
        setGradingJobs((prev) => {
          const next = { ...prev };
          delete next[params.jobKey];
          return next;
        });
        showToast(
          tr(
            snapshotRef.current.uiLang,
            'Chấm câu bị gián đoạn, thử lại nhé',
            'Grading was interrupted, please try again'
          )
        );
        return [];
      }
    },
    [showToast]
  );

  const togglePinyin = useCallback(() => {
    setSnapshot((prev) => {
      const next = !prev.showPinyin;
      dbSetSetting('showPinyin', next);
      return { ...prev, showPinyin: next };
    });
  }, []);

  const setAudioSpeed = useCallback((speed: AudioSpeed) => {
    setGlobalAudioSpeed(speed);
    dbSetSetting('audioSpeed', speed);
    setSnapshot((prev) => ({ ...prev, audioSpeed: speed }));
  }, []);

  const toggleSound = useCallback(() => {
    setSnapshot((prev) => {
      const next = !prev.soundEnabled;
      setGlobalSoundEnabled(next);
      dbSetSetting('soundEnabled', next);
      return { ...prev, soundEnabled: next };
    });
  }, []);

  const setUiLang = useCallback(
    (lang: UiLang) => {
      dbSetSetting('uiLang', lang);
      if (typeof window !== 'undefined') window.localStorage.setItem('mandarin_ui_lang', lang);
      if (typeof document !== 'undefined') document.documentElement.lang = lang;
      setSnapshot((prev) => ({ ...prev, uiLang: lang }));
      showToast(lang === 'en' ? 'Switched to English' : 'Đã chuyển sang Tiếng Việt');
    },
    [showToast]
  );

  const markMastery = useCallback(async (params: Parameters<typeof dbUpsertMastery>[0]) => {
    const rec = await dbUpsertMastery(params);
    setSnapshot((prev) => ({
      ...prev,
      mastery: { ...prev.mastery, [rec.itemId]: rec },
    }));
  }, []);

  const logAttempt = useCallback(async (attempt: Omit<AttemptRecord, 'id' | 'updatedAt'>) => {
    const rec = await dbRecordAttempt(attempt);
    setSnapshot((prev) => ({ ...prev, attempts: [...prev.attempts, rec] }));
  }, []);

  const recordPageSignal = useCallback(
    async (lessonId: string, partId: string, pageId: string, signal: string, requiredCount: number) => {
      const rec = await dbRecordPageSignal(lessonId, partId, pageId, signal, requiredCount);
      setSnapshot((prev) => ({
        ...prev,
        pageProgress: { ...prev.pageProgress, [rec.key]: rec },
      }));
    },
    []
  );

  const markPageComplete = useCallback(
    async (lessonId: string, partId: string, pageId: string, completed = true) => {
      const rec = await dbSetPageCompleted(lessonId, partId, pageId, completed);
      setSnapshot((prev) => ({
        ...prev,
        pageProgress: { ...prev.pageProgress, [rec.key]: rec },
      }));
    },
    []
  );

  const updateLastLocation = useCallback(async (loc: LastLocation) => {
    await dbSetSetting('lastLocation', loc);
    setSnapshot((prev) => ({ ...prev, lastLocation: loc }));
  }, []);

  const logConfusableMiss = useCallback(async (params: Parameters<typeof dbLogConfusableMiss>[0]) => {
    const rec = await dbLogConfusableMiss(params);
    setSnapshot((prev) => ({
      ...prev,
      confusableMisses: { ...prev.confusableMisses, [rec.pairKey]: rec },
    }));
  }, []);

  const resolveConfusable = useCallback(async (pairKey: string) => {
    await dbResolveConfusable(pairKey);
    setSnapshot((prev) => {
      const copy = { ...prev.confusableMisses };
      delete copy[pairKey];
      return { ...prev, confusableMisses: copy };
    });
  }, []);

  const toggleSaved = useCallback(
    async (item: Omit<BookmarkRecord, 'key' | 'createdAt'>) => {
      const res = await dbToggleBookmark(item);
      const key = `${item.kind}:${item.id}`;
      setSnapshot((prev) => {
        const copy = { ...prev.bookmarks };
        if (res.saved && res.record) copy[key] = res.record;
        else delete copy[key];
        return { ...prev, bookmarks: copy };
      });
      showToast(
        res.saved
          ? tr(snapshotRef.current.uiLang, 'Đã lưu', 'Saved')
          : tr(snapshotRef.current.uiLang, 'Đã bỏ lưu', 'Removed from collection')
      );
      return res.saved;
    },
    [showToast]
  );

  const isSaved = useCallback(
    (kind: BookmarkRecord['kind'], id: string) => Boolean(snapshot.bookmarks[`${kind}:${id}`]),
    [snapshot.bookmarks]
  );

  const upsertNote = useCallback(
    async (note: Omit<NoteRecord, 'updatedAt' | 'reviewStageIndex' | 'inReview'>) => {
      const rec = await dbSaveNote(note);
      setSnapshot((prev) => ({
        ...prev,
        notes: [rec, ...prev.notes.filter((n) => n.id !== rec.id)],
      }));
      showToast(tr(snapshotRef.current.uiLang, 'Đã lưu ghi chú', 'Note saved'));
    },
    [showToast]
  );

  const reviewNote = useCallback(async (id: string, outcome: 'pass' | 'wrong' | 'snooze') => {
    const rec = await dbReviewNote(id, outcome);
    if (!rec) return;
    setSnapshot((prev) => ({ ...prev, notes: prev.notes.map((n) => (n.id === id ? rec : n)) }));
  }, []);

  const removeNote = useCallback(async (id: string) => {
    await dbDeleteNote(id);
    setSnapshot((prev) => ({ ...prev, notes: prev.notes.filter((n) => n.id !== id) }));
  }, []);

  const upsertErrorLog = useCallback(
    async (entry: Parameters<typeof dbSaveErrorLog>[0]) => {
      const rec = await dbSaveErrorLog(entry);
      setSnapshot((prev) => ({
        ...prev,
        errorLogs: [rec, ...prev.errorLogs.filter((e) => e.id !== rec.id)],
      }));
      showToast(tr(snapshotRef.current.uiLang, 'Đã lưu vào Danh sách lỗi', 'Added to Error Log'));
    },
    [showToast]
  );

  const reviewErrorLog = useCallback(async (id: string, outcome: 'pass' | 'wrong' | 'snooze') => {
    const rec = await dbReviewErrorLog(id, outcome);
    if (!rec) return;
    setSnapshot((prev) => ({
      ...prev,
      errorLogs: prev.errorLogs.map((e) => (e.id === id ? rec : e)),
    }));
  }, []);

  const removeErrorLog = useCallback(async (id: string) => {
    await dbDeleteErrorLog(id);
    setSnapshot((prev) => ({ ...prev, errorLogs: prev.errorLogs.filter((e) => e.id !== id) }));
  }, []);

  const addQuickNote = useCallback(
    async (text: string, title?: string) => {
      const rec = await dbAddSpacedQuickNote(text, title);
      setSnapshot((prev) => ({ ...prev, spacedItems: [rec, ...prev.spacedItems] }));
      showToast(tr(snapshotRef.current.uiLang, 'Đã thêm ghi chú', 'Quick note added'));
    },
    [showToast]
  );

  const reviewQuickNote = useCallback(async (id: string, outcome: 'pass' | 'wrong' | 'snooze') => {
    const rec = await dbReviewSpacedQuickNote(id, outcome);
    if (!rec) return;
    setSnapshot((prev) => ({
      ...prev,
      spacedItems: prev.spacedItems.map((s) => (s.id === id ? rec : s)),
    }));
  }, []);

  const removeQuickNote = useCallback(async (id: string) => {
    await dbDeleteSpacedQuickNote(id);
    setSnapshot((prev) => ({ ...prev, spacedItems: prev.spacedItems.filter((s) => s.id !== id) }));
  }, []);

  const askAndSaveQuestion = useCallback(
    async (params: { question: string; lessonId?: string; contextLabel?: string }) => {
      const generated = await askMandarinQuestion(
        params.question,
        snapshotRef.current.uiLang,
        params.contextLabel
      );
      const rec = createQaRecord({
        question: params.question.trim(),
        title: generated.title,
        note: generated.note,
        exercises: generated.exercises,
        lessonId: params.lessonId,
        contextLabel: params.contextLabel,
      });
      const nextItems = [rec, ...(snapshotRef.current.qaItems ?? [])];
      await dbSaveQaItems(nextItems);
      setSnapshot((prev) => ({ ...prev, qaItems: nextItems }));
      return rec;
    },
    []
  );

  const reviewQaItem = useCallback(async (id: string, outcome: 'pass' | 'wrong' | 'snooze') => {
    const nextItems = (snapshotRef.current.qaItems ?? []).map((q) =>
      q.id === id ? transitionQaReview(q, outcome) : q
    );
    await dbSaveQaItems(nextItems);
    setSnapshot((prev) => ({ ...prev, qaItems: nextItems }));
  }, []);

  const removeQaItem = useCallback(async (id: string) => {
    const nextItems = (snapshotRef.current.qaItems ?? []).filter((q) => q.id !== id);
    await dbSaveQaItems(nextItems);
    setSnapshot((prev) => ({ ...prev, qaItems: nextItems }));
  }, []);

  const saveMockResult = useCallback(
    async (res: Omit<MockTestResultRecord, 'id'>) => {
      const rec = await dbSaveMockResult(res);
      setSnapshot((prev) => ({ ...prev, mockResults: [rec, ...prev.mockResults] }));
      showToast(tr(snapshotRef.current.uiLang, 'Đã lưu kết quả bài thi', 'Test result saved'));
    },
    [showToast]
  );

  const importBackup = useCallback(
    async (json: string) => {
      const snap = await importLearnerBackup(json);
      setSnapshot(snap);
      showToast(tr(snapshotRef.current.uiLang, 'Đã khôi phục dữ liệu', 'Backup restored'));
    },
    [showToast]
  );

  return (
    <LearnerContext.Provider
      value={{
        ready,
        loadError,
        manifest,
        master,
        snapshot,
        toastMessage,
        showToast,
        showPinyin: snapshot.showPinyin,
        togglePinyin,
        audioSpeed: snapshot.audioSpeed,
        setAudioSpeed,
        soundEnabled: snapshot.soundEnabled,
        toggleSound,
        uiLang: snapshot.uiLang,
        setUiLang,
        timerRunning,
        timerActive,
        todayTotalSeconds,
        toggleTimer,
        logManualMinutes,
        updateWeeklyPlan,
        setLessonCover,
        setExamImage,
        setExamTranscript,
        setExamAnswer,
        getExerciseState,
        setExerciseState,
        setLessonLocation,
        setActiveNavTab,
        gradingJobs,
        runBatchSentenceGrading,
        markMastery,
        logAttempt,
        recordPageSignal,
        markPageComplete,
        updateLastLocation,
        logConfusableMiss,
        resolveConfusable,
        toggleSaved,
        isSaved,
        upsertNote,
        reviewNote,
        removeNote,
        upsertErrorLog,
        reviewErrorLog,
        removeErrorLog,
        addQuickNote,
        reviewQuickNote,
        removeQuickNote,
        askAndSaveQuestion,
        reviewQaItem,
        removeQaItem,
        saveMockResult,
        exportBackup: exportLearnerBackup,
        importBackup,
      }}
    >
      {children}
    </LearnerContext.Provider>
  );
}

export function useLearner(): LearnerContextValue {
  const ctx = useContext(LearnerContext);
  if (!ctx) throw new Error('useLearner must be used inside LearnerProvider');
  return ctx;
}
