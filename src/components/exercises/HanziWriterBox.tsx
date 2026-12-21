import React, { useEffect, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import { Eye, Lightbulb, Lock, Play, RotateCcw, Volume2 } from 'lucide-react';
import { speakChinese } from '../../utils/audioEngine';
import { playCorrect, playPop, playWrong } from '../../utils/soundEngine';
import { useLearner } from '../../context/LearnerContext';
import { tr } from '../../utils/i18n';

export interface HanziWriterBoxProps {
  character: string;
  mode: 'preview' | 'trace' | 'blind';
  size?: number;
  mnemonic?: string;
  meaning?: string;
  pinyin?: string;
  hanViet?: string;
  showPinyin?: boolean;
  onComplete?: (result: { correct: boolean; usedHint: boolean }) => void;
}

export function HanziWriterBox({
  character,
  mode,
  size = 196,
  mnemonic,
  meaning,
  pinyin,
  hanViet,
  showPinyin = false,
  onComplete,
}: HanziWriterBoxProps) {
  const { uiLang } = useLearner();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const writerRef = useRef<HanziWriter | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [status, setStatus] = useState<string>('');
  const [done, setDone] = useState(false);
  const [hintStep, setHintStep] = useState<0 | 1 | 2 | 3>(0); // 0=none, 1=mnemonic, 2=outline, 3=revealed
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const singleChar = [...character][0] || '';
  const noticeTimerRef = useRef<number | null>(null);

  const flashLockNotice = (msg: string) => {
    playWrong();
    setLockNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setLockNotice(null), 2400);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !singleChar) return;
    el.innerHTML = '';
    setDone(false);
    setHintStep(0);
    setLockNotice(null);
    setLoadFailed(false);
    setStatus(
      mode === 'preview'
        ? ''
        : mode === 'trace'
        ? tr(uiLang, 'Đang minh họa bút thuận...', 'Playing stroke order...')
        : tr(uiLang, 'Vẽ từng nét từ trí nhớ', 'Draw each stroke from memory')
    );

    let cancelled = false;
    try {
      const writer = HanziWriter.create(el, singleChar, {
        width: size,
        height: size,
        padding: Math.max(8, Math.round(size * 0.06)),
        showOutline: mode !== 'blind',
        showCharacter: mode === 'preview',
        strokeColor: '#1D2939',
        outlineColor: '#D6E6F5',
        highlightColor: '#4D86BC',
        drawingColor: '#2F5F8F',
        drawingWidth: size < 150 ? 14 : 18,
        strokeAnimationSpeed: 1.25,
        delayBetweenStrokes: 140,
        showHintAfterMisses: mode === 'blind' ? 3 : 2,
        onLoadCharDataError: () => {
          if (!cancelled) setLoadFailed(true);
        },
      });
      writerRef.current = writer;

      const startQuiz = () => {
        if (cancelled) return;
        setStatus(
          mode === 'trace'
            ? tr(uiLang, 'Tô theo từng nét trên khung chữ', 'Trace each stroke on the grid')
            : tr(uiLang, 'Vẽ từng nét từ trí nhớ', 'Draw each stroke from memory')
        );
        writer.quiz({
          onMistake: () => playWrong(),
          onCorrectStroke: () => playPop(),
          onComplete: () => {
            if (cancelled) return;
            setDone(true);
            setStatus(tr(uiLang, 'Chính xác!', 'Correct!'));
            playCorrect();
            speakChinese(singleChar);
            onCompleteRef.current?.({ correct: true, usedHint: false });
          },
        });
      };

      if (mode === 'trace') {
        writer.animateCharacter({ onComplete: () => startQuiz() });
      } else if (mode === 'blind') {
        startQuiz();
      }
    } catch {
      setLoadFailed(true);
    }

    return () => {
      cancelled = true;
      writerRef.current = null;
      if (el) el.innerHTML = '';
    };
  }, [singleChar, mode, size]);

  const handleAnimate = () => {
    const w = writerRef.current;
    if (!w) return;
    if (mode === 'preview') {
      w.animateCharacter();
    } else if (mode === 'trace') {
      w.animateCharacter({
        onComplete: () => {
          w.quiz({
            onMistake: () => playWrong(),
            onCorrectStroke: () => playPop(),
            onComplete: () => {
              setDone(true);
              setStatus('Chính xác!');
              playCorrect();
              onCompleteRef.current?.({ correct: true, usedHint: hintStep > 0 });
            },
          });
        },
      });
    }
  };

  // Progressive Gate: 1. Mẹo nhớ -> 2. Nét mờ -> 3. Xem đáp án
  const handleMnemonic = () => {
    playPop();
    setLockNotice(null);
    setHintStep((prev) => (prev < 1 ? 1 : prev));
  };

  const handlePeek = () => {
    if (hintStep < 1) {
      flashLockNotice(
        tr(
          uiLang,
          'Hãy bấm Mẹo nhớ trước rồi mới mở Nét mờ nhé!',
          'Open Hint first before revealing Ghost Strokes!'
        )
      );
      return;
    }
    playPop();
    setLockNotice(null);
    setHintStep((prev) => (prev < 2 ? 2 : prev));
    writerRef.current?.showOutline();
  };

  const handleReveal = () => {
    if (hintStep < 2) {
      flashLockNotice(
        hintStep < 1
          ? tr(
              uiLang,
              'Hãy xem Mẹo nhớ và Nét mờ trước khi mở đáp án nhé!',
              'Check Hint and Ghost Strokes first before showing the answer!'
            )
          : tr(
              uiLang,
              'Hãy bấm Nét mờ trước rồi mới mở đáp án nhé!',
              'Reveal Ghost Strokes first before showing the answer!'
            )
      );
      return;
    }
    setLockNotice(null);
    setHintStep(3);
    setDone(true);
    writerRef.current?.showCharacter();
    writerRef.current?.showOutline();
    playWrong();
    setStatus(`${tr(uiLang, 'Đáp án', 'Answer')}: ${singleChar}`);
    onCompleteRef.current?.({ correct: false, usedHint: true });
  };

  const handleReset = () => {
    const w = writerRef.current;
    if (!w) return;
    setDone(false);
    setLockNotice(null);
    if (mode === 'blind') {
      w.hideCharacter();
      w.hideOutline();
      setHintStep(0);
    }
    w.quiz({
      onMistake: () => playWrong(),
      onCorrectStroke: () => playPop(),
      onComplete: () => {
        setDone(true);
        setStatus('Chính xác!');
        playCorrect();
        onCompleteRef.current?.({ correct: true, usedHint: hintStep > 0 });
      },
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, width: '100%' }}>
      {(meaning || (showPinyin && pinyin) || (uiLang === 'vi' && hanViet)) && (
        <div style={{ textAlign: 'center' }}>
          {meaning && <div style={{ fontWeight: 800, fontSize: 16.5 }}>{meaning}</div>}
          {showPinyin && pinyin && (
            <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ice-dark)' }}>{pinyin}</div>
          )}
          {uiLang === 'vi' && hanViet && (
            <div className="muted" style={{ fontSize: 12.5, fontWeight: 700 }}>
              Hán Việt: {hanViet}
            </div>
          )}
        </div>
      )}

      <div
        className={`writer-canvas ${mode === 'blind' ? 'blind' : ''} ${done ? 'done' : ''}`}
        style={{ width: size, height: size }}
      >
        {loadFailed ? (
          <div style={{ textAlign: 'center', padding: 12 }}>
            <div className="zh" style={{ fontSize: size * 0.48, fontWeight: 700, lineHeight: 1.1 }}>
              {singleChar}
            </div>
          </div>
        ) : (
          <div ref={containerRef} />
        )}
      </div>

      <div className="row-wrap" style={{ justifyContent: 'center', gap: 6 }}>
        <button
          type="button"
          className="icon-only"
          onClick={() => speakChinese(singleChar)}
          aria-label={tr(uiLang, 'Nghe', 'Listen')}
          title={tr(uiLang, 'Nghe', 'Listen')}
        >
          <Volume2 size={15} />
        </button>

        {mode !== 'blind' && !loadFailed && (
          <button type="button" className="sm" onClick={handleAnimate}>
            <Play size={14} /> {tr(uiLang, 'Xem nét', 'Animate')}
          </button>
        )}

        {mode === 'blind' && !done && !loadFailed && (
          <>
            <button
              type="button"
              className={`sm ${hintStep >= 1 ? 'active' : ''}`}
              onClick={handleMnemonic}
            >
              <Lightbulb size={14} /> {tr(uiLang, 'Mẹo nhớ', 'Hint')}
            </button>
            <button
              type="button"
              className={`sm ${hintStep >= 2 ? 'active' : ''}`}
              style={hintStep < 1 ? { opacity: 0.55 } : undefined}
              onClick={handlePeek}
            >
              {hintStep < 1 ? <Lock size={13} /> : <Eye size={14} />} {tr(uiLang, 'Nét mờ', 'Ghost Strokes')}
            </button>
            <button
              type="button"
              className="sm"
              style={hintStep < 2 ? { opacity: 0.55 } : undefined}
              onClick={handleReveal}
            >
              {hintStep < 2 && <Lock size={13} />} {tr(uiLang, 'Xem đáp án', 'Show Answer')}
            </button>
          </>
        )}

        {mode !== 'preview' && !loadFailed && (
          <button
            type="button"
            className="icon-only"
            onClick={handleReset}
            aria-label={tr(uiLang, 'Viết lại', 'Reset')}
            title={tr(uiLang, 'Viết lại', 'Reset')}
          >
            <RotateCcw size={14} />
          </button>
        )}
      </div>

      {lockNotice && (
        <div
          className="feedback-banner err"
          style={{ width: '100%', maxWidth: 380, textAlign: 'center', padding: '8px 12px', fontSize: 13 }}
        >
          {lockNotice}
        </div>
      )}

      {hintStep >= 1 && (
        <div className="mnemonic-yellow" style={{ width: '100%', maxWidth: 400 }}>
          💡{' '}
          {mnemonic ||
            (uiLang === 'en'
              ? `Hint: ${meaning || ''}${pinyin ? ` (${pinyin})` : ''}`
              : `Gợi ý: Hán Việt "${hanViet || '...'}"${pinyin ? ` (${pinyin})` : ''}`)}
        </div>
      )}

      {status && (
        <div
          style={{
            fontSize: 12.5,
            fontWeight: 700,
            color: done ? 'var(--word-ink)' : 'var(--muted)',
            textAlign: 'center',
          }}
        >
          {status}
        </div>
      )}
    </div>
  );
}

