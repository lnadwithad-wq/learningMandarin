import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  computeNextReviewTransition,
  getLocalDateKey,
  isSrDueToday,
  SR_GRADUATED_STAGE,
  SR_INTERVALS,
} from '../utils/spacedRepetition';
import type { AudioSpeed } from '../utils/audioEngine';
import type { UiLang } from '../utils/i18n';

export { getLocalDateKey, isSrDueToday, SR_GRADUATED_STAGE, SR_INTERVALS };

export type MasteryStage = 1 | 2 | 3 | 4 | 5;
export type MasteryItemKind =
  | 'radical'
  | 'character'
  | 'vocab'
  | 'grammar'
  | 'speaking'
  | 'sentence';
export type SkillCategory =
  | 'listening'
  | 'speaking'
  | 'reading'
  | 'radicals'
  | 'characters'
  | 'grammar';

export type ErrorSkill = 'listening' | 'speaking' | 'reading' | 'writing';

export const ERROR_SKILL_LABELS: Record<ErrorSkill, string> = {
  listening: 'Nghe',
  speaking: 'Nói',
  reading: 'Đọc',
  writing: 'Chữ Hán & Viết',
};

export const ERROR_CATEGORIES: Record<ErrorSkill, string[]> = {
  listening: ['Thanh điệu', 'Phân biệt âm', 'Từ vựng nghe', 'Ngữ cảnh'],
  speaking: ['Thanh điệu', 'Phát âm', 'Biến điệu', 'Trôi chảy', 'Diễn đạt tự nhiên'],
  reading: ['Nhận diện chữ', 'Chữ dễ nhầm', 'Ngữ pháp', 'Đọc hiểu'],
  writing: ['Bút thuận', 'Bộ thủ', 'Sai nét chữ', 'Trật tự câu', 'Ngữ pháp'],
};

export const ALL_ERROR_CATEGORIES = Array.from(
  new Set(Object.values(ERROR_CATEGORIES).flat())
);

export const MASTERY_LABELS: Record<MasteryStage, { code: string; title: string; desc: string }> = {
  1: { code: '01', title: 'Mới gặp', desc: 'Đã gặp mục này trong bài học.' },
  2: { code: '02', title: 'Nhận diện', desc: 'Nhận ra mặt chữ, bộ thủ hoặc nghĩa.' },
  3: { code: '03', title: 'Nhớ có gợi ý', desc: 'Nhớ được khi có ngữ cảnh hoặc gợi ý.' },
  4: { code: '04', title: 'Tự nhớ độc lập', desc: 'Nghe, đọc hoặc viết đúng không cần gợi ý.' },
  5: { code: '05', title: 'Thành thạo', desc: 'Hoàn thành chu kỳ ôn tập ngắt quãng.' },
};

export interface MasteryRecord {
  itemId: string;
  kind: MasteryItemKind;
  glyph: string;
  pinyin?: string;
  meaning?: string;
  meaningVi?: string;
  meaningEn?: string;
  lessonId?: string;
  stage: MasteryStage;
  correctCount: number;
  wrongCount: number;
  reviewStageIndex: number;
  nextReviewDate?: string;
  lastReviewedDate?: string;
  inReview: boolean;
  updatedAt: number;
}

export interface AttemptRecord {
  id: string;
  skill: SkillCategory;
  exType: string;
  lessonId?: string;
  itemId?: string;
  correct: boolean;
  updatedAt: number;
}

export interface PageProgressRecord {
  key: string; // `${lessonId}:${partId}:${pageId}`
  lessonId: string;
  partId: string;
  pageId: string;
  completed: boolean;
  /** Automatic milestone signals hit on this page (e.g. 'audio_dialogue', 'audio_vocab', 'match', 'done') */
  signals?: string[];
  updatedAt: number;
}

export interface ConfusableMissRecord {
  pairKey: string;
  itemAId: string;
  itemBId: string;
  itemA: string;
  itemB: string;
  noteVi: string;
  missCount: number;
  updatedAt: number;
}

