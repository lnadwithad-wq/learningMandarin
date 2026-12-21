import React, { useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw, Volume2 } from 'lucide-react';
import type { CharacterEntry, ComponentEntry, ConfusablePair, MasterData, VocabEntry } from '../../types/hsk';
import { getCharMeaning, getComponentMeaning, getVocabMeaning, lookupChar, lookupComponent } from '../../data/hskLoader';
import { speakChinese } from '../../utils/audioEngine';
import { playCorrect, playPop, playWrong } from '../../utils/soundEngine';
import { useLearner } from '../../context/LearnerContext';
import { buildCharBreakdownEn, tr } from '../../utils/i18n';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const TONE_MAP: Record<string, [string, string, string, string]> = {
  a: ['ā', 'á', 'ǎ', 'à'],
  e: ['ē', 'é', 'ě', 'è'],
  i: ['ī', 'í', 'ǐ', 'ì'],
  o: ['ō', 'ó', 'ǒ', 'ò'],
  u: ['ū', 'ú', 'ǔ', 'ù'],
  ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
};

function renderToneSvg(tone: 1 | 2 | 3 | 4) {
  return (
    <svg viewBox="0 0 120 56" aria-hidden="true">
      <line x1="12" y1="12" x2="108" y2="12" stroke="#DAE8F5" strokeDasharray="4" />
      <line x1="12" y1="44" x2="108" y2="44" stroke="#DAE8F5" strokeDasharray="4" />
      {tone === 1 && (
        <line x1="18" y1="16" x2="102" y2="16" stroke="#4E8CC2" strokeWidth="5" strokeLinecap="round" />
      )}
      {tone === 2 && (
        <line x1="18" y1="42" x2="102" y2="14" stroke="#4E9F92" strokeWidth="5" strokeLinecap="round" />
      )}
      {tone === 3 && (
        <polyline
          points="18,24 60,44 102,18"
          fill="none"
          stroke="#8A7CD4"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {tone === 4 && (
        <line x1="18" y1="14" x2="102" y2="42" stroke="#D478A6" strokeWidth="5" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function buildToneOptions(pinyin: string): Array<{ tone: 1 | 2 | 3 | 4; label: string; correct: boolean }> | null {
  const first = (pinyin || '').split(/\s*[/,]\s*/)[0].trim().split(/\s+/)[0];
  let detectedTone: number | null = null;
  let baseVowel: string | null = null;
  let idxInStr = -1;

  for (let i = 0; i < first.length; i++) {
    const ch = first[i];
    for (const [v, arr] of Object.entries(TONE_MAP)) {
      const tIdx = arr.indexOf(ch);
      if (tIdx !== -1) {
        detectedTone = tIdx + 1;
        baseVowel = v;
        idxInStr = i;
        break;
      }
    }
    if (detectedTone) break;
  }
  if (!detectedTone || !baseVowel) return null;

  return ([1, 2, 3, 4] as const).map((t) => ({
    tone: t,
    label: first.slice(0, idxInStr) + TONE_MAP[baseVowel!][t - 1] + first.slice(idxInStr + 1),
    correct: t === detectedTone,
  }));
}

/** C11 — Tone Discrimination with SVG Tone Contours */
export function ToneDrillC11({
  chars,
  onAnswer,
}: {
  chars: CharacterEntry[];
  onAnswer?: (char: CharacterEntry, correct: boolean) => void;
}) {
  const { uiLang } = useLearner();
  const validChars = useMemo(
    () => chars.filter((c) => buildToneOptions(c.pinyin) !== null),
    [chars]
  );
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);

  if (validChars.length === 0) return null;
  const current = validChars[idx];
  const opts = buildToneOptions(current.pinyin)!;
  const finished = idx >= validChars.length;

  if (finished) {
    return (
      <div className="card stack-sm" style={{ textAlign: 'center' }}>
        <h3>
          {tr(uiLang, `Hoàn thành: ${score}/${validChars.length} câu đúng!`, `Done: ${score}/${validChars.length} correct!`)}
        </h3>
        <div>
          <button
            type="button"
            className="sm"
            onClick={() => {
              setIdx(0);
              setPicked(null);
              setScore(0);
            }}
          >
            <RotateCcw size={14} /> {tr(uiLang, 'Luyện lại', 'Practice again')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="card stack-md">
      <div className="row-between">
        <h3>
          {tr(uiLang, 'Thanh điệu', 'Tones')} ({idx + 1}/{validChars.length})
        </h3>
        <button type="button" className="primary icon-only" onClick={() => speakChinese(current.char)} aria-label={tr(uiLang, 'Nghe', 'Listen')}>
          <Volume2 size={15} />
        </button>
      </div>

      <div style={{ textAlign: 'center', padding: '6px 0' }}>
        <div className="zh" style={{ fontSize: 54, fontWeight: 800, lineHeight: 1.15 }}>
          {current.char}
        </div>
        <div className="muted" style={{ fontSize: 13.5, marginTop: 4 }}>
          {getCharMeaning(current, uiLang)}
        </div>
      </div>

      <div className="options-grid">
        {opts.map((opt, i) => {
          const isPicked = picked === i;
          const cls =
            picked === null
              ? ''
              : opt.correct
              ? 'correct'
              : isPicked
              ? 'incorrect'
              : '';
          return (
            <button
              key={opt.tone}
              type="button"
              className={`tone-card ${cls}`}
              disabled={picked !== null}
              onClick={() => {
                setPicked(i);
                if (opt.correct) {
                  setScore((s) => s + 1);
                  playCorrect();
                } else {
                  playWrong();
                }
                speakChinese(current.char);
                onAnswer?.(current, opt.correct);
              }}
            >
              {renderToneSvg(opt.tone)}
              <div style={{ fontSize: 18, fontWeight: 900 }}>{opt.label}</div>
              <span className="muted" style={{ fontSize: 11.5 }}>
                {tr(uiLang, 'Thanh', 'Tone')} {opt.tone}
              </span>
            </button>
          );
        })}
      </div>

      {picked !== null && (
        <div className="row-between">
          <span style={{ fontWeight: 700, fontSize: 13.5 }}>
            {opts[picked].correct
              ? tr(uiLang, '✓ Chính xác!', '✓ Correct!')
              : `${tr(uiLang, 'Đáp án đúng', 'Correct answer')}: ${current.pinyin}`}
          </span>
          <button
            type="button"
            className="primary sm"
            onClick={() => {
              setPicked(null);
              setIdx((v) => v + 1);
            }}
          >
            {idx + 1 < validChars.length
              ? tr(uiLang, 'Câu tiếp theo →', 'Next →')
              : tr(uiLang, 'Xem kết quả', 'View result')}
          </button>
        </div>
      )}
    </div>
  );
}

/** R01 (Radical -> Meaning) & R02 (Character -> Key Radical) */
export function RadicalQuizDeck({
  mode,
  master,
  componentIds,
  links,
  onResult,
}: {
  mode: 'R01' | 'R02';
  master: MasterData;
  componentIds: string[];
  links?: Array<{ component_id: string; char_ids: string[] }>;
  onResult?: (componentId: string, correct: boolean) => void;
}) {
  const { uiLang } = useLearner();
  const allComponents = useMemo(() => Object.values(master.components), [master]);
  const questions = useMemo(() => {
    if (mode === 'R01') {
      return componentIds
        .map((id) => lookupComponent(master, id))
        .filter((c): c is ComponentEntry => Boolean(c))
        .map((comp) => {
          const compM = getComponentMeaning(comp, uiLang);
          const distractors = shuffle(
            allComponents.filter(
              (d) =>
                d.component_id !== comp.component_id &&
                getComponentMeaning(d, uiLang).toLowerCase() !== compM.toLowerCase()
            )
          ).slice(0, 3);
          return {
            id: comp.component_id,
            promptGlyph: comp.glyph,
            promptSub: comp.variants
              ? `${tr(uiLang, 'Biến thể:', 'Variants:')} ${comp.variants}`
              : undefined,
            options: shuffle([
              {
                id: comp.component_id,
                label: compM,
                sub: uiLang === 'vi' && comp.han_viet ? `Hán Việt: ${comp.han_viet}` : undefined,
                correct: true,
              },
              ...distractors.map((d) => ({
                id: d.component_id,
                label: getComponentMeaning(d, uiLang),
                sub: uiLang === 'vi' && d.han_viet ? `Hán Việt: ${d.han_viet}` : undefined,
                correct: false,
              })),
            ]),
            explain:
              uiLang === 'en'
                ? `${comp.glyph} — ${compM}`
                : `${comp.glyph} (${comp.han_viet}) — ${compM}`,
          };
        });
    }

    // R02: Show Hanzi character -> pick its key radical
    const list: Array<{
      id: string;
      promptGlyph: string;
      promptSub?: string;
      options: Array<{ id: string; label: string; sub?: string; correct: boolean }>;
      explain: string;
    }> = [];
    const seenChar = new Set<string>();
    for (const link of links || []) {
      const comp = lookupComponent(master, link.component_id);
      if (!comp) continue;
      for (const cid of link.char_ids) {
        if (seenChar.has(cid)) continue;
        const ch = lookupChar(master, cid);
        if (!ch) continue;
        seenChar.add(cid);
        const compM = getComponentMeaning(comp, uiLang);
        const distractors = shuffle(
          allComponents.filter(
            (d) =>
              d.component_id !== comp.component_id &&
              d.glyph !== comp.glyph &&
              !ch.components?.some((cc) => cc.component_id === d.component_id)
          )
        ).slice(0, 3);
        list.push({
          id: comp.component_id,
          promptGlyph: ch.char,
          promptSub:
            uiLang === 'en'
              ? getCharMeaning(ch, 'en')
              : `${getCharMeaning(ch, 'vi')} (${ch.han_viet})`,
          options: shuffle([
            {
              id: comp.component_id,
              label: comp.glyph,
              sub:
                uiLang === 'en'
                  ? compM
                  : `Hán Việt: ${comp.han_viet} — ${compM}`,
              correct: true,
            },
            ...distractors.map((d) => ({
              id: d.component_id,
              label: d.glyph,
              sub:
                uiLang === 'en'
                  ? getComponentMeaning(d, 'en')
                  : `Hán Việt: ${d.han_viet} — ${getComponentMeaning(d, 'vi')}`,
              correct: false,
            })),
          ]),
          explain:
            uiLang === 'en'
              ? `${ch.char} contains radical ${comp.glyph} (${compM}).`
              : `Chữ ${ch.char} chứa bộ thủ ${comp.glyph} (${comp.han_viet} — ${compM}).`,
        });
      }
    }
    return list;
  }, [mode, master, componentIds, links, allComponents, uiLang]);

  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);

  if (questions.length === 0) return null;

  if (idx >= questions.length) {
    return (
      <div className="card surface-comp stack-sm" style={{ textAlign: 'center' }}>
        <div className="eyebrow">{tr(uiLang, 'Hoàn thành', 'Completed')}</div>
        <h3>
          {tr(uiLang, `Bạn đúng ${score}/${questions.length} câu!`, `You got ${score}/${questions.length} right!`)}
        </h3>
        <div>
          <button
            type="button"
            className="sm"
            onClick={() => {
              setIdx(0);
              setPicked(null);
              setScore(0);
            }}
          >
            <RotateCcw size={14} /> {tr(uiLang, 'Luyện lại', 'Practice again')}
          </button>
        </div>
      </div>
    );
  }

  const q = questions[idx];

  return (
    <div className="card surface-comp stack-md">
      <div className="row-between">
        <div>
          <div className="eyebrow">
            {mode === 'R01'
              ? tr(uiLang, 'Bộ thủ → Nghĩa tiếng Việt', 'Radical → Meaning')
              : tr(uiLang, 'Tìm bộ thủ trong chữ Hán', 'Find the radical in the character')}
          </div>
          <h3 style={{ marginTop: 2 }}>
            {tr(uiLang, 'Câu', 'Question')} {idx + 1} / {questions.length}
          </h3>
        </div>
        <span className="pill pill-comp">
          {tr(uiLang, 'Điểm:', 'Score:')} {score}
        </span>
      </div>

      <div style={{ textAlign: 'center', padding: '8px 0' }}>
        <div className="zh" style={{ fontSize: 64, fontWeight: 800, lineHeight: 1.1 }}>
          {q.promptGlyph}
        </div>
        {q.promptSub && (
          <div className="muted" style={{ fontSize: 13.5, marginTop: 6, fontWeight: 700 }}>
            {q.promptSub}
          </div>
        )}
      </div>

      <div className={mode === 'R02' ? 'options-grid' : 'options-col'}>
        {q.options.map((opt, i) => {
          const cls =
            picked === null
              ? ''
              : opt.correct
              ? 'correct'
              : picked === i
              ? 'incorrect'
              : '';
          return (
            <button
              key={`${q.id}-${i}`}
              type="button"
              className={`option-card ${cls}`}
              disabled={picked !== null}
              onClick={() => {
                setPicked(i);
                if (opt.correct) {
                  setScore((s) => s + 1);
                  playCorrect();
                } else {
                  playWrong();
                }
                onResult?.(q.id, opt.correct);
              }}
            >
              <span className={mode === 'R02' ? 'zh' : undefined} style={{ fontSize: mode === 'R02' ? 30 : 15, fontWeight: 800 }}>
                {opt.label}
              </span>
              {opt.sub && (
                <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>
                  {opt.sub}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {picked !== null && (
        <div className={`feedback-banner ${q.options[picked].correct ? 'ok' : 'err'}`}>
          <div className="row-between">
            <span>{q.explain}</span>
            <button
              type="button"
              className="primary sm"
              onClick={() => {
                setPicked(null);
                setIdx((v) => v + 1);
              }}
            >
              {tr(uiLang, 'Tiếp tục →', 'Continue →')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** C06 — Character Recognition (Hanzi -> Pinyin & Meaning) */
export function CharacterRecognitionC06({
  master,
  chars,
  showPinyin,
  onResult,
}: {
  master: MasterData;
  chars: CharacterEntry[];
  showPinyin: boolean;
  onResult?: (char: CharacterEntry, correct: boolean) => void;
}) {
  const { uiLang } = useLearner();
  const allChars = useMemo(() => Object.values(master.characters), [master]);
  const questions = useMemo(() => {
    return chars.map((ch) => {
      const distractors = shuffle(
        allChars.filter(
          (d) =>
            d.char_id !== ch.char_id &&
            getCharMeaning(d, uiLang).toLowerCase() !== getCharMeaning(ch, uiLang).toLowerCase()
        )
      ).slice(0, 3);
      return {
        char: ch,
        options: shuffle([
          { id: ch.char_id, entry: ch, correct: true },
          ...distractors.map((d) => ({ id: d.char_id, entry: d, correct: false })),
        ]),
      };
    });
  }, [chars, allChars, uiLang]);

  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);

  if (questions.length === 0) return null;
  if (idx >= questions.length) {
    return (
      <div className="card surface-char stack-sm" style={{ textAlign: 'center' }}>
        <div className="eyebrow">{tr(uiLang, 'Nhận diện chữ Hán', 'Character Recognition')}</div>
        <h3>
          {tr(
            uiLang,
            `Hoàn thành: ${score}/${questions.length} chữ chính xác!`,
            `Done: ${score}/${questions.length} characters correct!`
          )}
        </h3>
        <div>
          <button
            type="button"
            className="sm"
            onClick={() => {
              setIdx(0);
              setPicked(null);
              setScore(0);
            }}
          >
            <RotateCcw size={14} /> {tr(uiLang, 'Luyện lại', 'Practice again')}
          </button>
        </div>
      </div>
    );
  }

  const q = questions[idx];

  return (
    <div className="card surface-char stack-md">
      <div className="row-between">
        <div>
          <div className="eyebrow">{tr(uiLang, 'Nhận diện chữ Hán', 'Character Recognition')}</div>
          <h3 style={{ marginTop: 2 }}>
            {tr(uiLang, 'Chữ', 'Character')} {idx + 1} / {questions.length}
          </h3>
        </div>
        <button type="button" className="sm" onClick={() => speakChinese(q.char.char)}>
          <Volume2 size={14} /> {tr(uiLang, 'Nghe phát âm', 'Listen')}
        </button>
      </div>

      <div style={{ textAlign: 'center', padding: '6px 0' }}>
        <div className="zh" style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.1 }}>
          {q.char.char}
        </div>
        {showPinyin && (
          <div className="muted" style={{ fontSize: 15, fontWeight: 700, marginTop: 4 }}>
            {q.char.pinyin}
          </div>
        )}
      </div>

      <div className="options-col">
        {q.options.map((opt, i) => {
          const cls =
            picked === null
              ? ''
              : opt.correct
              ? 'correct'
              : picked === i
              ? 'incorrect'
              : '';
          return (
            <button
              key={opt.id}
              type="button"
              className={`option-card ${cls}`}
              disabled={picked !== null}
              onClick={() => {
                setPicked(i);
                if (opt.correct) {
                  setScore((s) => s + 1);
                  playCorrect();
                } else {
                  playWrong();
                }
                speakChinese(q.char.char);
                onResult?.(q.char, opt.correct);
              }}
            >
              <div style={{ fontWeight: 800, fontSize: 15 }}>{getCharMeaning(opt.entry, uiLang)}</div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ice-dark)' }}>
                {opt.entry.pinyin}
              </div>
              {uiLang === 'vi' && opt.entry.han_viet && (
                <div className="muted" style={{ fontSize: 12 }}>
                  Hán Việt: {opt.entry.han_viet}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {picked !== null && (
        <div className={`feedback-banner ${q.options[picked].correct ? 'ok' : 'err'}`}>
          <div className="row-between">
            <div>
              <strong className="zh" style={{ fontSize: 18 }}>{q.char.char}</strong> ({q.char.pinyin}) — {getCharMeaning(q.char, uiLang)}
              {uiLang === 'vi'
                ? q.char.mnemonic_vi && (
                    <div className="mnemonic-yellow" style={{ marginTop: 6 }}>💡 {q.char.mnemonic_vi}</div>
                  )
                : buildCharBreakdownEn(q.char, master) && (
                    <div className="mnemonic-yellow" style={{ marginTop: 6 }}>💡 {buildCharBreakdownEn(q.char, master)}</div>
                  )}
            </div>
            <button
              type="button"
              className="primary sm"
              onClick={() => {
                setPicked(null);
                setIdx((v) => v + 1);
              }}
            >
              {tr(uiLang, 'Tiếp tục →', 'Continue →')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** W_LISTEN_MEANING — Audio-only word comprehension */
export function ListenMeaningDeck({
  master,
  vocabItems,
  onResult,
}: {
  master: MasterData;
  vocabItems: VocabEntry[];
  onResult?: (v: VocabEntry, correct: boolean) => void;
}) {
  const { uiLang } = useLearner();
  const allVocab = useMemo(() => Object.values(master.vocab), [master]);
  const questions = useMemo(() => {
    return vocabItems.map((v) => {
      const targetPy = v.pinyin.toLowerCase();
      const distractors = shuffle(
        allVocab.filter(
          (d) =>
            d.word_group_id !== v.word_group_id &&
            d.pinyin.toLowerCase() !== targetPy &&
            getVocabMeaning(d, uiLang).toLowerCase() !== getVocabMeaning(v, uiLang).toLowerCase()
        )
      ).slice(0, 3);
      return {
        vocab: v,
        options: shuffle([
          { id: v.word_group_id, entry: v, correct: true },
          ...distractors.map((d) => ({ id: d.word_group_id, entry: d, correct: false })),
        ]),
      };
    });
  }, [vocabItems, allVocab, uiLang]);

  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);

  if (questions.length === 0) return null;
  if (idx >= questions.length) {
    return (
      <div className="card surface-word stack-sm" style={{ textAlign: 'center' }}>
        <div className="eyebrow">{tr(uiLang, 'Nghe hiểu từ vựng', 'Listening Vocabulary')}</div>
        <h3>
          {tr(
            uiLang,
            `Hoàn thành: ${score}/${questions.length} từ nghe chính xác!`,
            `Done: ${score}/${questions.length} words correct!`
          )}
        </h3>
        <div>
          <button
            type="button"
            className="sm"
            onClick={() => {
              setIdx(0);
              setPicked(null);
              setScore(0);
            }}
          >
            <RotateCcw size={14} /> {tr(uiLang, 'Nghe lại từ đầu', 'Listen again')}
          </button>
        </div>
      </div>
    );
  }

  const q = questions[idx];

  return (
    <div className="card surface-word stack-md">
      <div className="row-between">
        <div>
          <div className="eyebrow">
            {tr(uiLang, 'Nghe âm thanh & chọn nghĩa tiếng Việt', 'Listen & Choose the Right Meaning')}
          </div>
          <h3 style={{ marginTop: 2 }}>
            {tr(uiLang, 'Từ', 'Word')} {idx + 1} / {questions.length}
          </h3>
        </div>
        <span className="pill pill-word">{tr(uiLang, 'Điểm', 'Score')}: {score}</span>
      </div>

      <div style={{ textAlign: 'center', padding: '8px 0' }}>
        <button
          type="button"
          className="primary"
          style={{ padding: '14px 26px', borderRadius: 999, fontSize: 15 }}
          onClick={() => speakChinese(q.vocab.word)}
        >
          <Volume2 size={20} /> {tr(uiLang, 'Bấm để nghe từ', 'Tap to listen')}
        </button>
      </div>

      <div className="options-col">
        {q.options.map((opt, i) => {
          const cls =
            picked === null
              ? ''
              : opt.correct
              ? 'correct'
              : picked === i
              ? 'incorrect'
              : '';
          return (
            <button
              key={opt.id}
              type="button"
              className={`option-card ${cls}`}
              disabled={picked !== null}
              onClick={() => {
                setPicked(i);
                if (opt.correct) {
                  setScore((s) => s + 1);
                  playCorrect();
                } else {
                  playWrong();
                }
                onResult?.(q.vocab, opt.correct);
              }}
            >
              <span style={{ fontWeight: 800 }}>{getVocabMeaning(opt.entry, uiLang)}</span>
            </button>
          );
        })}
      </div>

      {picked !== null && (
        <div className={`feedback-banner ${q.options[picked].correct ? 'ok' : 'err'}`}>
          <div className="row-between">
            <span>
              <strong className="zh" style={{ fontSize: 19 }}>{q.vocab.word}</strong> ({q.vocab.pinyin}) — {getVocabMeaning(q.vocab, uiLang)}
            </span>
            <button
              type="button"
              className="primary sm"
              onClick={() => {
                setPicked(null);
                setIdx((v) => v + 1);
                if (idx + 1 < questions.length) {
                  speakChinese(questions[idx + 1].vocab.word);
                }
              }}
            >
              {tr(uiLang, 'Tiếp tục →', 'Continue →')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Auto Confusable Spot-the-Difference Drill */
export function ConfusableSpotDrill({
  master,
  pairs,
  onMiss,
  onCorrect,
}: {
  master: MasterData;
  pairs: ConfusablePair[];
  onMiss?: (pair: ConfusablePair) => void;
  onCorrect?: (pair: ConfusablePair) => void;
}) {
  const { uiLang } = useLearner();
  const uniquePairs = useMemo(() => {
    const seen = new Set<string>();
    const out: ConfusablePair[] = [];
    for (const p of pairs) {
      if (p.confusion_type === 'exact_homophone') continue;
      if (seen.has(p.pair_id)) continue;
      const a = lookupChar(master, p.item_a_id);
      const b = lookupChar(master, p.item_b_id);
      if (!a || !b) continue;
      seen.add(p.pair_id);
      out.push(p);
      if (out.length >= 6) break;
    }
    return out;
  }, [pairs, master]);

  const [idx, setIdx] = useState(0);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [score, setScore] = useState(0);

  if (uniquePairs.length === 0) return null;
  if (idx >= uniquePairs.length) {
    return (
      <div className="card surface-rev stack-sm" style={{ textAlign: 'center' }}>
        <div className="eyebrow">{tr(uiLang, 'Phân biệt chữ dễ nhầm', 'Confusable Characters')}</div>
        <h3>
          <CheckCircle2 size={18} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
          {tr(
            uiLang,
            `Đã hoàn thành ${score}/${uniquePairs.length} cặp dễ nhầm!`,
            `Completed ${score}/${uniquePairs.length} confusable pairs!`
          )}
        </h3>
        <div>
          <button
            type="button"
            className="sm"
            onClick={() => {
              setIdx(0);
              setPickedId(null);
              setScore(0);
            }}
          >
            <RotateCcw size={14} /> {tr(uiLang, 'Luyện lại', 'Practice again')}
          </button>
        </div>
      </div>
    );
  }

  const pair = uniquePairs[idx];
  const charA = lookupChar(master, pair.item_a_id)!;
  const charB = lookupChar(master, pair.item_b_id)!;
  const target = idx % 2 === 0 ? charA : charB;
  const choices = idx % 2 === 0 ? [charA, charB] : [charB, charA];

  return (
    <div className="card surface-rev stack-md">
      <div className="row-between">
        <div>
          <div className="eyebrow">{tr(uiLang, 'Chữ Hán dễ nhầm', 'Confusable Characters')}</div>
          <h3 style={{ marginTop: 2 }}>
            {tr(uiLang, 'Cặp', 'Pair')} {idx + 1} / {uniquePairs.length}:{' '}
            {tr(
              uiLang,
              `Chọn chữ có nghĩa "${getCharMeaning(target, 'vi')}"`,
              `Pick the character meaning "${getCharMeaning(target, 'en')}"`
            )}
          </h3>
        </div>
        <button type="button" className="sm" onClick={() => speakChinese(target.char)}>
          <Volume2 size={14} /> {tr(uiLang, 'Nghe', 'Listen')} ({target.pinyin})
        </button>
      </div>

      <div className="options-grid">
        {choices.map((ch) => {
          const isTarget = ch.char_id === target.char_id;
          const cls =
            pickedId === null
              ? ''
              : isTarget
              ? 'correct'
              : pickedId === ch.char_id
              ? 'incorrect'
              : '';
          return (
            <button
              key={ch.char_id}
              type="button"
              className={`option-card ${cls}`}
              disabled={pickedId !== null}
              onClick={() => {
                setPickedId(ch.char_id);
                if (isTarget) {
                  setScore((s) => s + 1);
                  playCorrect();
                  onCorrect?.(pair);
                } else {
                  playWrong();
                  onMiss?.(pair);
                }
                speakChinese(target.char);
              }}
            >
              <span className="zh" style={{ fontSize: 52, fontWeight: 800 }}>
                {ch.char}
              </span>
              {pickedId !== null && (
                <span className="muted" style={{ fontSize: 12.5 }}>
                  {ch.pinyin} — {getCharMeaning(ch, uiLang)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {pickedId !== null && (
        <div className={`feedback-banner ${pickedId === target.char_id ? 'ok' : 'err'}`}>
          <div className="row-between">
            <div>
              <strong>{tr(uiLang, 'Ghi chú phân biệt:', 'Comparison:')}</strong>{' '}
              {uiLang === 'en'
                ? `${charA.char} (${charA.pinyin}: ${getCharMeaning(charA, 'en')}) vs ${charB.char} (${charB.pinyin}: ${getCharMeaning(charB, 'en')})`
                : pair.note_vi}
            </div>
            <button
              type="button"
              className="primary sm"
              onClick={() => {
                setPickedId(null);
                setIdx((v) => v + 1);
              }}
            >
              {tr(uiLang, 'Tiếp tục →', 'Continue →')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
