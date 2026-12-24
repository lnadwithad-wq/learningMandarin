import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Mic, MicOff, Volume2 } from 'lucide-react';
import { useLearner } from '../../context/LearnerContext';
import { useDeckTracker } from '../../hooks/useDeckTracker';
import { speakChinese, stopChineseTts } from '../../utils/audioEngine';
import {
  buildPinyinLookup,
  scoreChineseSpeech,
  type SpeechScoreResult,
} from '../../utils/gamification';
import { playCorrect, playPop, playWrong } from '../../utils/soundEngine';
import { DeckSummaryCard } from '../DeckSummaryCard';
import { pickText, tr } from '../../utils/i18n';

export interface SpeakDeckItem {
  zh: string;
  pinyin?: string;
  vi: string;
  en?: string;
}

interface SpeakDeckExerciseProps {
  items: SpeakDeckItem[];
  showPinyinGlobal: boolean;
  lessonId?: string;
  onRate?: (item: SpeakDeckItem, rating: 'again' | 'good' | 'easy') => void;
  onFinishDeck?: () => void;
}

interface QueueEntry {
  uid: number;
  item: SpeakDeckItem;
  misses: number;
  totalFails: number;
  everMissed: boolean;
  recorded: boolean;
}

function getSpeechRecCtor(): (new () => any) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => any;
    webkitSpeechRecognition?: new () => any;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

// Patient pause window (ms) AFTER user speaks so thinking mid-sentence never triggers premature fail
const SPEECH_SETTLE_MS = 2600;
// Review pause (ms) after answering so learner can check pinyin/meaning and audio never overlaps
const POST_ANSWER_DELAY_MS = 4000;