export interface BookmarkRecord {
  key: string;
  kind: MasteryItemKind | 'sentence';
  id: string;
  title: string;
  subtitle: string;
  lessonId?: string;
  createdAt: number;
}

export interface NoteRecord {
  id: string;
  title: string;
  content: string;
  lessonId?: string;
  contextLabel?: string;
  reviewStageIndex: number;
  nextReviewDate?: string;
  lastReviewedDate?: string;
  inReview: boolean;
  updatedAt: number;
}

export interface ErrorLogEntry {
  id: string;
  skill: ErrorSkill;
  category: string;
  problem: string;
  fix: string;
  takeaway: string;
  lessonId?: string;
  contextLabel?: string;
  reviewStageIndex: number;
  nextReviewDate?: string;
  lastReviewedDate?: string;
  inReview: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SpacedQuickNote {
  id: string;
  title?: string;
  text: string;
  reviewStageIndex: number;
  nextReviewDate?: string;
  lastReviewedDate?: string;
  inReview: boolean;
  createdAt: number;
}

export interface QaExerciseItem {
  question: string;
  options: string[];
  answer: string;
  explanation: string;
}

export interface QaItemRecord {
  id: string;
  question: string;
  title: string;
  note: string;
  exercises: QaExerciseItem[];
  lessonId?: string;
  contextLabel?: string;
  reviewStageIndex: number;
  nextReviewDate?: string;
  lastReviewedDate?: string;
  inReview: boolean;
  createdAt: number;
}

export interface StudyDayLog {
  dateKey: string;
  secondsStudied: number;
  plannedMinutes?: number;
}

export interface MockTestResultRecord {
  id: string;
  testId: string;
  mode: 'exam' | 'practice';
  listeningAnswered: number;
  readingCorrect: number;
  readingTotal: number;
  estimatedScore: number;
  durationSeconds: number;
  completedAt: number;
}

export interface LastLocation {
  lessonId: string;
  lessonNo: number;
  lessonTitleZh: string;
  lessonTitleVi: string;
  lessonTitleEn?: string;
  partId: string;
  pageId: string;
  pageLabel: string;
  updatedAt: number;
}

export type WeeklyPlan = Record<number, number>;

export const DEFAULT_WEEKLY_PLAN: WeeklyPlan = {
  0: 30,
  1: 30,
  2: 30,
  3: 30,
  4: 30,
  5: 30,
  6: 30,
};

export interface LearnerSnapshot {
  mastery: Record<string, MasteryRecord>;
  attempts: AttemptRecord[];
  pageProgress: Record<string, PageProgressRecord>;
  confusableMisses: Record<string, ConfusableMissRecord>;
  bookmarks: Record<string, BookmarkRecord>;
  notes: NoteRecord[];
  errorLogs: ErrorLogEntry[];
  spacedItems: SpacedQuickNote[];
  qaItems: QaItemRecord[];
  studyLogs: Record<string, StudyDayLog>;
  mockResults: MockTestResultRecord[];
  lessonCovers: Record<string, string>;
  examImages: Record<string, string>;
  examTranscripts: Record<string, string>;
  examAnswers: Record<string, string>;
  exerciseState: Record<string, unknown>;
  lessonLocations: Record<string, { partId: string; pageId: string }>;
  activeNavTab: string;
  weeklyPlan: WeeklyPlan;
  lastLocation: LastLocation | null;
  showPinyin: boolean;
  audioSpeed: AudioSpeed;
  soundEnabled: boolean;
  uiLang: UiLang;
}

interface MandarinDbSchema extends DBSchema {
  mastery: { key: string; value: MasteryRecord };
  attempts: { key: string; value: AttemptRecord };
  pageProgress: { key: string; value: PageProgressRecord };
  confusableMisses: { key: string; value: ConfusableMissRecord };
  bookmarks: { key: string; value: BookmarkRecord };
  notes: { key: string; value: NoteRecord };
  errorLogs: { key: string; value: ErrorLogEntry };
  spacedItems: { key: string; value: SpacedQuickNote };
  studyLogs: { key: string; value: StudyDayLog };
  mockResults: { key: string; value: MockTestResultRecord };
  settings: { key: string; value: { key: string; value: unknown } };
}

let dbPromise: Promise<IDBPDatabase<MandarinDbSchema>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<MandarinDbSchema>('mandarin-learning-db', 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('mastery'))
          db.createObjectStore('mastery', { keyPath: 'itemId' });
        if (!db.objectStoreNames.contains('attempts'))
          db.createObjectStore('attempts', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('pageProgress'))
          db.createObjectStore('pageProgress', { keyPath: 'key' });
        if (!db.objectStoreNames.contains('confusableMisses'))
          db.createObjectStore('confusableMisses', { keyPath: 'pairKey' });
        if (!db.objectStoreNames.contains('bookmarks'))
          db.createObjectStore('bookmarks', { keyPath: 'key' });
        if (!db.objectStoreNames.contains('notes'))
          db.createObjectStore('notes', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('errorLogs'))
          db.createObjectStore('errorLogs', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('spacedItems'))
          db.createObjectStore('spacedItems', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('studyLogs'))
          db.createObjectStore('studyLogs', { keyPath: 'dateKey' });
        if (!db.objectStoreNames.contains('mockResults'))
          db.createObjectStore('mockResults', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('settings'))
          db.createObjectStore('settings', { keyPath: 'key' });
      },
    });
  }
  return dbPromise;
}

