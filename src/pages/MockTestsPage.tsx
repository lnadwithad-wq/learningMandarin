import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  ImagePlus,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import type { MockTestData, SimExample, SimPart, SimQuestion } from '../types/hsk';
import { loadMockTest } from '../data/hskLoader';
import { useLearner } from '../context/LearnerContext';
import { AudioTrackPlayer } from '../components/AudioTrackPlayer';
import { BearLoadingBar } from '../components/BearLoadingBar';
import { CelebrationCanvas } from '../components/DeckSummaryCard';
import { resolveAssetUrl, speakChinese } from '../utils/audioEngine';
import { computeDeckMetrics, formatDeckTime, type DeckOutcomeTier } from '../utils/gamification';
import { getMockPartInstructionEn, getMockSectionLabel, tr } from '../utils/i18n';
import {
  playCorrect,
  playPop,
  playTierFanfare,
  playWrong,
} from '../utils/soundEngine';
import type { SentenceGradeResult } from '../utils/aiGrader';

function fmtCountdown(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const SOFT_MOCK_COVERS = [
  'linear-gradient(145deg, #DDEEFB, #EFF6FC)',
  'linear-gradient(145deg, #E2F1F8, #EDF5FB)',
  'linear-gradient(145deg, #E6EEFA, #F2F4FB)',
];

const RADICAL_HINT: Record<string, { vi: string; en: string }> = {
  寸: { vi: 'Thốn: tấc, đo', en: 'inch, measure' },
  子: { vi: 'Tử: con cái', en: 'child' },
  日: { vi: 'Nhật: mặt trời, ngày', en: 'sun, day' },
  文: { vi: 'Văn: chữ viết', en: 'script, culture' },
  十: { vi: 'Thập: số mười', en: 'ten' },
  氵: { vi: 'Thủy: nước', en: 'water' },
  亻: { vi: 'Nhân: người', en: 'person' },
  口: { vi: 'Khẩu: miệng', en: 'mouth' },
  女: { vi: 'Nữ: phụ nữ', en: 'woman' },
  木: { vi: 'Mộc: cây, gỗ', en: 'tree, wood' },
  宀: { vi: 'Miên: mái nhà', en: 'roof' },
  辶: { vi: 'Sước: đi lại', en: 'walk, go' },
  门: { vi: 'Môn: cửa', en: 'door, gate' },
};

function splitOptPinyin(raw?: string): { zh: string; pinyin?: string } {
  if (!raw) return { zh: '' };
  const m = raw.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
  if (m && /[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(m[2])) {
    return { zh: m[1].trim(), pinyin: m[2].trim() };
  }
  return { zh: raw };
}

interface PersistedMockSentBatch {
  drafts: Record<string, string>;
  grades?: Record<string, SentenceGradeResult>;
  selfOverride?: Record<string, 'pass' | 'review'>;
  frozen?: boolean;
}

export interface MockTestsPageProps {
  initialTestId?: string | null;
  pendingExitTab?: string | null;
  onActiveTestChange?: (active: boolean) => void;
  onConfirmExitToTab?: (tab: string) => void;
  onCancelExitToTab?: () => void;
}

export function MockTestsPage({
  initialTestId,
  pendingExitTab,
  onActiveTestChange,
  onConfirmExitToTab,
  onCancelExitToTab,
}: MockTestsPageProps) {
  const {
    manifest,
    snapshot,
    uiLang,
    setExerciseState,
    setLessonCover,
    showToast,
    saveMockResult,
    markMastery,
    gradingJobs,
    runBatchSentenceGrading,
  } = useLearner();

  const [activeTestId, setActiveTestId] = useState<string | null>(initialTestId ?? null);
  const [testData, setTestData] = useState<MockTestData | null>(null);
  const [mode, setMode] = useState<'exam' | 'practice'>('practice');
  const [secondsLeft, setSecondsLeft] = useState(40 * 60);
  const [running, setRunning] = useState(false);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [submittedDurationSec, setSubmittedDurationSec] = useState<number>(0);

  const [selectedBankKey, setSelectedBankKey] = useState<Record<string, string | null>>({});
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [revealedSamples, setRevealedSamples] = useState<Record<number, boolean>>({});
  const [showSentFeedback, setShowSentFeedback] = useState(true);
  const [failedStatic, setFailedStatic] = useState<Record<string, boolean>>({});

  const coverFileRef = useRef<HTMLInputElement | null>(null);
  const targetTestCoverRef = useRef<string | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const topAnchorRef = useRef<HTMLDivElement | null>(null);

  const allTests = manifest?.courses.flatMap((c) => c.mock_tests) ?? [];
  const activeSummary = allTests.find((t) => t.test_id === activeTestId);

  const mockStateKey = activeTestId ? `mock_state:${activeTestId}` : '';
  const persistedMock = (mockStateKey
    ? (snapshot.exerciseState[mockStateKey] as
        | { answers: Record<number, string>; submitted: boolean }
        | undefined)
    : undefined) ?? { answers: {}, submitted: false };

  const answers = persistedMock.answers || {};
  const submitted = Boolean(persistedMock.submitted);

  const setMockAnswer = (qNo: number, val: string) => {
    if (!mockStateKey || submitted) return;
    const next = { ...answers };
    if (val) next[qNo] = val;
    else delete next[qNo];
    setExerciseState(mockStateKey, { answers: next, submitted: false });
  };

  const launchTest = (testId: string, chosenMode: 'exam' | 'practice') => {
    // Always start a clean session when launching a test
    setExerciseState(`mock_state:${testId}`, { answers: {}, submitted: false });
    setSelectedBankKey({});
    setRevealedSamples({});
    setShowExitConfirm(false);
    setSubmittedDurationSec(0);
    setMode(chosenMode);
    setActiveTestId(testId);
    if (chosenMode === 'exam') {
      setRunning(false);
      setCountdownSec(3);
      playPop();
    } else {
      setCountdownSec(null);
      setRunning(false);
      startedAtRef.current = Date.now();
    }
  };

  const resetMock = () => {
    if (!mockStateKey || !testData) return;
    setExerciseState(mockStateKey, { answers: {}, submitted: false });
    setSelectedBankKey({});
    setRevealedSamples({});
    setSubmittedDurationSec(0);
    setSecondsLeft((testData.duration_minutes || 40) * 60);
    if (mode === 'exam') {
      setRunning(false);
      setCountdownSec(3);
      playPop();
    } else {
      startedAtRef.current = Date.now();
    }
  };

  const handleRequestExit = () => {
    if (submitted || countdownSec !== null) {
      if (mockStateKey) {
        setExerciseState(mockStateKey, { answers: {}, submitted: false });
      }
      setCountdownSec(null);
      setRunning(false);
      setShowExitConfirm(false);
      setActiveTestId(null);
      return;
    }
    setShowExitConfirm(true);
  };

  const handleConfirmExit = () => {
    if (mockStateKey) {
      setExerciseState(mockStateKey, { answers: {}, submitted: false });
    }
    setSelectedBankKey({});
    setCountdownSec(null);
    setRunning(false);
    setShowExitConfirm(false);
    setActiveTestId(null);
    if (pendingExitTab && onConfirmExitToTab) {
      onConfirmExitToTab(pendingExitTab);
    }
  };

  const handleCancelExit = () => {
    setShowExitConfirm(false);
    if (pendingExitTab && onCancelExitToTab) {
      onCancelExitToTab();
    }
  };

  const isInProgressTest = Boolean(activeTestId && testData && !submitted);

  // Inform App.tsx whether a mock test is actively in progress (to intercept sidebar navigation!)
  useEffect(() => {
    onActiveTestChange?.(isInProgressTest);
    return () => {
      onActiveTestChange?.(false);
    };
  }, [isInProgressTest, onActiveTestChange]);

  // Warn before closing tab, closing app window, or reloading during an unsubmitted test
  useEffect(() => {
    if (!isInProgressTest) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = tr(
        uiLang,
        'Bạn sẽ mất tiến độ bài làm khi thoát.',
        'You will lose your progress if you leave.'
      );
      return e.returnValue;
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isInProgressTest, uiLang]);

  useEffect(() => {
    if (!activeTestId) {
      setTestData(null);
      return;
    }
    loadMockTest(activeTestId).then((data) => {
      setTestData(data);
      setSecondsLeft((data.duration_minutes || 40) * 60);
      setSelectedBankKey({});
    });
  }, [activeTestId]);

  // 3 -> 2 -> 1 Exam launch countdown
  useEffect(() => {
    if (countdownSec === null) return;
    if (countdownSec <= 0) {
      setCountdownSec(null);
      startedAtRef.current = Date.now();
      setRunning(true);
      playCorrect();
      return;
    }
    const id = window.setTimeout(() => {
      const next = countdownSec - 1;
      setCountdownSec(next);
      if (next > 0) playPop();
    }, 1000);
    return () => window.clearTimeout(id);
  }, [countdownSec]);

  const allSections = testData?.sections ?? [];
  const listeningSec = allSections.find((s) => s.section === 'listening');
  const otherSecs = allSections.filter((s) => s.section !== 'listening');

  const scoreStats = useMemo(() => {
    const lQs = listeningSec?.parts.flatMap((p) => p.questions).filter((q) => Boolean(q.answer)) ?? [];
    const lCorrect = lQs.filter(
      (q) => (answers[q.q] || '').trim().toUpperCase() === q.answer?.trim().toUpperCase()
    ).length;

    const oQs = otherSecs
      .flatMap((s) => s.parts)
      .flatMap((p) => p.questions)
      .filter((q) => Boolean(q.answer));
    const oCorrect = oQs.filter(
      (q) => (answers[q.q] || '').trim().toUpperCase() === q.answer?.trim().toUpperCase()
    ).length;

    const lScore = lQs.length > 0 ? (lCorrect / lQs.length) * 100 : 0;
    const oScore = oQs.length > 0 ? (oCorrect / oQs.length) * 100 : 0;
    const totalGradable = lQs.length + oQs.length;
    const totalCorrect = lCorrect + oCorrect;
    const estimatedScore = Math.round(lScore + oScore);
    return { lQs, lCorrect, oQs, oCorrect, totalGradable, totalCorrect, estimatedScore };
  }, [listeningSec, otherSecs, answers]);

  const handleSubmit = async () => {
    if (!testData || !mockStateKey || submitted) return;
    setExerciseState(mockStateKey, { answers, submitted: true });
    setRunning(false);
    const totalExamSec = (testData.duration_minutes || 40) * 60;
    const elapsedSec =
      mode === 'exam'
        ? Math.max(1, totalExamSec - secondsLeft)
        : Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    setSubmittedDurationSec(elapsedSec);

    const metrics = computeDeckMetrics({
      correct: scoreStats.totalCorrect,
      total: scoreStats.totalGradable,
      elapsedSeconds: elapsedSec,
    });
    playTierFanfare(metrics.outcome.tier);

    await saveMockResult({
      testId: testData.test_id,
      mode,
      listeningAnswered: scoreStats.lCorrect,
      readingCorrect: scoreStats.oCorrect,
      readingTotal: scoreStats.oQs.length,
      estimatedScore: scoreStats.estimatedScore,
      durationSeconds: elapsedSec,
      completedAt: Date.now(),
    });

    topAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Exam timer tick (auto-submits on 00:00)
  useEffect(() => {
    if (!running || submitted || mode !== 'exam' || countdownSec !== null) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setRunning(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, submitted, mode, countdownSec]);

  useEffect(() => {
    if (mode === 'exam' && secondsLeft === 0 && !submitted && testData && countdownSec === null) {
      handleSubmit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, mode, submitted, testData, countdownSec]);

  const handleCoverUploadClick = (e: React.MouseEvent, testId: string) => {
    e.stopPropagation();
    targetTestCoverRef.current = testId;
    coverFileRef.current?.click();
  };

  const handleCoverFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const tid = targetTestCoverRef.current;
    e.target.value = '';
    if (!file || !tid) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        await setLessonCover(tid, reader.result);
        showToast(tr(uiLang, 'Đã cập nhật ảnh bìa', 'Cover image updated'));
      }
    };
    reader.readAsDataURL(file);
  };

  // Browsing View — 40% cover image + 60% spacious text & buttons (Luyện tập left white, Thi thử right blue!)
  if (!activeTestId || !testData) {
    return (
      <div className="page-content wide stack-lg">
        <h1>{tr(uiLang, 'Đề thi thử', 'Mock Tests')}</h1>

        <input
          ref={coverFileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={handleCoverFileChange}
        />

        <div className="lessons-grid">
          {allTests.map((t, idx) => {
            const customCover = snapshot.lessonCovers[t.test_id];
            const staticUrl = `${import.meta.env.BASE_URL}covers/${t.test_id}.jpg`;
            const showStatic = !customCover && !failedStatic[t.test_id];
            const latestRes = snapshot.mockResults
              .filter((r) => r.testId === t.test_id)
              .sort((a, b) => b.completedAt - a.completedAt)[0];
            const statusPill = !latestRes ? (
              <span className="pill mock-status-unstarted">{tr(uiLang, 'Chưa làm', 'Not started')}</span>
            ) : latestRes.estimatedScore >= 120 ? (
              <span className="pill pill-word">{latestRes.estimatedScore}/200</span>
            ) : (
              <span className="pill pill-rev">{latestRes.estimatedScore}/200</span>
            );
            const testSub =
              uiLang === 'en'
                ? t.title.en || `Official HSK ${t.hsk_level} (3.0) Mock Test`
                : t.title.vi;

            return (
              <article
                key={t.test_id}
                className="lesson-cover-card mock-cover-card"
                onClick={() => launchTest(t.test_id, 'practice')}
              >
                <div
                  className="lesson-cover-media mock-cover-media"
                  style={{ background: SOFT_MOCK_COVERS[idx % SOFT_MOCK_COVERS.length] }}
                >
                  {customCover ? (
                    <img src={customCover} alt={t.title.zh} />
                  ) : showStatic ? (
                    <img
                      src={staticUrl}
                      alt={t.title.zh}
                      onError={() =>
                        setFailedStatic((prev) => ({ ...prev, [t.test_id]: true }))
                      }
                    />
                  ) : (
                    <div
                      style={{
                        textAlign: 'center',
                        color: 'rgba(47, 95, 143, 0.38)',
                        userSelect: 'none',
                      }}
                    >
                      <div className="zh" style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.1 }}>
                        HSK {t.hsk_level}
                      </div>
                      <div className="zh" style={{ fontSize: 14, fontWeight: 700, marginTop: 3 }}>
                        模拟试卷
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    className="lesson-cover-upload"
                    onClick={(e) => handleCoverUploadClick(e, t.test_id)}
                    title={tr(uiLang, 'Thêm ảnh bìa', 'Add cover image')}
                  >
                    <ImagePlus size={14} /> {tr(uiLang, 'Ảnh bìa', 'Cover')}
                  </button>
                </div>

                <div className="lesson-cover-body mock-cover-body">
                  <div>
                    <div className="row-between mock-meta-row">
                      <span className="eyebrow">
                        HSK {t.hsk_level} — {t.question_count} {tr(uiLang, 'CÂU', 'QS')}
                      </span>
                      {statusPill}
                    </div>
                    <h3 className="zh" style={{ fontSize: 17.5, lineHeight: 1.35 }}>
                      {t.title.zh}
                    </h3>
                    <div className="muted" style={{ fontSize: 13.2, lineHeight: 1.4, marginTop: 3 }}>
                      {testSub}
                    </div>
                  </div>

                  <div className="row" style={{ gap: 8 }}>
                    <button
                      type="button"
                      className="sm"
                      style={{ flex: 1, background: '#ffffff' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        launchTest(t.test_id, 'practice');
                      }}
                    >
                      <Play size={13} /> {tr(uiLang, 'Luyện tập', 'Practice')}
                    </button>
                    <button
                      type="button"
                      className="primary sm"
                      style={{ flex: 1 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        launchTest(t.test_id, 'exam');
                      }}
                    >
                      <Clock size={13} /> {tr(uiLang, `Thi thử (${t.duration_minutes}p)`, `Exam (${t.duration_minutes}m)`)}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {snapshot.mockResults.length > 0 && (
          <section className="card stack-md">
            <div className="eyebrow">{tr(uiLang, 'Lịch sử làm đề thi thử', 'Mock Test History')}</div>
            <div className="stack-xs">
              {snapshot.mockResults.map((res) => (
                <div key={res.id} className="card-flat row-between">
                  <div>
                    <strong>{res.testId.replace(/_/g, ' ').toUpperCase()}</strong> (
                    {res.mode === 'exam' ? tr(uiLang, 'Thi thử', 'Exam') : tr(uiLang, 'Luyện tập', 'Practice')})
                    <div className="muted" style={{ fontSize: 12.5 }}>
                      {tr(uiLang, 'Đọc & Viết', 'Reading & Writing')}: {res.readingCorrect}/{res.readingTotal}.{' '}
                      {tr(uiLang, 'Nghe', 'Listening')}: {res.listeningAnswered} {tr(uiLang, 'câu đúng', 'correct')} (
                      {new Date(res.completedAt).toLocaleDateString(uiLang === 'en' ? 'en-US' : 'vi-VN')})
                    </div>
                  </div>
                  <span className="pill pill-word" style={{ fontSize: 14 }}>
                    {res.estimatedScore} / 200
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  const getQResult = (q: SimQuestion): { show: boolean; isRight: boolean | null } => {
    const chosen = (answers[q.q] || '').trim();
    if (!q.answer) return { show: false, isRight: null };
    const show = submitted || (mode === 'practice' && Boolean(chosen));
    if (!show) return { show: false, isRight: null };
    return {
      show: true,
      isRight: chosen.toUpperCase() === q.answer.trim().toUpperCase(),
    };
  };

  const renderExampleBox = (ex?: SimExample) => {
    if (!ex) return null;
    return (
      <div className="mock-example-box stack-xs">
        <div className="row-between">
          <div className="row" style={{ gap: 7 }}>
            <span className="pill pill-comp zh" style={{ fontSize: 12.5 }}>
              例如
            </span>
            <span className="muted" style={{ fontSize: 12.5, fontWeight: 700 }}>
              {tr(uiLang, 'Câu ví dụ mẫu', 'Sample example')}
            </span>
          </div>
          {ex.answer && !ex.options && !ex.option_images && (
            <span className="pill pill-word">
              {tr(uiLang, 'Đáp án', 'Answer')}: {ex.answer}
              {ex.answer_note ? ` (${ex.answer_note})` : ''}
            </span>
          )}
        </div>

        {ex.option_images && ex.option_images.length > 0 && (
          <div className="three-col" style={{ marginTop: 4 }}>
            {ex.option_images.map((imgOpt) => {
              const isAns = ex.answer === imgOpt.key;
              return (
                <div
                  key={imgOpt.key}
                  className={`mock-img-choice-card ${isAns ? 'correct' : ''}`}
                  style={{ cursor: 'default' }}
                >
                  <span className="mock-img-badge">
                    {imgOpt.key}
                    {isAns ? ' ✓' : ''}
                  </span>
                  <img src={resolveAssetUrl(imgOpt.url)} alt={tr(uiLang, `Ví dụ hình ${imgOpt.key}`, `Example picture ${imgOpt.key}`)} />
                </div>
              );
            })}
          </div>
        )}

        {ex.image_url && (
          <div className="stack-xs" style={{ marginTop: 4 }}>
            <div className="mock-writing-pic-wrap">
              <img src={resolveAssetUrl(ex.image_url)} alt={tr(uiLang, 'Ví dụ đặt câu', 'Sentence example')} />
            </div>
            <div className="row-wrap" style={{ gap: 8, alignItems: 'center' }}>
              {ex.prompt_word && (
                <span className="pill pill-char zh" style={{ fontSize: 15 }}>
                  {ex.prompt_word}
                </span>
              )}
              {ex.sample && (
                <span className="zh" style={{ fontSize: 16, fontWeight: 700, color: 'var(--word-ink)' }}>
                  → {ex.sample}
                </span>
              )}
            </div>
          </div>
        )}

        {ex.zh && (
          <div>
            {ex.pinyin && (
              <div style={{ fontSize: 12.5, color: 'var(--ice-dark)', fontWeight: 700 }}>
                {ex.pinyin}
              </div>
            )}
            <div className="zh" style={{ fontSize: 15.5, fontWeight: 700, lineHeight: 1.65 }}>
              {ex.zh}
            </div>
          </div>
        )}

        {ex.question_zh && (
          <div>
            {ex.question_pinyin && (
              <div style={{ fontSize: 12, color: 'var(--ice-dark)', fontWeight: 700 }}>
                {ex.question_pinyin}
              </div>
            )}
            <div className="zh" style={{ fontSize: 15, fontWeight: 700, color: 'var(--ice-deep)' }}>
              ★ {ex.question_zh}
            </div>
          </div>
        )}

        {ex.options && ex.options.length > 0 && (
          <div className="row-wrap" style={{ gap: 8, marginTop: 2 }}>
            {ex.options.map((opt) => {
              const isAns = ex.answer === opt.key;
              return (
                <div key={opt.key} className={`mock-ex-opt ${isAns ? 'correct' : ''}`}>
                  <strong>{opt.key}.</strong>
                  <span className="zh">{opt.zh}</span>
                  {opt.pinyin && (
                    <span className="muted" style={{ fontSize: 12 }}>
                      {opt.pinyin}
                    </span>
                  )}
                  {isAns && <strong style={{ color: 'var(--word-ink)' }}>✓</strong>}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderPart = (secKey: string, part: SimPart) => {
    const partId = `${testData.test_id}:${secKey}:${part.part}`;
    const keyToQNo = new Map<string, number>();
    for (const q of part.questions) {
      const val = (answers[q.q] || '').trim().toUpperCase();
      if (val) keyToQNo.set(val, q.q);
    }
    const usedKeysInPart = new Set(keyToQNo.keys());
    const activePick = selectedBankKey[partId] || null;

    // 1. Per-question 3-image choice
    if (part.template === 'per_question_images') {
      return (
        <div className="stack-md">
          {renderExampleBox(part.example)}
          {part.questions.map((q) => {
            const chosen = answers[q.q] || '';
            const res = getQResult(q);
            return (
              <div
                key={q.q}
                className="card-flat stack-sm"
                style={{
                  background:
                    res.isRight === true
                      ? 'var(--word-soft)'
                      : res.isRight === false
                      ? 'var(--rev-soft)'
                      : undefined,
                }}
              >
                <div className="row-between">
                  <strong>{tr(uiLang, `Câu ${q.q}`, `Q${q.q}`)}</strong>
                  {res.show && q.answer && (
                    <span className={`pill ${res.isRight ? 'pill-word' : 'pill-rev'}`}>
                      {res.isRight ? tr(uiLang, 'Đúng', 'Correct') : `${tr(uiLang, 'Đáp án', 'Answer')}: ${q.answer}`}
                    </span>
                  )}
                </div>
                <div className="three-col">
                  {(q.option_images || []).map((imgOpt) => {
                    const isPicked = chosen === imgOpt.key;
                    const isAns = res.show && q.answer === imgOpt.key;
                    return (
                      <button
                        key={imgOpt.key}
                        type="button"
                        disabled={submitted}
                        className={`mock-img-choice-card ${
                          isAns
                            ? 'correct'
                            : res.show && isPicked && !res.isRight
                            ? 'incorrect'
                            : isPicked
                            ? 'selected'
                            : ''
                        }`}
                        onClick={() => {
                          playPop();
                          setMockAnswer(q.q, imgOpt.key);
                          if (mode === 'practice' && q.answer) {
                            if (imgOpt.key === q.answer) playCorrect();
                            else playWrong();
                          }
                        }}
                      >
                        <span className="mock-img-badge">{imgOpt.key}</span>
                        <img src={resolveAssetUrl(imgOpt.url)} alt={tr(uiLang, `Câu ${q.q} hình ${imgOpt.key}`, `Q${q.q} picture ${imgOpt.key}`)} />
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    // 2. Shared Picture Bank Match (Images freeze in gray, NEVER vanish!)
    if (part.template === 'image_bank_match' && part.bankImages) {
      return (
        <div className="stack-md">
          {renderExampleBox(part.example)}

          <div className="mock-img-bank">
            {part.bankImages.map((img) => {
              const placedInQ = keyToQNo.get(img.key);
              const isPlaced = placedInQ !== undefined;
              const frozen = Boolean(img.isExample || isPlaced);
              const isSelected = !frozen && activePick === img.key;
              return (
                <button
                  key={img.key}
                  type="button"
                  draggable={!frozen && !submitted}
                  disabled={Boolean(img.isExample) || submitted}
                  onDragStart={(e) => {
                    if (frozen || submitted) return;
                    setDraggingKey(img.key);
                    e.dataTransfer.setData('text/plain', img.key);
                  }}
                  onDragEnd={() => setDraggingKey(null)}
                  className={`mock-img-choice-card ${isSelected ? 'selected' : ''} ${
                    frozen ? 'frozen' : ''
                  }`}
                  onClick={() => {
                    if (img.isExample || submitted) return;
                    if (isPlaced && placedInQ !== undefined) {
                      playPop();
                      setMockAnswer(placedInQ, '');
                      return;
                    }
                    playPop();
                    setSelectedBankKey((p) => ({ ...p, [partId]: isSelected ? null : img.key }));
                  }}
                  title={
                    img.isExample
                      ? tr(uiLang, 'Hình ví dụ', 'Example picture')
                      : isPlaced
                      ? tr(uiLang, `Đã đặt vào Câu ${placedInQ}. Bấm để tháo trả lại.`, `Placed in Q${placedInQ}. Click to return.`)
                      : tr(uiLang, 'Kéo hoặc bấm chọn rồi bấm vào ô câu bên dưới', 'Drag or click to select, then click a slot below')
                  }
                >
                  <span className="mock-img-badge">
                    {img.key}
                    {img.isExample
                      ? tr(uiLang, ' (Ví dụ)', ' (Ex.)')
                      : isPlaced
                      ? tr(uiLang, ` (Câu ${placedInQ})`, ` (Q${placedInQ})`)
                      : ''}
                  </span>
                  <img src={resolveAssetUrl(img.url)} alt={tr(uiLang, `Hình ${img.key}`, `Picture ${img.key}`)} />
                </button>
              );
            })}
          </div>

          <div className="stack-xs">
            {part.questions.map((q) => {
              const chosen = answers[q.q] || '';
              const res = getQResult(q);
              return (
                <div
                  key={q.q}
                  className="card-flat row-between"
                  style={{
                    background:
                      res.isRight === true
                        ? 'var(--word-soft)'
                        : res.isRight === false
                        ? 'var(--rev-soft)'
                        : undefined,
                  }}
                >
                  <div style={{ flex: 1 }}>
                    {q.pinyin && (
                      <div style={{ fontSize: 12.5, color: 'var(--ice-dark)', fontWeight: 700, marginBottom: 1 }}>
                        {q.pinyin}
                      </div>
                    )}
                    <div className="row" style={{ gap: 10 }}>
                      <strong>{tr(uiLang, `Câu ${q.q}`, `Q${q.q}`)}</strong>
                      {q.zh && (
                        <span className="zh" style={{ fontSize: 17, fontWeight: 700 }}>
                          {q.zh}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="row" style={{ gap: 8 }}>
                    {res.show && q.answer && (
                      <span className={`pill ${res.isRight ? 'pill-word' : 'pill-rev'}`}>
                        {res.isRight ? tr(uiLang, 'Đúng', 'Correct') : `${tr(uiLang, 'Đáp án', 'Answer')}: ${q.answer}`}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={submitted}
                      className={`blank-dropzone sm ${chosen ? 'filled' : ''}`}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const k = (e.dataTransfer.getData('text/plain') || draggingKey || '').toUpperCase();
                        setDraggingKey(null);
                        const isEx = part.bankImages?.some((im) => im.key === k && im.isExample);
                        if (k && !isEx && !usedKeysInPart.has(k)) {
                          playPop();
                          setMockAnswer(q.q, k);
                          if (mode === 'practice' && q.answer) {
                            if (k === q.answer) playCorrect();
                            else playWrong();
                          }
                        }
                      }}
                      onClick={() => {
                        if (chosen) {
                          playPop();
                          setMockAnswer(q.q, '');
                          return;
                        }
                        if (activePick && !usedKeysInPart.has(activePick)) {
                          playPop();
                          setMockAnswer(q.q, activePick);
                          setSelectedBankKey((p) => ({ ...p, [partId]: null }));
                          if (mode === 'practice' && q.answer) {
                            if (activePick === q.answer) playCorrect();
                            else playWrong();
                          }
                        }
                      }}
                      title={
                        chosen
                          ? tr(uiLang, 'Bấm để tháo hình đã chọn', 'Click to remove selected picture')
                          : tr(uiLang, 'Kéo hoặc bấm ảnh phía trên rồi bấm vào đây', 'Drag or click a picture above, then click here')
                      }
                    >
                      {chosen ? <strong>{tr(uiLang, `Hình ${chosen}`, `Pic ${chosen}`)}</strong> : <span aria-hidden="true">&nbsp;</span>}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    // 3. Bank Cloze / Dialogue Match / Radical Assembly
    if ((part.template === 'bank_cloze' || part.template === 'radical_cloze') && part.bank) {
      const isRad = part.template === 'radical_cloze';
      const getBankLabel = (k: string) => part.bank?.find((b) => b.key === k)?.zh ?? k;

      return (
        <div className="stack-md">
          {renderExampleBox(part.example)}

          <div
            className={`card-flat row-wrap ${isRad ? 'surface-comp' : ''}`}
            style={{ gap: 8 }}
          >
            {part.bank.map((b) => {
              const placedInQ = keyToQNo.get(b.key);
              const isPlaced = placedInQ !== undefined;
              const frozen = Boolean(b.isExample || isPlaced);
              const isSelected = !frozen && activePick === b.key;
              return (
                <button
                  key={b.key}
                  type="button"
                  draggable={!frozen && !submitted}
                  disabled={Boolean(b.isExample) || submitted}
                  onDragStart={(e) => {
                    if (frozen || submitted) return;
                    setDraggingKey(b.key);
                    e.dataTransfer.setData('text/plain', b.key);
                  }}
                  onDragEnd={() => setDraggingKey(null)}
                  className={`${isRad ? 'rad-bank-tile' : 'cloze-bank-chip'} ${
                    isSelected ? 'primary selected' : ''
                  } ${frozen ? 'frozen' : ''}`}
                  onClick={() => {
                    if (b.isExample || submitted) return;
                    if (isPlaced && placedInQ !== undefined) {
                      playPop();
                      setMockAnswer(placedInQ, '');
                      return;
                    }
                    playPop();
                    setSelectedBankKey((p) => ({ ...p, [partId]: isSelected ? null : b.key }));
                  }}
                  title={
                    b.isExample
                      ? tr(uiLang, 'Đáp án ví dụ', 'Example answer')
                      : isPlaced
                      ? tr(uiLang, `Đã đặt vào Câu ${placedInQ}. Bấm để tháo trả lại.`, `Placed in Q${placedInQ}. Click to return.`)
                      : tr(uiLang, 'Kéo hoặc bấm chọn rồi bấm vào ô trống bên dưới', 'Drag or click to select, then click a blank below')
                  }
                >
                  <span style={{ opacity: 0.7, fontSize: 12, fontWeight: 800 }}>
                    {b.key}.
                    {b.isExample ? tr(uiLang, ' (Ví dụ)', ' (Ex.)') : ''}
                  </span>
                  <span className="zh" style={{ fontSize: isRad ? 22 : 16 }}>
                    {b.zh}
                  </span>
                  {isRad && RADICAL_HINT[b.zh] && (
                    <span className="muted" style={{ fontSize: 11.5 }}>
                      {uiLang === 'en' ? RADICAL_HINT[b.zh].en : RADICAL_HINT[b.zh].vi}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="stack-xs">
            {part.questions.map((q) => {
              const chosen = answers[q.q] || '';
              const res = getQResult(q);
              const text = q.zh || '';
              const hasBlank = /_{2,}|（\s*）|\(\s*\)/.test(text);
              const partsArr = hasBlank ? text.split(/_{2,}|（\s*）|\(\s*\)/g) : [text, ''];

              const handleSlotClick = () => {
                if (chosen) {
                  playPop();
                  setMockAnswer(q.q, '');
                  return;
                }
                if (activePick && !usedKeysInPart.has(activePick)) {
                  playPop();
                  setMockAnswer(q.q, activePick);
                  setSelectedBankKey((p) => ({ ...p, [partId]: null }));
                  if (mode === 'practice' && q.answer) {
                    if (activePick === q.answer) playCorrect();
                    else playWrong();
                  }
                }
              };

              const handleDrop = (e: React.DragEvent) => {
                e.preventDefault();
                const k = (e.dataTransfer.getData('text/plain') || draggingKey || '').toUpperCase();
                setDraggingKey(null);
                const isEx = part.bank?.some((b) => b.key === k && b.isExample);
                if (k && !isEx && !usedKeysInPart.has(k)) {
                  playPop();
                  setMockAnswer(q.q, k);
                  if (mode === 'practice' && q.answer) {
                    if (k === q.answer) playCorrect();
                    else playWrong();
                  }
                }
              };

              return (
                <div
                  key={q.q}
                  className="card-flat stack-xs"
                  style={{
                    background:
                      res.isRight === true
                        ? 'var(--word-soft)'
                        : res.isRight === false
                        ? 'var(--rev-soft)'
                        : undefined,
                  }}
                >
                  {q.pinyin && !isRad && (
                    <div style={{ fontSize: 12.5, color: 'var(--ice-dark)', fontWeight: 700 }}>
                      {q.pinyin}
                    </div>
                  )}
                  <div
                    className="zh"
                    style={{
                      fontSize: isRad ? 19 : 17,
                      lineHeight: 2.1,
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 7,
                    }}
                  >
                    <strong style={{ fontFamily: 'var(--ui)', fontSize: 13.5 }}>
                      {tr(uiLang, `Câu ${q.q}:`, `Q${q.q}:`)}
                    </strong>
                    {isRad && q.pinyin && (
                      <span className="pill pill-char" style={{ fontFamily: 'var(--ui)', fontSize: 13 }}>
                        {q.pinyin}
                      </span>
                    )}
                    {partsArr.map((seg, sIdx) => (
                      <React.Fragment key={sIdx}>
                        {seg && <span>{seg}</span>}
                        {sIdx < partsArr.length - 1 && (
                          <button
                            type="button"
                            disabled={submitted}
                            className={`blank-dropzone sm ${chosen ? 'filled' : ''}`}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={handleDrop}
                            onClick={handleSlotClick}
                            title={
                              chosen
                                ? tr(uiLang, 'Bấm để tháo trả lại kho', 'Click to return to bank')
                                : tr(uiLang, 'Thả hoặc bấm thẻ phía trên rồi bấm vào đây', 'Drag or click a tile above, then click here')
                            }
                          >
                            {chosen ? (
                              <span className="zh" style={{ fontSize: isRad ? 19 : 15.5 }}>
                                {getBankLabel(chosen).length > 8
                                  ? `${chosen}. ${getBankLabel(chosen)}`
                                  : getBankLabel(chosen)}
                              </span>
                            ) : (
                              <span aria-hidden="true">&nbsp;</span>
                            )}
                          </button>
                        )}
                      </React.Fragment>
                    ))}
                  </div>

                  {res.show && q.answer && (
                    <div style={{ fontSize: 13, fontWeight: 700 }}>
                      {res.isRight ? (
                        <span style={{ color: 'var(--word-ink)' }}>
                          {tr(uiLang, 'Đúng', 'Correct')}{q.answer_word ? `: ${q.answer_word}` : ''}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--rev-ink)' }}>
                          {tr(uiLang, 'Đáp án', 'Answer')}: {q.answer}. {getBankLabel(q.answer)}
                          {q.answer_word ? ` (${q.answer_word})` : ''}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    // 4. HSK 3 Writing Part II — Picture + Prompt Word + Batch Chấm câu
    if (part.template === 'image_sentence') {
      const sentJobKey = `${testData.test_id}:mock_sent_batch`;
      const sentState = (snapshot.exerciseState[sentJobKey] as PersistedMockSentBatch | undefined) ?? {
        drafts: {},
      };
      const isGrading = gradingJobs[sentJobKey]?.status === 'running';
      const isFrozen = Boolean(sentState.frozen && sentState.grades);
      const anyWritten = part.questions.some((q) => Boolean((sentState.drafts[String(q.q)] || '').trim()));

      const handleGradeMockSentences = async () => {
        if (isGrading || isFrozen) return;
        await runBatchSentenceGrading({
          jobKey: sentJobKey,
          label: tr(uiLang, 'Chấm đặt câu đề thi HSK 3', 'Grading HSK 3 mock sentences'),
          lessonId: testData.test_id,
          items: part.questions.map((q) => ({
            item_id: String(q.q),
            prompt: tr(
              uiLang,
              `Nhìn hình và đặt câu hoàn chỉnh với từ "${q.prompt_word || q.zh}"`,
              `Look at the picture and write a complete sentence with "${q.prompt_word || q.zh}"`
            ),
            requiredWord: q.prompt_word || q.zh,
            sampleAnswer: q.sample,
            userSentence: sentState.drafts[String(q.q)] || '',
          })),
        });
      };

      const handleSelfMark = (q: SimQuestion, verdict: 'pass' | 'review') => {
        playPop();
        const idStr = String(q.q);
        setExerciseState(sentJobKey, {
          ...sentState,
          selfOverride: { ...(sentState.selfOverride || {}), [idStr]: verdict },
        });
        markMastery({
          itemId: `sent_${sentJobKey}_${idStr}`,
          kind: 'sentence',
          glyph: q.sample || sentState.drafts[idStr] || q.prompt_word || '',
          meaning: tr(
            uiLang,
            `Đặt câu với "${q.prompt_word || q.zh}"`,
            `Make a sentence with "${q.prompt_word || q.zh}"`
          ),
          lessonId: testData.test_id,
          outcome: verdict === 'pass' ? 'pass' : 'wrong',
          enrollInReview: verdict === 'review',
        });
      };

      return (
        <div className="stack-md">
          {renderExampleBox(part.example)}

          {isFrozen && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="sm" onClick={() => setShowSentFeedback((v) => !v)}>
                <Eye size={14} />{' '}
                {showSentFeedback
                  ? tr(uiLang, 'Ẩn nhận xét', 'Hide feedback')
                  : tr(uiLang, 'Xem nhận xét', 'Show feedback')}
              </button>
            </div>
          )}

          {part.questions.map((q) => {
            const idStr = String(q.q);
            const grade = sentState.grades?.[idStr];
            const selfMark = sentState.selfOverride?.[idStr];
            const effPass = selfMark ? selfMark === 'pass' : grade?.status === 'pass';

            return (
              <div
                key={q.q}
                className="card-flat stack-sm"
                style={{
                  background: !isFrozen ? undefined : effPass ? 'var(--word-soft)' : 'var(--rev-soft)',
                }}
              >
                <div className="row-between">
                  <div className="row" style={{ gap: 10 }}>
                    <strong>{tr(uiLang, `Câu ${q.q}`, `Q${q.q}`)}</strong>
                    <span className="pill pill-char zh" style={{ fontSize: 16 }}>
                      {q.prompt_word || q.zh}
                    </span>
                  </div>
                  {isFrozen && (
                    <div className="row" style={{ gap: 6 }}>
                      <button
                        type="button"
                        className={`sm ${selfMark === 'pass' ? 'jade' : ''}`}
                        onClick={() => handleSelfMark(q, 'pass')}
                      >
                        {tr(uiLang, 'Tự chấm: Đạt', 'Self-mark: Pass')}
                      </button>
                      <button
                        type="button"
                        className={`sm ${selfMark === 'review' ? 'pink' : ''}`}
                        onClick={() => handleSelfMark(q, 'review')}
                      >
                        {tr(uiLang, 'Đưa vào Ôn tập', 'Send to Review')}
                      </button>
                    </div>
                  )}
                </div>

                {q.image_url && (
                  <div className="mock-writing-pic-wrap">
                    <img src={resolveAssetUrl(q.image_url)} alt={tr(uiLang, `Hình câu ${q.q}`, `Picture for Q${q.q}`)} />
                  </div>
                )}

                <textarea
                  rows={2}
                  className="zh"
                  disabled={isFrozen}
                  placeholder={tr(
                    uiLang,
                    `Viết trọn vẹn câu tiếng Trung có từ "${q.prompt_word || q.zh}"...`,
                    `Write a complete Chinese sentence using "${q.prompt_word || q.zh}"...`
                  )}
                  value={sentState.drafts[idStr] || ''}
                  onChange={(e) => {
                    if (isFrozen) return;
                    setExerciseState(sentJobKey, {
                      ...sentState,
                      drafts: { ...sentState.drafts, [idStr]: e.target.value },
                    });
                  }}
                />

                {isFrozen && showSentFeedback && grade && (
                  <div className="stack-xs" style={{ fontSize: 13.5 }}>
                    <div style={{ fontWeight: 700 }}>{grade.feedback_vi}</div>
                    {grade.tip_zh && (
                      <div className="mnemonic-yellow">
                        <span className="zh" style={{ fontWeight: 700 }}>
                          {grade.tip_zh}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {isFrozen && q.sample && (
                  <div>
                    <button
                      type="button"
                      className="sm"
                      onClick={() => setRevealedSamples((p) => ({ ...p, [q.q]: !p[q.q] }))}
                    >
                      {revealedSamples[q.q]
                        ? tr(uiLang, 'Ẩn câu mẫu', 'Hide sample')
                        : tr(uiLang, 'Xem câu mẫu', 'Show sample')}
                    </button>
                    {revealedSamples[q.q] && (
                      <div className="mnemonic-yellow" style={{ marginTop: 6 }}>
                        <span className="zh" style={{ fontSize: 15.5, fontWeight: 700 }}>
                          {tr(uiLang, 'Mẫu:', 'Sample:')} {q.sample}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {isGrading && (
            <BearLoadingBar
              label={tr(uiLang, 'Đang chấm toàn bộ câu đặt HSK 3...', 'Grading HSK 3 sentences...')}
            />
          )}

          {!isFrozen && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="primary"
                disabled={!anyWritten || isGrading}
                onClick={handleGradeMockSentences}
              >
                <CheckCircle2 size={15} /> {tr(uiLang, 'Chấm câu', 'Grade sentences')}
              </button>
            </div>
          )}
        </div>
      );
    }

    // 5. Pinyin-to-Hanzi
    if (part.template === 'pinyin_to_hanzi') {
      return (
        <div className="stack-sm">
          {renderExampleBox(part.example)}
          {part.questions.map((q) => {
            const chosen = answers[q.q] || '';
            const res = getQResult(q);
            const rawText = q.zh || '';
            const pyPattern = /（[^）]+）|\([^)]+\)/;
            const splitSegs = pyPattern.test(rawText) ? rawText.split(pyPattern) : [rawText, ''];

            return (
              <div
                key={q.q}
                className="card-flat stack-xs"
                style={{
                  background:
                    res.isRight === true
                      ? 'var(--word-soft)'
                      : res.isRight === false
                      ? 'var(--rev-soft)'
                      : undefined,
                }}
              >
                <div className="row-between">
                  <strong>{tr(uiLang, `Câu ${q.q}`, `Q${q.q}`)}</strong>
                  {res.show && q.answer && (
                    <span className={`pill ${res.isRight ? 'pill-word' : 'pill-rev'}`}>
                      {res.isRight ? tr(uiLang, 'Đúng', 'Correct') : `${tr(uiLang, 'Đáp án', 'Answer')}: ${q.answer}`}
                    </span>
                  )}
                </div>

                <div
                  className="zh"
                  style={{
                    fontSize: 18,
                    fontWeight: 700,
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'flex-end',
                    gap: 6,
                    lineHeight: 2,
                  }}
                >
                  <span>{splitSegs[0]}</span>
                  <span className="mock-p2h-slot">
                    <span className="mock-p2h-py">{q.target_pinyin || ''}</span>
                    <input
                      type="text"
                      className="zh mock-p2h-input"
                      disabled={submitted}
                      maxLength={4}
                      value={chosen}
                      onChange={(e) => setMockAnswer(q.q, e.target.value)}
                      aria-label={tr(uiLang, `Chữ Hán cho ${q.target_pinyin}`, `Chinese character for ${q.target_pinyin}`)}
                    />
                  </span>
                  <span>{splitSegs[1] || ''}</span>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    // 6. Standard MCQ (with shared-passage grouping for HSK 3 Q57-58 & Q59-60)
    const groupedMcq: Array<{ passage?: string; items: SimQuestion[] }> = [];
    for (const q of part.questions) {
      const isSameAsPrev =
        q.passage_zh?.trim() === '（同上）' || q.passage_zh?.trim() === '(同上)';
      if (isSameAsPrev && groupedMcq.length > 0) {
        groupedMcq[groupedMcq.length - 1].items.push(q);
      } else {
        groupedMcq.push({ passage: q.passage_zh, items: [q] });
      }
    }

    const renderMcqOptions = (q: SimQuestion, chosen: string, res: { show: boolean; isRight: boolean | null }) => (
      <div className="row-wrap" style={{ gap: 8, marginTop: 4 }}>
        {(q.options || []).map((opt) => {
          const isPicked = chosen === opt.key;
          const isAns = res.show && q.answer === opt.key;
          const cls = isAns
            ? 'jade'
            : res.show && isPicked && !res.isRight
            ? 'pink'
            : isPicked
            ? 'primary'
            : '';
          const parsed = splitOptPinyin(opt.zh);
          return (
            <button
              key={opt.key}
              type="button"
              className={`sm ${cls}`}
              disabled={submitted}
              onClick={() => {
                playPop();
                setMockAnswer(q.q, opt.key);
                if (mode === 'practice' && q.answer) {
                  if (opt.key === q.answer) playCorrect();
                  else playWrong();
                }
              }}
            >
              <strong>{opt.key}.</strong>
              {parsed.zh ? (
                <span className="zh" style={{ fontSize: 15 }}>
                  {parsed.zh}
                </span>
              ) : null}
              {parsed.pinyin ? (
                <span style={{ fontSize: 11.5, opacity: 0.78 }}>{parsed.pinyin}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    );

    return (
      <div className="stack-sm">
        {renderExampleBox(part.example)}
        {groupedMcq.map((grp, gIdx) => {
          if (grp.items.length > 1) {
            const firstNo = grp.items[0].q;
            const lastNo = grp.items[grp.items.length - 1].q;
            return (
              <div key={`grp_${gIdx}`} className="card-flat stack-md">
                <div className="row-between">
                  <strong>
                    {tr(uiLang, `Câu ${firstNo}–${lastNo}`, `Q${firstNo}–${lastNo}`)}
                  </strong>
                  <span className="pill">{tr(uiLang, 'Đọc chung đoạn văn', 'Shared passage')}</span>
                </div>
                {grp.passage && (
                  <div className="zh" style={{ fontSize: 16.5, fontWeight: 700, lineHeight: 1.75 }}>
                    {grp.passage}
                  </div>
                )}
                <div className="stack-sm">
                  {grp.items.map((q) => {
                    const chosen = answers[q.q] || '';
                    const res = getQResult(q);
                    return (
                      <div
                        key={q.q}
                        className="card-flat stack-xs"
                        style={{
                          background:
                            res.isRight === true
                              ? 'var(--word-soft)'
                              : res.isRight === false
                              ? 'var(--rev-soft)'
                              : 'rgba(255,255,255,0.72)',
                        }}
                      >
                        <div className="row-between">
                          <div className="row" style={{ gap: 8 }}>
                            <strong>{tr(uiLang, `Câu ${q.q}`, `Q${q.q}`)}</strong>
                            {q.question_zh && (
                              <span className="zh" style={{ fontSize: 15.5, color: 'var(--ice-dark)', fontWeight: 700 }}>
                                ★ {q.question_zh}
                              </span>
                            )}
                          </div>
                          {res.show && q.answer && (
                            <span className={`pill ${res.isRight ? 'pill-word' : 'pill-rev'}`}>
                              {res.isRight ? tr(uiLang, 'Đúng', 'Correct') : `${tr(uiLang, 'Đáp án', 'Answer')}: ${q.answer}`}
                            </span>
                          )}
                        </div>
                        {renderMcqOptions(q, chosen, res)}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          }

          const q = grp.items[0];
          const chosen = answers[q.q] || '';
          const res = getQResult(q);
          return (
            <div
              key={q.q}
              className="card-flat stack-xs"
              style={{
                background:
                  res.isRight === true
                    ? 'var(--word-soft)'
                    : res.isRight === false
                    ? 'var(--rev-soft)'
                    : undefined,
              }}
            >
              <div className="row-between">
                <strong>{tr(uiLang, `Câu ${q.q}`, `Q${q.q}`)}</strong>
                {res.show && q.answer && (
                  <span className={`pill ${res.isRight ? 'pill-word' : 'pill-rev'}`}>
                    {res.isRight ? tr(uiLang, 'Đúng', 'Correct') : `${tr(uiLang, 'Đáp án', 'Answer')}: ${q.answer}`}
                  </span>
                )}
              </div>

              {q.passage_zh && (
                <div className="zh" style={{ fontSize: 16.5, fontWeight: 700, lineHeight: 1.7 }}>
                  {q.passage_zh}
                </div>
              )}
              {q.question_zh && (
                <div className="zh" style={{ fontSize: 15.5, color: 'var(--ice-dark)', fontWeight: 700 }}>
                  ★ {q.question_zh}
                </div>
              )}
              {q.zh && (
                <div className="zh" style={{ fontSize: 17, fontWeight: 700 }}>
                  {q.zh}
                </div>
              )}
              {renderMcqOptions(q, chosen, res)}
            </div>
          );
        })}
      </div>
    );
  };

  // Compute rich DeckSummary-style celebration metrics for the submitted result card!
  const resultMetrics = submitted
    ? computeDeckMetrics({
        correct: scoreStats.totalCorrect,
        total: scoreStats.totalGradable,
        elapsedSeconds: submittedDurationSec || 1,
      })
    : null;

  const tierClass: Record<DeckOutcomeTier, string> = {
    S: 'tier-s',
    A: 'tier-a',
    B: 'tier-b',
    C: 'tier-c',
  };
  const passedHsk = scoreStats.estimatedScore >= 120;

  return (
    <div className="page-content wide stack-lg" ref={topAnchorRef}>
      {/* Exam Header — Locked to selected mode, NO mode switching & NO manual Start button */}
      <div className="card surface-char row-between">
        <div className="stack-xs">
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="sm" onClick={handleRequestExit}>
              {tr(uiLang, '← Danh sách đề', '← Mock tests')}
            </button>
            <span className={`pill ${mode === 'exam' ? 'pill-char' : 'pill-word'}`}>
              {mode === 'exam' ? tr(uiLang, 'Thi thử', 'Exam') : tr(uiLang, 'Luyện tập', 'Practice')}
            </span>
          </div>
          <h2 className="zh">{testData.title.zh}</h2>
          <div className="muted" style={{ fontSize: 13.5, fontWeight: 700 }}>
            {uiLang === 'en'
              ? testData.title.en || `Official HSK ${testData.hsk_level} (3.0) Mock Test`
              : testData.title.vi}
          </div>
        </div>

        <div className="row" style={{ gap: 8 }}>
          {mode === 'exam' && (
            <div
              className="mock-timer-badge"
              aria-label={tr(uiLang, 'Thời gian còn lại', 'Time remaining')}
            >
              <Clock size={15} />
              <span>{fmtCountdown(secondsLeft)}</span>
            </div>
          )}
        </div>
      </div>

      {(activeSummary?.audio || testData.audio) && (
        <AudioTrackPlayer src={activeSummary?.audio || testData.audio} />
      )}

      {/* Redesigned Celebration Result Card (inherits DeckSummaryCard + dashed aesthetic + emojis!) */}
      {submitted && resultMetrics && (
        <div className="duo-card summary-card mock-result-card">
          <CelebrationCanvas intensity={resultMetrics.outcome.confetti} />

          <div className="mock-result-inner">
            <div className={`summary-badge-ring ${tierClass[resultMetrics.outcome.tier]}`}>
              {resultMetrics.outcome.emoji}
            </div>

            <div className="stack-xs" style={{ justifyItems: 'center' }}>
              <span className={`pill ${passedHsk ? 'pill-word' : 'pill-rev'}`} style={{ fontSize: 12.5 }}>
                {passedHsk
                  ? tr(uiLang, 'Đạt chuẩn HSK', 'HSK Passed')
                  : tr(uiLang, 'Cần ôn thêm để đạt chuẩn (120/200)', 'Keep practicing to pass (120/200)')}
              </span>

              <button
                type="button"
                className="ghost"
                style={{ padding: '2px 10px', gap: 6 }}
                onClick={() => speakChinese(resultMetrics.outcome.zh)}
                title={tr(uiLang, 'Nghe lời khen tiếng Trung', 'Listen to Chinese phrase')}
              >
                <span className="zh" style={{ fontSize: 34, fontWeight: 900, color: 'var(--ink-deep)' }}>
                  {resultMetrics.outcome.zh}
                </span>
                <Volume2 size={17} />
              </button>

              <div style={{ fontSize: 18.5, fontWeight: 800, color: 'var(--ink-deep)' }}>
                {uiLang === 'en' ? resultMetrics.outcome.en : resultMetrics.outcome.vi}
              </div>

              <div className="mock-score-hero">
                <span className="mock-score-num">{scoreStats.estimatedScore}</span>
                <span className="mock-score-den">{tr(uiLang, '/ 200 điểm', '/ 200 pts')}</span>
              </div>
            </div>

            <div className="mock-result-divider" />

            <div className="summary-metrics">
              <div className="summary-metric">
                <span className="summary-metric-val">
                  🎧 {scoreStats.lCorrect}/{scoreStats.lQs.length}
                </span>
                <span className="summary-metric-lbl">{tr(uiLang, 'Nghe hiểu', 'Listening')}</span>
              </div>
              <div className="summary-metric">
                <span className="summary-metric-val">
                  📖 {scoreStats.oCorrect}/{scoreStats.oQs.length}
                </span>
                <span className="summary-metric-lbl">{tr(uiLang, 'Đọc & Viết', 'Reading & Writing')}</span>
              </div>
              <div className="summary-metric">
                <span className="summary-metric-val">
                  🎯 {resultMetrics.accuracyLabel}
                </span>
                <span className="summary-metric-lbl">
                  ⏱ {formatDeckTime(submittedDurationSec || 1)}
                </span>
              </div>
            </div>

            <div className="row-wrap" style={{ justifyContent: 'center', gap: 10, marginTop: 4 }}>
              <button
                type="button"
                style={{ background: '#ffffff' }}
                onClick={() => {
                  setActiveTestId(null);
                }}
              >
                {tr(uiLang, '← Danh sách đề', '← Mock tests')}
              </button>
              <button type="button" className="primary" onClick={resetMock}>
                <RotateCcw size={15} /> {tr(uiLang, 'Làm lại đề', 'Retake')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sections & Parts */}
      {testData.sections.map((sec) => (
        <div key={sec.section} className="stack-md">
          <div className="card-flat" style={{ background: 'var(--ice-soft)' }}>
            <h2 style={{ color: 'var(--ice-dark)' }}>
              {getMockSectionLabel(sec.section, sec.label_vi, uiLang)}
            </h2>
          </div>

          {sec.parts.map((part) => (
            <section key={`${sec.section}-${part.part}-${part.range || ''}`} className="card stack-md">
              <div className="row-between">
                <h3>
                  {tr(uiLang, `Phần ${part.part}`, `Part ${part.part}`)}{' '}
                  {part.range ? tr(uiLang, `(Câu ${part.range})`, `(Q${part.range})`) : ''}
                </h3>
                <span className="muted" style={{ fontSize: 13 }}>
                  {uiLang === 'en' ? getMockPartInstructionEn(part.instruction_vi) : part.instruction_vi}
                </span>
              </div>
              {renderPart(sec.section, part)}
            </section>
          ))}
        </div>
      ))}

      {!submitted && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="primary" onClick={handleSubmit}>
            <FileCheck2 size={16} /> {tr(uiLang, 'Nộp bài', 'Submit')}
          </button>
        </div>
      )}

      {/* 3-2-1 Exam Start Countdown Overlay */}
      {countdownSec !== null &&
        countdownSec > 0 &&
        createPortal(
          <div
            className="mock-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={tr(uiLang, 'Bắt đầu thi', 'Starting exam')}
          >
            <div className="mock-countdown-card">
              <div className="eyebrow" style={{ fontSize: 12.5, color: 'var(--ice-dark)' }}>
                {tr(uiLang, 'Bắt đầu thi trong', 'Exam starts in')}
              </div>
              <div key={countdownSec} className="mock-countdown-num">
                {countdownSec}
              </div>
              <div className="zh" style={{ fontSize: 16, fontWeight: 800, color: 'var(--ink-deep)' }}>
                {testData.title.zh}
              </div>
              <div className="muted" style={{ fontSize: 13 }}>
                {tr(
                  uiLang,
                  `Thời gian làm bài: ${testData.duration_minutes} phút`,
                  `Time limit: ${testData.duration_minutes} min`
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Exit Confirmation Modal (Applies to ← Danh sách đề AND any sidebar menu click!) */}
      {(showExitConfirm || Boolean(pendingExitTab)) &&
        createPortal(
          <div
            className="mock-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={tr(uiLang, 'Xác nhận thoát', 'Confirm exit')}
          >
            <div className="mock-exit-modal stack-md">
              <div className="stack-xs" style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 30 }}>⚠️</div>
                <h3 style={{ fontSize: 18 }}>
                  {tr(uiLang, 'Bạn sẽ mất tiến độ bài làm khi thoát.', 'You will lose your progress if you leave.')}
                </h3>
              </div>
              <div className="row" style={{ gap: 10 }}>
                <button
                  type="button"
                  style={{ flex: 1, background: '#ffffff' }}
                  onClick={handleConfirmExit}
                >
                  {tr(uiLang, 'Thoát', 'Leave')}
                </button>
                <button
                  type="button"
                  className="primary"
                  style={{ flex: 1 }}
                  onClick={handleCancelExit}
                >
                  {tr(uiLang, 'Làm tiếp', 'Continue')}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