/** Side-by-Side Multi-Character Blind Writer (Chữ 1 & Chữ 2 right next to each other + progressive Mẹo -> Nét mờ -> Đáp án) */
export function WordBlindWriter({
  word,
  meaning,
  pinyin,
  hanViet,
  mnemonics,
  showPinyin,
  onComplete,
}: {
  word: string;
  meaning: string;
  pinyin?: string;
  hanViet?: string;
  mnemonics?: string[];
  showPinyin: boolean;
  onComplete?: (correct: boolean) => void;
}) {
  const { uiLang } = useLearner();
  const chars = [...word].filter((c) => /[\u4e00-\u9fff]/.test(c));
  const [mode, setMode] = useState<'draw' | 'type'>('draw');
  const [activeSlot, setActiveSlot] = useState(0);
  const [doneSlots, setDoneSlots] = useState<number[]>([]);
  const [hintStep, setHintStep] = useState<0 | 1 | 2 | 3>(0);
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState<null | boolean>(null);

  const slotRefs = useRef<Array<HTMLDivElement | null>>([]);
  const writersRef = useRef<Array<HanziWriter | null>>([]);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const noticeTimerRef = useRef<number | null>(null);

  const flashLockNotice = (msg: string) => {
    playWrong();
    setLockNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setLockNotice(null), 2400);
  };

  useEffect(() => {
    setActiveSlot(0);
    setDoneSlots([]);
    setHintStep(0);
    setLockNotice(null);
    setTyped('');
    setChecked(null);
  }, [word]);

  useEffect(() => {
    if (mode !== 'draw' || chars.length === 0) return;
    writersRef.current = [];
    const boxSize = chars.length > 2 ? 124 : 156;

    const startQuizAt = (idx: number) => {
      if (idx >= chars.length) {
        playCorrect();
        speakChinese(word);
        onCompleteRef.current?.(true);
        return;
      }
      setActiveSlot(idx);
      const w = writersRef.current[idx];
      if (!w) return;
      w.quiz({
        onMistake: () => playWrong(),
        onCorrectStroke: () => playPop(),
        onComplete: () => {
          playPop();
          setDoneSlots((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
          startQuizAt(idx + 1);
        },
      });
    };

    chars.forEach((ch, ci) => {
      const el = slotRefs.current[ci];
      if (!el) return;
      el.innerHTML = '';
      try {
        const w = HanziWriter.create(el, ch, {
          width: boxSize,
          height: boxSize,
          padding: 9,
          showOutline: false,
          showCharacter: false,
          strokeColor: '#1D2939',
          outlineColor: '#D6E6F5',
          highlightColor: '#4D86BC',
          drawingColor: '#2F5F8F',
          drawingWidth: 15,
          showHintAfterMisses: 3,
        });
        writersRef.current[ci] = w;
      } catch {
        writersRef.current[ci] = null;
      }
    });

    startQuizAt(0);

    return () => {
      slotRefs.current.forEach((el) => {
        if (el) el.innerHTML = '';
      });
      writersRef.current = [];
    };
  }, [word, mode]);

  const handleMnemonic = () => {
    playPop();
    setLockNotice(null);
    setHintStep((p) => (p < 1 ? 1 : p));
  };

  const handlePeek = () => {
    if (hintStep < 1) {
      flashLockNotice(
        tr(
          uiLang,
          'Hãy bấm Mẹo nhớ trước rồi mới mở Nét mờ nhé!',
          'Open Hint first before revealing Ghost Strokes!'
        )
      );
      return;
    }
    playPop();
    setLockNotice(null);
    setHintStep((p) => (p < 2 ? 2 : p));
    writersRef.current[activeSlot]?.showOutline();
  };

  const handleReveal = () => {
    if (hintStep < 2) {
      flashLockNotice(
        hintStep < 1
          ? tr(
              uiLang,
              'Hãy xem Mẹo nhớ và Nét mờ trước khi mở đáp án nhé!',
              'Check Hint and Ghost Strokes first before showing the answer!'
            )
          : tr(
              uiLang,
              'Hãy bấm Nét mờ trước rồi mới mở đáp án nhé!',
              'Reveal Ghost Strokes first before showing the answer!'
            )
      );
      return;
    }
    setLockNotice(null);
    setHintStep(3);
    writersRef.current.forEach((w) => {
      w?.showCharacter();
      w?.showOutline();
    });
    playWrong();
    onCompleteRef.current?.(false);
  };

  const handleTypeCheck = () => {
    const ok = typed.trim() === word;
    setChecked(ok);
    if (ok) {
      playCorrect();
      speakChinese(word);
    } else {
      playWrong();
    }
    onComplete?.(ok);
  };

  const boxSize = chars.length > 2 ? 124 : 156;
  const allDrawn = doneSlots.length >= chars.length && chars.length > 0;

  return (
    <div className="stack-md" style={{ width: '100%' }}>
      <div className="row-between">
        <div>
          <div style={{ fontWeight: 800, fontSize: 17 }}>{meaning}</div>
          {showPinyin && pinyin && (
            <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ice-dark)' }}>{pinyin}</div>
          )}
          {uiLang === 'vi' && hanViet && (
            <div className="muted" style={{ fontSize: 12.5, fontWeight: 700 }}>
              Hán Việt: {hanViet}
            </div>
          )}
        </div>

        <div className="row" style={{ gap: 6 }}>
          <button
            type="button"
            className="icon-only"
            onClick={() => speakChinese(word)}
            aria-label={tr(uiLang, 'Nghe từ', 'Listen')}
            title={tr(uiLang, 'Nghe từ', 'Listen')}
          >
            <Volume2 size={15} />
          </button>
          <div className="segmented">
            <button type="button" className={mode === 'draw' ? 'active' : ''} onClick={() => setMode('draw')}>
              {tr(uiLang, 'Viết tay', 'Draw')}
            </button>
            <button type="button" className={mode === 'type' ? 'active' : ''} onClick={() => setMode('type')}>
              {tr(uiLang, 'Gõ phím', 'Type')}
            </button>
          </div>
        </div>
      </div>

      {mode === 'draw' ? (
        <div className="stack-sm" style={{ alignItems: 'center' }}>
          {/* Side-by-side multi-character slots */}
          <div className="word-writers-row">
            {chars.map((_, ci) => {
              const isDone = doneSlots.includes(ci);
              const isActive = !allDrawn && ci === activeSlot;
              return (
                <div
                  key={`${word}-${ci}`}
                  className={`writer-canvas blind ${isDone ? 'done' : isActive ? 'slot-active' : ''}`}
                  style={{ width: boxSize, height: boxSize }}
                >
                  <div
                    ref={(el) => {
                      slotRefs.current[ci] = el;
                    }}
                  />
                </div>
              );
            })}
          </div>

          {!allDrawn && hintStep < 3 && (
            <div className="row-wrap" style={{ justifyContent: 'center', gap: 6 }}>
              <button
                type="button"
                className={`sm ${hintStep >= 1 ? 'active' : ''}`}
                onClick={handleMnemonic}
              >
                <Lightbulb size={14} /> {tr(uiLang, 'Mẹo nhớ', 'Hint')}
              </button>
              <button
                type="button"
                className={`sm ${hintStep >= 2 ? 'active' : ''}`}
                style={hintStep < 1 ? { opacity: 0.55 } : undefined}
                onClick={handlePeek}
              >
                {hintStep < 1 ? <Lock size={13} /> : <Eye size={14} />} {tr(uiLang, 'Nét mờ', 'Ghost Strokes')}
              </button>
              <button
                type="button"
                className="sm"
                style={hintStep < 2 ? { opacity: 0.55 } : undefined}
                onClick={handleReveal}
              >
                {hintStep < 2 && <Lock size={13} />} {tr(uiLang, 'Xem đáp án', 'Show Answer')}
              </button>
            </div>
          )}

          {lockNotice && (
            <div
              className="feedback-banner err"
              style={{ width: '100%', textAlign: 'center', padding: '8px 12px', fontSize: 13 }}
            >
              {lockNotice}
            </div>
          )}

          {hintStep >= 1 && (
            <div className="mnemonic-yellow" style={{ width: '100%' }}>
              💡{' '}
              {mnemonics && mnemonics.length > 0
                ? mnemonics.join(' — ')
                : uiLang === 'en'
                ? `${chars.length} character${chars.length === 1 ? '' : 's'}${pinyin ? ` (${pinyin})` : ''}`
                : `Từ gồm ${chars.length} chữ${hanViet ? `, Hán Việt: ${hanViet}` : ''}${pinyin ? ` (${pinyin})` : ''}`}
            </div>
          )}

          {allDrawn && (
            <div className="feedback-banner ok" style={{ width: '100%', textAlign: 'center' }}>
              {tr(uiLang, 'Chính xác!', 'Correct!')} <strong className="zh" style={{ fontSize: 19 }}>{word}</strong>
            </div>
          )}
        </div>
      ) : (
        <div className="stack-sm">
          <div className="row" style={{ gap: 8 }}>
            <input
              type="text"
              className="zh"
              style={{ flex: 1, fontSize: 20, textAlign: 'center' }}
              placeholder={tr(uiLang, 'Gõ chữ Hán...', 'Type Chinese characters...')}
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                setChecked(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && typed.trim()) handleTypeCheck();
              }}
            />
            <button type="button" className="primary" disabled={!typed.trim()} onClick={handleTypeCheck}>
              {tr(uiLang, 'Kiểm tra', 'Check')}
            </button>
          </div>
          {checked !== null && (
            <div className={`feedback-banner ${checked ? 'ok' : 'err'}`}>
              {checked ? (
                <span>
                  {tr(uiLang, 'Chính xác!', 'Correct!')} <strong className="zh" style={{ fontSize: 18 }}>{word}</strong>
                </span>
              ) : (
                <span>
                  {tr(uiLang, 'Đáp án', 'Answer')}: <strong className="zh" style={{ fontSize: 18 }}>{word}</strong>
                  {pinyin ? ` (${pinyin})` : ''}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