export async function loadLearnerSnapshot(): Promise<LearnerSnapshot> {
  const db = await getDb();
  const [
    masteryArr,
    attempts,
    pageArr,
    confArr,
    bmArr,
    notes,
    errorLogs,
    spacedItems,
    logsArr,
    mockResults,
    settingsArr,
  ] = await Promise.all([
    db.getAll('mastery'),
    db.getAll('attempts'),
    db.getAll('pageProgress'),
    db.getAll('confusableMisses'),
    db.getAll('bookmarks'),
    db.getAll('notes'),
    db.getAll('errorLogs'),
    db.getAll('spacedItems'),
    db.getAll('studyLogs'),
    db.getAll('mockResults'),
    db.getAll('settings'),
  ]);

  const settingsMap = new Map(settingsArr.map((s) => [s.key, s.value]));

  return {
    mastery: Object.fromEntries(masteryArr.map((m) => [m.itemId, m])),
    attempts: attempts.sort((a, b) => a.updatedAt - b.updatedAt),
    pageProgress: Object.fromEntries(pageArr.map((p) => [p.key, p])),
    confusableMisses: Object.fromEntries(confArr.map((c) => [c.pairKey, c])),
    bookmarks: Object.fromEntries(bmArr.map((b) => [b.key, b])),
    notes: notes.sort((a, b) => b.updatedAt - a.updatedAt),
    errorLogs: errorLogs.sort((a, b) => b.createdAt - a.createdAt),
    spacedItems: spacedItems.sort((a, b) => b.createdAt - a.createdAt),
    qaItems: ((settingsMap.get('qaItems') as QaItemRecord[] | undefined) ?? []).sort(
      (a, b) => b.createdAt - a.createdAt
    ),
    studyLogs: Object.fromEntries(logsArr.map((l) => [l.dateKey, l])),
    mockResults: mockResults.sort((a, b) => b.completedAt - a.completedAt),
    lessonCovers: (settingsMap.get('lessonCovers') as Record<string, string>) ?? {},
    examImages: (settingsMap.get('examImages') as Record<string, string>) ?? {},
    examTranscripts: (settingsMap.get('examTranscripts') as Record<string, string>) ?? {},
    examAnswers: (settingsMap.get('examAnswers') as Record<string, string>) ?? {},
    exerciseState: (settingsMap.get('exerciseState') as Record<string, unknown>) ?? {},
    lessonLocations:
      (settingsMap.get('lessonLocations') as Record<string, { partId: string; pageId: string }>) ??
      {},
    activeNavTab: (settingsMap.get('activeNavTab') as string | undefined) ?? 'today',
    weeklyPlan: (settingsMap.get('weeklyPlan') as WeeklyPlan) ?? DEFAULT_WEEKLY_PLAN,
    lastLocation: (settingsMap.get('lastLocation') as LastLocation) ?? null,
    showPinyin: (settingsMap.get('showPinyin') as boolean | undefined) ?? false,
    audioSpeed: (settingsMap.get('audioSpeed') as AudioSpeed | undefined) ?? 1,
    soundEnabled: (settingsMap.get('soundEnabled') as boolean | undefined) ?? true,
    uiLang:
      ((settingsMap.get('uiLang') as UiLang | undefined) ??
        (typeof window !== 'undefined'
          ? ((window.localStorage.getItem('mandarin_ui_lang') as UiLang | null) ?? 'vi')
          : 'vi')) === 'en'
        ? 'en'
        : 'vi',
  };
}