export function SpeakDeckExercise({
  items,
  showPinyinGlobal,
  lessonId,
  onRate,
  onFinishDeck,
}: SpeakDeckExerciseProps) {
  const { master, markMastery, uiLang } = useLearner();
  const pinyinLookup = useMemo(() => buildPinyinLookup(master), [master]);
  const tracker = useDeckTracker();

  const [queue, setQueue] = useState<QueueEntry[]>(() =>
    items.map((item, idx) => ({
      uid: idx,
      item,
      misses: 0,
      totalFails: 0,
      everMissed: false,
      recorded: false,
    }))
  );
  const [cleared, setCleared] = useState(0);
  const [cardState, setCardState] = useState<'idle' | 'ok' | 'retry' | 'fail'>('idle');
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [spokenPreview, setSpokenPreview] = useState<string>('');
  const [lastScore, setLastScore] = useState<SpeechScoreResult | null>(null);
  const [pronScores, setPronScores] = useState<number[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [listening, setListening] = useState(false);
  const [continuousMode, setContinuousMode] = useState(false);
  const [speechFailed, setSpeechFailed] = useState<boolean>(() => !getSpeechRecCtor());
  const [waveTick, setWaveTick] = useState(0);

  const recRef = useRef<{ abort: () => void; stop: () => void } | null>(null);
  const continuousRef = useRef(false);
  const manualStopRef = useRef(false);
  const advanceTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const autoStartTimerRef = useRef<number | null>(null);
  const finalSegmentsRef = useRef<string[]>([]);
  const latestInterimRef = useRef<string>('');
  const activeEntryRef = useRef<QueueEntry | null>(null);
  const pendingAdvanceFnRef = useRef<(() => void) | null>(null);

  const total = items.length;
  const currentEntry = queue[0];
  const current = currentEntry?.item;
  activeEntryRef.current = currentEntry ?? null;

  const clearSettleTimer = () => {
    if (settleTimerRef.current) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  };

  const clearCardTimers = () => {
    clearSettleTimer();
    pendingAdvanceFnRef.current = null;
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (autoStartTimerRef.current) {
      window.clearTimeout(autoStartTimerRef.current);
      autoStartTimerRef.current = null;
    }
  };

  const stopMic = useCallback((isManual = true) => {
    manualStopRef.current = isManual;
    clearSettleTimer();
    if (recRef.current) {
      try {
        recRef.current.abort();
      } catch {
        // ignore
      }
      recRef.current = null;
    }
    finalSegmentsRef.current = [];
    latestInterimRef.current = '';
    setListening(false);
    setSpokenPreview('');
  }, []);

  const stopContinuous = useCallback(() => {
    continuousRef.current = false;
    setContinuousMode(false);
    stopMic(true);
    setStatusMsg('');
  }, [stopMic]);

  useEffect(() => {
    return () => {
      continuousRef.current = false;
      stopMic(true);
      clearCardTimers();
    };
  }, [stopMic]);

  useEffect(() => {
    if (!listening) return;
    const id = window.setInterval(() => setWaveTick((t) => t + 1), 110);
    return () => window.clearInterval(id);
  }, [listening]);

  const passCard = useCallback(
    (
      entry: QueueEntry,
      rating: 'good' | 'easy' = 'good',
      scoreInfo?: SpeechScoreResult,
      autoDelayMs = POST_ANSWER_DELAY_MS
    ) => {
      stopMic(true);
      stopChineseTts();
      clearCardTimers();
      playCorrect();

      if (!entry.recorded) {
        tracker.record(true);
      }
      if (scoreInfo) {
        setLastScore(scoreInfo);
        setPronScores((prev) => [...prev, scoreInfo.scorePct]);
      }

      setCardState('ok');
      setRevealed(true);
      setStatusMsg(
        scoreInfo
          ? tr(uiLang, `Chuẩn rồi (${scoreInfo.scorePct}%).`, `Great (${scoreInfo.scorePct}%).`)
          : tr(uiLang, 'Chuẩn rồi.', 'Great.')
      );
      onRate?.(entry.item, rating);

      if (entry.everMissed) {
        markMastery({
          itemId: `speak_${lessonId || 'deck'}_${entry.item.zh}`,
          kind: 'speaking',
          glyph: entry.item.zh,
          pinyin: entry.item.pinyin,
          meaning: pickText(uiLang, entry.item.vi, entry.item.en),
          meaningVi: entry.item.vi,
          meaningEn: entry.item.en,
          lessonId,
          outcome: 'wrong',
          enrollInReview: true,
          skipWrongIncrement: true,
        });
      }

      const doAdvance = () => {
        stopChineseTts();
        clearCardTimers();
        setQueue((prev) => {
          const next = prev.slice(1);
          if (next.length === 0) {
            continuousRef.current = false;
            setContinuousMode(false);
            tracker.finish();
            onFinishDeck?.();
          }
          return next;
        });
        setCleared((c) => c + 1);
        setCardState('idle');
        setRevealed(false);
        setStatusMsg('');
        setLastScore(null);
      };
      pendingAdvanceFnRef.current = doAdvance;
      advanceTimerRef.current = window.setTimeout(doAdvance, autoDelayMs);
    },
    [lessonId, markMastery, onFinishDeck, onRate, stopMic, tracker, uiLang]
  );

  const missCard = useCallback(
    (entry: QueueEntry, scoreInfo?: SpeechScoreResult) => {
      stopMic(true);
      clearCardTimers();
      playWrong();

      const nextMisses = entry.misses + 1;
      if (scoreInfo) {
        setLastScore(scoreInfo);
      }

      markMastery({
        itemId: `speak_${lessonId || 'deck'}_${entry.item.zh}`,
        kind: 'speaking',
        glyph: entry.item.zh,
        pinyin: entry.item.pinyin,
        meaning: pickText(uiLang, entry.item.vi, entry.item.en),
        meaningVi: entry.item.vi,
        meaningEn: entry.item.en,
        lessonId,
        outcome: 'wrong',
        enrollInReview: true,
      });

      if (nextMisses === 1) {
        if (!entry.recorded) {
          tracker.record(false);
        }
        setQueue((prev) => [
          { ...prev[0], misses: 1, everMissed: true, recorded: true },
          ...prev.slice(1),
        ]);
        setCardState('retry');
        setStatusMsg(
          scoreInfo
            ? scoreInfo.verdict === 'close'
              ? tr(
                  uiLang,
                  `Gần đúng (${scoreInfo.scorePct}%). Thử nói lại nhé.`,
                  `Almost there (${scoreInfo.scorePct}%). Try speaking again.`
                )
              : tr(
                  uiLang,
                  `Chưa khớp (${scoreInfo.scorePct}%). Thử nói lại nhé.`,
                  `Not a match yet (${scoreInfo.scorePct}%). Try again.`
                )
            : tr(uiLang, 'Thử nói lại nhé.', 'Try speaking again.')
        );
        return;
      }

      if (!entry.recorded) {
        tracker.record(false);
      }
      if (scoreInfo) {
        setPronScores((prev) => [...prev, scoreInfo.scorePct]);
      }

      const nextTotalFails = entry.totalFails + 1;
      const retireCard = nextTotalFails >= 3;

      setCardState('fail');
      setRevealed(true);
      setStatusMsg(
        retireCard
          ? tr(
              uiLang,
              'Đã thử 3 lượt. Lưu vào Ôn tập để luyện sau.',
              '3 attempts reached. Saved to Review for later practice.'
            )
          : tr(
              uiLang,
              'Đưa xuống cuối bộ thẻ và lưu vào Ôn tập.',
              'Moved to the back of the deck and saved to Review.'
            )
      );
      stopChineseTts();
      speakChinese(entry.item.zh);
      onRate?.(entry.item, 'again');

      const doAdvanceFail = () => {
        stopChineseTts();
        clearCardTimers();
        setQueue((prev) => {
          if (retireCard) {
            const next = prev.slice(1);
            if (next.length === 0) {
              continuousRef.current = false;
              setContinuousMode(false);
              tracker.finish();
              onFinishDeck?.();
            }
            return next;
          }
          if (prev.length <= 1) {
            return [{ ...prev[0], misses: 0, totalFails: nextTotalFails, everMissed: true, recorded: true }];
          }
          const [first, ...rest] = prev;
          return [
            ...rest,
            { ...first, misses: 0, totalFails: nextTotalFails, everMissed: true, recorded: true },
          ];
        });
        if (retireCard) setCleared((c) => c + 1);
        setCardState('idle');
        setRevealed(false);
        setStatusMsg('');
        setLastScore(null);
      };
      pendingAdvanceFnRef.current = doAdvanceFail;
      advanceTimerRef.current = window.setTimeout(doAdvanceFail, POST_ANSWER_DELAY_MS);
    },
    [lessonId, markMastery, onFinishDeck, onRate, stopMic, tracker, uiLang]
  );

  const evaluateSpokenBuffer = useCallback(
    (entry: QueueEntry) => {
      const combined = [...finalSegmentsRef.current, latestInterimRef.current]
        .join('')
        .trim();
      if (!combined) return;
      const scored = scoreChineseSpeech([combined], entry.item.zh, pinyinLookup);
      if (scored.verdict === 'exact') {
        passCard(entry, entry.misses === 0 ? 'easy' : 'good', scored);
      } else {
        missCard(entry, scored);
      }
    },
    [missCard, passCard, pinyinLookup]
  );

  const startRecognitionFor = useCallback(
    (entry: QueueEntry) => {
      const SpeechRec = getSpeechRecCtor();
      if (!SpeechRec) {
        continuousRef.current = false;
        setContinuousMode(false);
        setSpeechFailed(true);
        setStatusMsg(
          tr(
            uiLang,
            'Trình duyệt không hỗ trợ micro. Dùng nút tự kiểm tra bên dưới.',
            'Speech recognition is not supported here. Use the self-check buttons below.'
          )
        );
        return;
      }

      stopMic(true);
      stopChineseTts();
      manualStopRef.current = false;
      finalSegmentsRef.current = [];
      latestInterimRef.current = '';

      const rec = new SpeechRec();
      recRef.current = rec;
      rec.lang = 'zh-CN';
      rec.continuous = true; // Stay patient while user pauses to think!
      rec.interimResults = true;
      rec.maxAlternatives = 5;

      let evaluated = false;
      setListening(true);
      setSpokenPreview('');
      if (entry.misses === 0) {
        setCardState('idle');
        setLastScore(null);
        setStatusMsg(
          tr(
            uiLang,
            'Đang chờ bạn đọc. Cứ từ từ suy nghĩ nhé.',
            'Listening patiently. Take your time.'
          )
        );
      }

      const schedulePatientEvaluate = () => {
        clearSettleTimer();
        settleTimerRef.current = window.setTimeout(() => {
          if (evaluated || recRef.current !== rec) return;
          const combined = [...finalSegmentsRef.current, latestInterimRef.current].join('').trim();
          if (!combined) return; // Never fail on pure silence!
          evaluated = true;
          evaluateSpokenBuffer(entry);
        }, SPEECH_SETTLE_MS);
      };

      rec.onresult = (e: any) => {
        if (evaluated) return;
        const finals: string[] = [];
        let interim = '';
        const latestAlts: string[] = [];

        for (let i = 0; i < e.results.length; i++) {
          const res = e.results[i];
          const txt = res[0]?.transcript || '';
          if (res.isFinal) {
            finals.push(txt);
            for (let a = 0; a < res.length; a++) {
              if (res[a]?.transcript) latestAlts.push(res[a].transcript);
            }
          } else {
            interim += txt;
          }
        }

        finalSegmentsRef.current = finals;
        latestInterimRef.current = interim;
        const combined = [...finals, interim].join('').trim();
        setSpokenPreview(combined);

        if (!combined) return;

        // Instant pass if already an exact match (snappy when right, patient when thinking!)
        const candidates = [combined, ...latestAlts].filter(Boolean);
        const quickCheck = scoreChineseSpeech(candidates, entry.item.zh, pinyinLookup);
        if (quickCheck.verdict === 'exact') {
          evaluated = true;
          passCard(entry, entry.misses === 0 ? 'easy' : 'good', quickCheck);
          return;
        }

        // Otherwise wait patiently for 2.6s of silence after last word before grading
        schedulePatientEvaluate();
      };

      rec.onerror = (ev: any) => {
        if (manualStopRef.current || evaluated) return;
        const code = ev?.error || '';
        if (code === 'aborted') return;

        // Patiently ignore no-speech while user is thinking!
        if (code === 'no-speech') {
          clearSettleTimer();
          setListening(false);
          recRef.current = null;
          if (continuousRef.current) {
            setStatusMsg(
              tr(
                uiLang,
                'Đang chờ bạn đọc. Cứ từ từ suy nghĩ nhé.',
                'Listening patiently. Take your time.'
              )
            );
            autoStartTimerRef.current = window.setTimeout(() => {
              if (continuousRef.current && activeEntryRef.current?.uid === entry.uid) {
                startRecognitionFor(entry);
              }
            }, 350);
          }
          return;
        }

        clearSettleTimer();
        setListening(false);
        setSpokenPreview('');
        recRef.current = null;
        continuousRef.current = false;
        setContinuousMode(false);
        setSpeechFailed(true);
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setStatusMsg(
            tr(
              uiLang,
              'Chưa cấp quyền micro. Mở quyền mic hoặc dùng tự kiểm tra.',
              'Microphone permission denied. Allow mic access or use self-check below.'
            )
          );
        } else if (code === 'audio-capture') {
          setStatusMsg(
            tr(
              uiLang,
              'Không tìm thấy micro. Dùng chế độ tự kiểm tra bên dưới.',
              'No microphone found. Use self-check below.'
            )
          );
        } else if (code === 'network') {
          setStatusMsg(
            tr(
              uiLang,
              'Không kết nối được nhận diện giọng nói. Dùng tự kiểm tra bên dưới.',
              'Speech service unavailable. Use self-check below.'
            )
          );
        } else {
          setStatusMsg(
            tr(
              uiLang,
              'Chưa nhận rõ. Bấm micro lại hoặc tự kiểm tra bên dưới.',
              'Could not hear clearly. Tap mic again or use self-check below.'
            )
          );
        }
      };

      rec.onend = () => {
        if (recRef.current === rec) recRef.current = null;
        if (manualStopRef.current || evaluated) {
          setListening(false);
          return;
        }
        // If browser ended the stream while user was still thinking (no speech yet),
        // seamlessly keep waiting instead of marking wrong!
        const combined = [...finalSegmentsRef.current, latestInterimRef.current].join('').trim();
        if (combined) {
          evaluated = true;
          evaluateSpokenBuffer(entry);
        } else if (continuousRef.current) {
          setListening(false);
          autoStartTimerRef.current = window.setTimeout(() => {
            if (continuousRef.current && activeEntryRef.current?.uid === entry.uid) {
              startRecognitionFor(entry);
            }
          }, 350);
        } else {
          setListening(false);
        }
      };

      try {
        rec.start();
      } catch {
        clearSettleTimer();
        continuousRef.current = false;
        setContinuousMode(false);
        setListening(false);
        setSpeechFailed(true);
        setStatusMsg(
          tr(
            uiLang,
            'Không khởi động được micro. Dùng tự kiểm tra bên dưới.',
            'Could not start microphone. Use self-check below.'
          )
        );
      }
    },
    [evaluateSpokenBuffer, passCard, pinyinLookup, stopMic, uiLang]
  );

  // Continuous hands-free auto-restart when moving to the next card or retrying
  useEffect(() => {
    if (!continuousRef.current || !currentEntry) return;
    if (cardState !== 'idle' && cardState !== 'retry') return;
    if (listening) return;

    const delay = cardState === 'retry' ? 750 : 380;
    autoStartTimerRef.current = window.setTimeout(() => {
      if (continuousRef.current && currentEntry) {
        startRecognitionFor(currentEntry);
      }
    }, delay);

    return () => {
      if (autoStartTimerRef.current) {
        window.clearTimeout(autoStartTimerRef.current);
        autoStartTimerRef.current = null;
      }
    };
  }, [currentEntry, cardState, listening, startRecognitionFor]);

  const handleToggleMic = () => {
    if (!currentEntry || !current || cardState === 'ok' || cardState === 'fail') return;

    if (continuousMode || listening) {
      stopContinuous();
      return;
    }

    continuousRef.current = true;
    setContinuousMode(true);
    setSpeechFailed(false);
    startRecognitionFor(currentEntry);
  };

  const skipCard = () => {
    if (!currentEntry || cardState === 'ok' || cardState === 'fail') return;
    stopMic(true);
    stopChineseTts();
    clearCardTimers();
    playPop();
    if (!currentEntry.recorded) {
      tracker.record(false);
    }
    setQueue((prev) => {
      const next = prev.slice(1);
      if (next.length === 0) {
        continuousRef.current = false;
        setContinuousMode(false);
        tracker.finish();
        onFinishDeck?.();
      }
      return next;
    });
    setCleared((c) => c + 1);
    setCardState('idle');
    setRevealed(false);
    setStatusMsg('');
    setLastScore(null);
  };

  const resetDeck = () => {
    stopContinuous();
    stopChineseTts();
    clearCardTimers();
    tracker.reset();
    setQueue(
      items.map((item, idx) => ({
        uid: idx,
        item,
        misses: 0,
        totalFails: 0,
        everMissed: false,
        recorded: false,
      }))
    );
    setCleared(0);
    setCardState('idle');
    setRevealed(false);
    setStatusMsg('');
    setLastScore(null);
    setPronScores([]);
  };

  if (!current || !currentEntry) {
    const avgPron =
      pronScores.length > 0
        ? Math.round(pronScores.reduce((a, b) => a + b, 0) / pronScores.length)
        : null;

    return (
      <div className="duo-stage">
        <DeckSummaryCard
          correct={tracker.correct}
          total={Math.max(tracker.total, total)}
          elapsedSeconds={tracker.getElapsedSeconds()}
          maxStreak={tracker.maxStreak}
          subtitle={
            avgPron !== null
              ? tr(
                  uiLang,
                  `Độ khớp phát âm trung bình: ${avgPron}%`,
                  `Average pronunciation match: ${avgPron}%`
                )
              : undefined
          }
          onRetry={resetDeck}
        />
      </div>
    );
  }

  const pct = Math.round((cleared / Math.max(1, total)) * 100);
  const cardBg =
    cardState === 'ok'
      ? 'var(--word-soft)'
      : cardState === 'retry'
      ? 'var(--warn-soft)'
      : cardState === 'fail'
      ? 'var(--rev-soft)'
      : undefined;

  return (
    <div className="duo-stage">
      <div className="progress-track">
        <div className="progress-fill jade" style={{ width: `${pct}%` }} />
      </div>

      <div className="duo-card" style={{ textAlign: 'center', background: cardBg }}>
        <div className="row-between">
          <div className="row" style={{ gap: 6 }}>
            <span className="pill">
              {Math.min(cleared + 1, total)} / {total}
            </span>
            {continuousMode && (
              <span className="pill pill-word">{tr(uiLang, 'Chạy liên tiếp', 'Continuous')}</span>
            )}
          </div>
          <div className="row" style={{ gap: 4 }}>
            <button
              type="button"
              className="ghost icon-only"
              onClick={() => speakChinese(current.zh)}
              aria-label={tr(uiLang, 'Nghe mẫu', 'Listen')}
              title={tr(uiLang, 'Nghe mẫu', 'Listen')}
            >
              <Volume2 size={16} />
            </button>
            <button type="button" className="ghost sm" onClick={skipCard}>
              {tr(uiLang, 'Bỏ qua', 'Skip')}
            </button>
          </div>
        </div>

        <div style={{ padding: '14px 4px 8px' }}>
          {lastScore && lastScore.charDiff.length > 0 ? (
            <div className="speak-diff-row" aria-label={tr(uiLang, 'Kết quả từng chữ', 'Character match result')}>
              {lastScore.charDiff.map((d, i) => (
                <span key={i} className={`speak-char-chip ${d.status}`}>
                  {d.char}
                </span>
              ))}
            </div>
          ) : (
            <div className="zh" style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.4 }}>
              {current.zh}
            </div>
          )}

          {(showPinyinGlobal || revealed) && current.pinyin && (
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ice-dark)', marginTop: 8 }}>
              {current.pinyin}
            </div>
          )}
          {revealed && (
            <div className="muted" style={{ fontSize: 14.5, fontWeight: 700, marginTop: 4 }}>
              {pickText(uiLang, current.vi, current.en)}
            </div>
          )}
        </div>

        {/* Single calm status line */}
        {(statusMsg || (listening && spokenPreview)) && (
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <span
              className={`pill ${
                cardState === 'ok'
                  ? 'pill-word'
                  : cardState === 'fail'
                  ? 'pill-rev'
                  : ''
              }`}
              style={{
                padding: '5px 14px',
                fontSize: 13,
                background: cardState === 'retry' ? 'var(--warn-soft)' : undefined,
                color: cardState === 'retry' ? 'var(--warn-ink)' : undefined,
              }}
            >
              {listening && spokenPreview ? `“${spokenPreview}”` : statusMsg}
            </span>
          </div>
        )}

        {/* Primary Continuous Microphone Button + Instant Submit when spoken */}
        <div className="row-wrap" style={{ justifyContent: 'center', gap: 10 }}>
          <button
            type="button"
            className={continuousMode || listening ? 'pink' : 'primary'}
            style={{ padding: '12px 26px', borderRadius: 999, fontSize: 14.5 }}
            disabled={cardState === 'ok' || cardState === 'fail'}
            onClick={handleToggleMic}
          >
            {continuousMode || listening ? (
              <>
                <MicOff size={17} />
                <span>
                  {listening
                    ? tr(uiLang, 'Đang nghe', 'Listening')
                    : tr(uiLang, 'Dừng micro', 'Stop mic')}
                </span>
                {listening && (
                  <span className="mic-wave-bars" aria-hidden="true">
                    {[0, 1, 2, 3].map((bar) => (
                      <span
                        key={bar}
                        className="mic-wave-bar"
                        style={{ height: `${6 + ((waveTick + bar * 3) % 5) * 3}px` }}
                      />
                    ))}
                  </span>
                )}
              </>
            ) : (
              <>
                <Mic size={17} /> {tr(uiLang, 'Nói vào micro', 'Speak into mic')}
              </>
            )}
          </button>

          {listening && spokenPreview && (
            <button
              type="button"
              className="jade sm"
              onClick={() => evaluateSpokenBuffer(currentEntry)}
            >
              <Check size={14} /> {tr(uiLang, 'Chấm ngay', 'Check now')}
            </button>
          )}

          {!revealed && (
            <button
              type="button"
              className="ghost sm"
              onClick={() => {
                playPop();
                setRevealed(true);
              }}
            >
              {tr(uiLang, 'Xem nghĩa', 'Show meaning')}
            </button>
          )}

          {(cardState === 'ok' || cardState === 'fail') && (
            <button
              type="button"
              className="primary sm"
              onClick={() => pendingAdvanceFnRef.current?.()}
            >
              {tr(uiLang, 'Tiếp theo', 'Next')} <ArrowRight size={14} />
            </button>
          )}
        </div>

        {/* Fallback self-check ONLY when Speech Recognition fails */}
        {speechFailed && cardState !== 'ok' && cardState !== 'fail' && (
          <div
            className="row"
            style={{
              justifyContent: 'center',
              gap: 8,
              paddingTop: 12,
              borderTop: '1px solid var(--divider)',
            }}
          >
            <button type="button" className="sm" onClick={() => missCard(currentEntry)}>
              {tr(uiLang, 'Cần luyện thêm', 'Needs practice')}
            </button>
            <button
              type="button"
              className="jade sm"
              onClick={() => passCard(currentEntry, 'good', undefined, 700)}
            >
              {tr(uiLang, 'Đọc trôi chảy', 'Spoke fluently')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