export async function dbSetSetting(key: string, value: unknown): Promise<void> {
  const db = await getDb();
  await db.put('settings', { key, value });
}

export async function dbAddStudySeconds(seconds: number, dateKey = getLocalDateKey()): Promise<StudyDayLog> {
  const db = await getDb();
  const existing = (await db.get('studyLogs', dateKey)) ?? { dateKey, secondsStudied: 0 };
  const next: StudyDayLog = {
    ...existing,
    secondsStudied: Math.max(0, existing.secondsStudied + seconds),
  };
  await db.put('studyLogs', next);
  return next;
}

export async function dbUpsertMastery(params: {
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
}): Promise<MasteryRecord> {
  const db = await getDb();
  const prev = await db.get('mastery', params.itemId);
  const today = getLocalDateKey();
  const outcome = params.outcome ?? 'encounter';
  const wasInReview = prev?.inReview ?? false;

  let stage: MasteryStage = prev?.stage ?? 1;
  let correctCount = prev?.correctCount ?? 0;
  let wrongCount = prev?.wrongCount ?? 0;
  let sr: {
    stageIndex: number;
    nextReviewDate?: string;
    lastReviewedDate?: string;
    inReview: boolean;
  } = {
    stageIndex: prev?.reviewStageIndex ?? 0,
    nextReviewDate: prev?.nextReviewDate,
    lastReviewedDate: prev?.lastReviewedDate,
    inReview: params.enrollInReview ? true : wasInReview,
  };

  if (params.enrollInReview && !wasInReview) {
    sr = {
      stageIndex: 0,
      nextReviewDate: today,
      lastReviewedDate: prev?.lastReviewedDate,
      inReview: true,
    };
  }

  if (outcome === 'pass') {
    correctCount++;
    stage = Math.min(5, Math.max(stage + 1, 2)) as MasteryStage;
    if (sr.inReview) {
      sr = computeNextReviewTransition({
        currentStage: prev?.reviewStageIndex ?? 0,
        currentNextReviewDate: prev?.nextReviewDate,
        lastReviewedDate: prev?.lastReviewedDate,
        outcome: 'pass',
        todayKey: today,
        allowSameDayAdvance: params.allowSameDayAdvance,
      });
      if (sr.stageIndex >= SR_GRADUATED_STAGE) stage = 5;
    }
  } else if (outcome === 'close') {
    correctCount++;
    stage = Math.min(4, Math.max(stage, 3)) as MasteryStage;
    if (sr.inReview || params.enrollInReview) {
      sr = computeNextReviewTransition({
        currentStage: prev?.reviewStageIndex ?? 0,
        currentNextReviewDate: prev?.nextReviewDate,
        lastReviewedDate: prev?.lastReviewedDate,
        outcome: 'close',
        todayKey: today,
      });
    }
  } else if (outcome === 'wrong') {
    if (!params.skipWrongIncrement) {
      wrongCount++;
      stage = Math.max(1, stage - 1) as MasteryStage;
    }
    sr = computeNextReviewTransition({
      currentStage: prev?.reviewStageIndex ?? 0,
      outcome: 'wrong',
      todayKey: today,
    });
  }

  const next: MasteryRecord = {
    itemId: params.itemId,
    kind: params.kind,
    glyph: params.glyph,
    pinyin: params.pinyin ?? prev?.pinyin,
    meaning: params.meaning ?? prev?.meaning,
    meaningVi: params.meaningVi ?? prev?.meaningVi,
    meaningEn: params.meaningEn ?? prev?.meaningEn,
    lessonId: params.lessonId ?? prev?.lessonId,
    stage,
    correctCount,
    wrongCount,
    reviewStageIndex: sr.stageIndex,
    nextReviewDate: sr.nextReviewDate,
    lastReviewedDate: sr.lastReviewedDate,
    inReview: sr.inReview,
    updatedAt: Date.now(),
  };
  await db.put('mastery', next);
  return next;
}

export async function dbRecordAttempt(attempt: Omit<AttemptRecord, 'id' | 'updatedAt'>): Promise<AttemptRecord> {
  const db = await getDb();
  const rec: AttemptRecord = {
    ...attempt,
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    updatedAt: Date.now(),
  };
  await db.put('attempts', rec);
  return rec;
}

export async function dbRecordPageSignal(
  lessonId: string,
  partId: string,
  pageId: string,
  signal: string,
  requiredCount: number
): Promise<PageProgressRecord> {
  const db = await getDb();
  const key = `${lessonId}:${partId}:${pageId}`;
  const prev = await db.get('pageProgress', key);
  const existing = prev?.signals ?? [];
  const signals = existing.includes(signal) ? existing : [...existing, signal];
  const completed = prev?.completed || signals.length >= Math.max(1, requiredCount);
  const rec: PageProgressRecord = {
    key,
    lessonId,
    partId,
    pageId,
    completed,
    signals,
    updatedAt: Date.now(),
  };
  await db.put('pageProgress', rec);
  return rec;
}

export async function dbSetPageCompleted(
  lessonId: string,
  partId: string,
  pageId: string,
  completed = true
): Promise<PageProgressRecord> {
  const db = await getDb();
  const key = `${lessonId}:${partId}:${pageId}`;
  const prev = await db.get('pageProgress', key);
  const rec: PageProgressRecord = {
    key,
    lessonId,
    partId,
    pageId,
    completed,
    signals: prev?.signals ?? (completed ? ['done'] : []),
    updatedAt: Date.now(),
  };
  await db.put('pageProgress', rec);
  return rec;
}

export async function dbLogConfusableMiss(params: {
  itemAId: string;
  itemBId: string;
  itemA: string;
  itemB: string;
  noteVi: string;
}): Promise<ConfusableMissRecord> {
  const db = await getDb();
  const pairKey = [params.itemAId, params.itemBId].sort().join(':');
  const prev = await db.get('confusableMisses', pairKey);
  const rec: ConfusableMissRecord = {
    pairKey,
    itemAId: params.itemAId,
    itemBId: params.itemBId,
    itemA: params.itemA,
    itemB: params.itemB,
    noteVi: params.noteVi,
    missCount: (prev?.missCount ?? 0) + 1,
    updatedAt: Date.now(),
  };
  await db.put('confusableMisses', rec);
  return rec;
}

export async function dbResolveConfusable(pairKey: string): Promise<void> {
  const db = await getDb();
  await db.delete('confusableMisses', pairKey);
}

export async function dbToggleBookmark(
  item: Omit<BookmarkRecord, 'key' | 'createdAt'>
): Promise<{ saved: boolean; record?: BookmarkRecord }> {
  const db = await getDb();
  const key = `${item.kind}:${item.id}`;
  const existing = await db.get('bookmarks', key);
  if (existing) {
    await db.delete('bookmarks', key);
    return { saved: false };
  }
  const record: BookmarkRecord = { ...item, key, createdAt: Date.now() };
  await db.put('bookmarks', record);
  return { saved: true, record };
}

export async function dbSaveNote(
  note: Omit<NoteRecord, 'updatedAt' | 'reviewStageIndex' | 'inReview'> & {
    reviewStageIndex?: number;
    inReview?: boolean;
  }
): Promise<NoteRecord> {
  const db = await getDb();
  const prev = await db.get('notes', note.id);
  const rec: NoteRecord = {
    id: note.id,
    title: note.title,
    content: note.content,
    lessonId: note.lessonId,
    contextLabel: note.contextLabel ?? prev?.contextLabel,
    reviewStageIndex: note.reviewStageIndex ?? prev?.reviewStageIndex ?? 0,
    nextReviewDate: note.nextReviewDate ?? prev?.nextReviewDate ?? getLocalDateKey(),
    lastReviewedDate: note.lastReviewedDate ?? prev?.lastReviewedDate,
    inReview: note.inReview ?? prev?.inReview ?? true,
    updatedAt: Date.now(),
  };
  await db.put('notes', rec);
  return rec;
}

export async function dbReviewNote(id: string, outcome: 'pass' | 'wrong' | 'snooze'): Promise<NoteRecord | null> {
  const db = await getDb();
  const prev = await db.get('notes', id);
  if (!prev) return null;
  const sr = computeNextReviewTransition({
    currentStage: prev.reviewStageIndex,
    currentNextReviewDate: prev.nextReviewDate,
    lastReviewedDate: prev.lastReviewedDate,
    outcome,
  });
  const next: NoteRecord = {
    ...prev,
    reviewStageIndex: sr.stageIndex,
    nextReviewDate: sr.nextReviewDate,
    lastReviewedDate: sr.lastReviewedDate,
    inReview: sr.inReview,
    updatedAt: Date.now(),
  };
  await db.put('notes', next);
  return next;
}

export async function dbDeleteNote(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('notes', id);
}

export async function dbSaveErrorLog(
  entry: Omit<
    ErrorLogEntry,
    'createdAt' | 'updatedAt' | 'reviewStageIndex' | 'nextReviewDate' | 'lastReviewedDate' | 'inReview'
  > & { createdAt?: number }
): Promise<ErrorLogEntry> {
  const db = await getDb();
  const prev = await db.get('errorLogs', entry.id);
  const now = Date.now();
  const rec: ErrorLogEntry = {
    ...entry,
    createdAt: prev?.createdAt ?? entry.createdAt ?? now,
    updatedAt: now,
    reviewStageIndex: prev?.reviewStageIndex ?? 0,
    nextReviewDate: prev?.nextReviewDate ?? getLocalDateKey(),
    lastReviewedDate: prev?.lastReviewedDate,
    inReview: prev?.inReview ?? true,
  };
  await db.put('errorLogs', rec);
  return rec;
}

export async function dbReviewErrorLog(id: string, outcome: 'pass' | 'wrong' | 'snooze'): Promise<ErrorLogEntry | null> {
  const db = await getDb();
  const prev = await db.get('errorLogs', id);
  if (!prev) return null;
  const sr = computeNextReviewTransition({
    currentStage: prev.reviewStageIndex,
    currentNextReviewDate: prev.nextReviewDate,
    lastReviewedDate: prev.lastReviewedDate,
    outcome,
  });
  const next: ErrorLogEntry = {
    ...prev,
    reviewStageIndex: sr.stageIndex,
    nextReviewDate: sr.nextReviewDate,
    lastReviewedDate: sr.lastReviewedDate,
    inReview: sr.inReview,
    updatedAt: Date.now(),
  };
  await db.put('errorLogs', next);
  return next;
}

export async function dbDeleteErrorLog(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('errorLogs', id);
}

export async function dbAddSpacedQuickNote(text: string, title?: string): Promise<SpacedQuickNote> {
  const db = await getDb();
  const rec: SpacedQuickNote = {
    id: `sq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: title?.trim() || undefined,
    text,
    reviewStageIndex: 0,
    nextReviewDate: getLocalDateKey(),
    inReview: true,
    createdAt: Date.now(),
  };
  await db.put('spacedItems', rec);
  return rec;
}

export async function dbReviewSpacedQuickNote(id: string, outcome: 'pass' | 'wrong' | 'snooze'): Promise<SpacedQuickNote | null> {
  const db = await getDb();
  const prev = await db.get('spacedItems', id);
  if (!prev) return null;
  const sr = computeNextReviewTransition({
    currentStage: prev.reviewStageIndex,
    currentNextReviewDate: prev.nextReviewDate,
    lastReviewedDate: prev.lastReviewedDate,
    outcome,
  });
  const next: SpacedQuickNote = {
    ...prev,
    reviewStageIndex: sr.stageIndex,
    nextReviewDate: sr.nextReviewDate,
    lastReviewedDate: sr.lastReviewedDate,
    inReview: sr.inReview,
  };
  await db.put('spacedItems', next);
  return next;
}

export async function dbDeleteSpacedQuickNote(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('spacedItems', id);
}

export async function dbSaveQaItems(items: QaItemRecord[]): Promise<void> {
  await dbSetSetting('qaItems', items);
}

export function createQaRecord(params: {
  question: string;
  title: string;
  note: string;
  exercises: QaExerciseItem[];
  lessonId?: string;
  contextLabel?: string;
}): QaItemRecord {
  const today = getLocalDateKey();
  return {
    id: `qa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    question: params.question,
    title: params.title,
    note: params.note,
    exercises: params.exercises,
    lessonId: params.lessonId,
    contextLabel: params.contextLabel,
    reviewStageIndex: 0,
    nextReviewDate: today,
    inReview: true,
    createdAt: Date.now(),
  };
}

export function transitionQaReview(
  prev: QaItemRecord,
  outcome: 'pass' | 'wrong' | 'snooze'
): QaItemRecord {
  const sr = computeNextReviewTransition({
    currentStage: prev.reviewStageIndex,
    currentNextReviewDate: prev.nextReviewDate,
    lastReviewedDate: prev.lastReviewedDate,
    outcome,
  });
  return {
    ...prev,
    reviewStageIndex: sr.stageIndex,
    nextReviewDate: sr.nextReviewDate,
    lastReviewedDate: sr.lastReviewedDate,
    inReview: sr.inReview,
  };
}

export async function dbSaveMockResult(result: Omit<MockTestResultRecord, 'id'>): Promise<MockTestResultRecord> {
  const db = await getDb();
  const rec: MockTestResultRecord = {
    ...result,
    id: `mock_${Date.now()}`,
  };
  await db.put('mockResults', rec);
  return rec;
}

export async function exportLearnerBackup(): Promise<string> {
  const snap = await loadLearnerSnapshot();
  return JSON.stringify(
    { app: 'mandarin-learning', version: 2, exportedAt: new Date().toISOString(), data: snap },
    null,
    2
  );
}

export async function importLearnerBackup(rawJson: string): Promise<LearnerSnapshot> {
  const parsed = JSON.parse(rawJson);
  const data = (parsed?.data ?? parsed) as Partial<LearnerSnapshot>;
  const db = await getDb();

  if (data.mastery) {
    for (const m of Object.values(data.mastery)) await db.put('mastery', m);
  }
  if (Array.isArray(data.attempts)) {
    for (const a of data.attempts) await db.put('attempts', a);
  }
  if (data.pageProgress) {
    for (const p of Object.values(data.pageProgress)) await db.put('pageProgress', p);
  }
  if (data.confusableMisses) {
    for (const c of Object.values(data.confusableMisses)) await db.put('confusableMisses', c);
  }
  if (data.bookmarks) {
    for (const b of Object.values(data.bookmarks)) await db.put('bookmarks', b);
  }
  if (Array.isArray(data.notes)) {
    for (const n of data.notes) await db.put('notes', n);
  }
  if (Array.isArray(data.errorLogs)) {
    for (const e of data.errorLogs) await db.put('errorLogs', e);
  }
  if (Array.isArray(data.spacedItems)) {
    for (const s of data.spacedItems) await db.put('spacedItems', s);
  }
  if (data.studyLogs) {
    for (const l of Object.values(data.studyLogs)) await db.put('studyLogs', l);
  }
  if (Array.isArray(data.mockResults)) {
    for (const r of data.mockResults) await db.put('mockResults', r);
  }
  if (data.lessonCovers) await db.put('settings', { key: 'lessonCovers', value: data.lessonCovers });
  if (data.examImages) await db.put('settings', { key: 'examImages', value: data.examImages });
  if (data.examTranscripts) await db.put('settings', { key: 'examTranscripts', value: data.examTranscripts });
  if (data.examAnswers) await db.put('settings', { key: 'examAnswers', value: data.examAnswers });
  if (data.exerciseState) await db.put('settings', { key: 'exerciseState', value: data.exerciseState });
  if (data.lessonLocations)
    await db.put('settings', { key: 'lessonLocations', value: data.lessonLocations });
  if (data.weeklyPlan) await db.put('settings', { key: 'weeklyPlan', value: data.weeklyPlan });
  if (data.lastLocation) await db.put('settings', { key: 'lastLocation', value: data.lastLocation });
  if (data.uiLang) await db.put('settings', { key: 'uiLang', value: data.uiLang });
  if (Array.isArray(data.qaItems)) await db.put('settings', { key: 'qaItems', value: data.qaItems });

  return loadLearnerSnapshot();
}

export function getDueReviewSummary(snapshot: LearnerSnapshot) {
  const today = getLocalDateKey();

  // Strictly exclude empty/unrenderable phantom records & deduplicate identical (kind + glyph) entries
  const seenKindGlyph = new Map<string, MasteryRecord>();
  for (const m of Object.values(snapshot.mastery)) {
    if (!m.glyph || !m.glyph.trim()) continue;
    if (!isSrDueToday(m.reviewStageIndex, m.nextReviewDate, today, m.inReview)) continue;
    const dedupKey = `${m.kind}:${m.glyph.trim()}`;
    const existing = seenKindGlyph.get(dedupKey);
    if (!existing || m.reviewStageIndex < existing.reviewStageIndex) {
      seenKindGlyph.set(dedupKey, m);
    }
  }
  const allMastery = Array.from(seenKindGlyph.values());

  const dueRadicals = allMastery.filter((m) => m.kind === 'radical');
  const dueChars = allMastery.filter((m) => m.kind === 'character');
  const dueVocab = allMastery.filter((m) => m.kind === 'vocab');
  const dueGrammar = allMastery.filter((m) => m.kind === 'grammar');
  const dueSpeaking = allMastery.filter((m) => m.kind === 'speaking');
  const dueSentences = allMastery.filter((m) => m.kind === 'sentence');
  const dueNotes = snapshot.notes.filter(
    (n) =>
      Boolean(n.title?.trim() || n.content?.trim()) &&
      isSrDueToday(n.reviewStageIndex, n.nextReviewDate, today, n.inReview)
  );
  const dueQuick = snapshot.spacedItems.filter(
    (s) =>
      Boolean(s.text?.trim()) &&
      isSrDueToday(s.reviewStageIndex, s.nextReviewDate, today, s.inReview)
  );
  const dueErrors = snapshot.errorLogs.filter(
    (e) =>
      Boolean(e.problem?.trim() || e.fix?.trim()) &&
      isSrDueToday(e.reviewStageIndex, e.nextReviewDate, today, e.inReview)
  );
  const dueQa = (snapshot.qaItems ?? []).filter(
    (q) =>
      Boolean(q.question?.trim() && q.note?.trim()) &&
      isSrDueToday(q.reviewStageIndex, q.nextReviewDate, today, q.inReview)
  );
  return {
    dueRadicals,
    dueChars,
    dueVocab,
    dueGrammar,
    dueSpeaking,
    dueSentences,
    dueNotes,
    dueQuick,
    dueErrors,
    dueQa,
    totalDue:
      dueRadicals.length +
      dueChars.length +
      dueVocab.length +
      dueGrammar.length +
      dueSpeaking.length +
      dueSentences.length +
      dueNotes.length +
      dueQuick.length +
      dueErrors.length +
      dueQa.length,
  };
}

export function computeStreak(studyLogs: Record<string, StudyDayLog>): number {
  let streak = 0;
  const d = new Date();
  for (let i = 0; i < 365; i++) {
    const key = getLocalDateKey(d);
    const sec = studyLogs[key]?.secondsStudied ?? 0;
    if (sec >= 60) {
      streak++;
    } else if (i > 0) {
      break;
    }
    d.setDate(d.getDate() - 1);
  }
  return streak;
}
