import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, RotateCcw, Shuffle, Volume2 } from 'lucide-react';
import type {
  CharacterEntry,
  CharacterWritingPage,
  ComponentEntry,
  ConfusablePair,
  RadicalPracticePage,
  SentenceWritingPage,
  VocabEntry,
  WorkbookCharLessonPage,
} from '../../types/hsk';
import { useLearner } from '../../context/LearnerContext';
import {
  getCharMeaning,
  getComponentMeaning,
  getVocabMeaning,
  lookupChar,
  lookupCharByGlyph,
  lookupComponent,
  lookupConfusables,
  lookupVocab,
} from '../../data/hskLoader';
import { HanziWriterBox, WordBlindWriter } from '../exercises/HanziWriterBox';
import { MatchingExercise } from '../exercises/MatchingExercise';
import { SentenceTranslationDeck } from '../exercises/SentenceBuilderExercise';
import { SentenceUnscrambleDeck } from './ExtraPracticePages';
import { speakChinese } from '../../utils/audioEngine';
import { playCorrect, playPop, playWrong } from '../../utils/soundEngine';
import { useDeckTracker } from '../../hooks/useDeckTracker';
import { DeckSummaryCard } from '../DeckSummaryCard';
import { buildCharBreakdownEn, pickText, tr } from '../../utils/i18n';
import type { InspectorTarget } from '../TokenInspectorDrawer';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function normalizeZh(s: string): string {
  return s.replace(/[\s，。！？,.!?;；：:、\-—]/g, '').trim();
}

/** Inline single-sentence translation card for mixed Duolingo decks */
export function SingleSentenceCard({
  prompt,
  onComplete,
}: {
  prompt: { vi: string; en?: string; answer_zh: string };
  onComplete: (correct: boolean) => void;
}) {
  const { uiLang } = useLearner();
  const [mode, setMode] = useState<'tiles' | 'type'>('tiles');
  const [typed, setTyped] = useState('');
  const [status, setStatus] = useState<null | 'ok' | 'err'>(null);

  const charList = useMemo(() => {
    const chars = [...normalizeZh(prompt.answer_zh)];
    return shuffle(chars.map((ch, i) => ({ uid: `st_${i}_${ch}`, ch })));
  }, [prompt.answer_zh]);

  const [usedUids, setUsedUids] = useState<string[]>([]);

  useEffect(() => {
    setUsedUids([]);
    setTyped('');
    setStatus(null);
  }, [prompt.answer_zh]);

  const built = usedUids.map((u) => charList.find((c) => c.uid === u)?.ch ?? '').join('');

  const handleCheck = () => {
    const attempt = normalizeZh(mode === 'tiles' ? built : typed);
    const ok = attempt === normalizeZh(prompt.answer_zh);
    setStatus(ok ? 'ok' : 'err');
    if (ok) {
      playCorrect();
      speakChinese(prompt.answer_zh);
      onComplete(true);
    } else {
      playWrong();
      onComplete(false);
    }
  };

  return (
    <div className="stack-md">
      <div className="row-between">
        <span className="pill">{tr(uiLang, 'Dịch câu', 'Translate')}</span>
        <div className="segmented">
          <button type="button" className={mode === 'tiles' ? 'active' : ''} onClick={() => setMode('tiles')}>
            {tr(uiLang, 'Ghép chữ', 'Word Tiles')}
          </button>
          <button type="button" className={mode === 'type' ? 'active' : ''} onClick={() => setMode('type')}>
            {tr(uiLang, 'Gõ phím', 'Type')}
          </button>
        </div>
      </div>

      <div style={{ fontWeight: 800, fontSize: 18, textAlign: 'center', padding: '4px 0' }}>
        {pickText(uiLang, prompt.vi, prompt.en)}
      </div>

      {mode === 'tiles' ? (
        <div className="stack-sm">
          <div
            className="card-flat row-wrap"
            style={{ minHeight: 56, borderStyle: 'dashed', borderColor: 'var(--ice)' }}
          >
            {usedUids.length === 0 ? (
              <span className="muted" style={{ fontSize: 13 }}>
                {tr(uiLang, 'Chọn các chữ Hán bên dưới...', 'Tap characters below to build the sentence...')}
              </span>
            ) : (
              usedUids.map((u) => {
                const item = charList.find((c) => c.uid === u);
                if (!item) return null;
                return (
                  <button
                    key={u}
                    type="button"
                    className="zh primary sm"
                    style={{ fontSize: 19, padding: '5px 11px' }}
                    onClick={() => setUsedUids((prev) => prev.filter((x) => x !== u))}
                  >
                    {item.ch}
                  </button>
                );
              })
            )}
          </div>
          <div className="row-wrap" style={{ gap: 7, justifyContent: 'center' }}>
            {charList.map((c) => {
              const isUsed = usedUids.includes(c.uid);
              return (
                <button
                  key={c.uid}
                  type="button"
                  className="zh"
                  disabled={isUsed}
                  style={{ fontSize: 19, padding: '7px 12px', opacity: isUsed ? 0.25 : 1 }}
                  onClick={() => {
                    playPop();
                    setUsedUids((prev) => [...prev, c.uid]);
                    setStatus(null);
                  }}
                >
                  {c.ch}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <input
          type="text"
          className="zh"
          style={{ width: '100%', fontSize: 19, textAlign: 'center' }}
          placeholder={tr(uiLang, 'Gõ câu tiếng Trung...', 'Type the Chinese sentence...')}
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setStatus(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && typed.trim()) handleCheck();
          }}
        />
      )}

      <div className="row-between">
        <button
          type="button"
          className="ghost icon-only"
          onClick={() => {
            setUsedUids([]);
            setTyped('');
            setStatus(null);
          }}
          aria-label="Xóa"
        >
          <RotateCcw size={14} />
        </button>
        <button
          type="button"
          className="primary"
          disabled={mode === 'tiles' ? usedUids.length === 0 : !typed.trim()}
          onClick={handleCheck}
        >
          {tr(uiLang, 'Kiểm tra', 'Check')}
        </button>
      </div>

      {status && (
        <div className={`feedback-banner ${status === 'ok' ? 'ok' : 'err'}`}>
          <div className="row-between">
            <span>
              {status === 'ok' ? tr(uiLang, 'Chính xác! ', 'Correct! ') : tr(uiLang, 'Đáp án: ', 'Answer: ')}
              <strong className="zh" style={{ fontSize: 18 }}>{prompt.answer_zh}</strong>
            </span>
            <button
              type="button"
              className="ghost icon-only"
              onClick={() => speakChinese(prompt.answer_zh)}
              aria-label="Nghe"
            >
              <Volume2 size={15} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** 4.0: Workbook Character Lesson (笔画笔顺) */
export function WorkbookCharLessonView({
  page,
  onInspect,
  onSignal,
}: {
  page: WorkbookCharLessonPage;
  onInspect: (target: InspectorTarget) => void;
  onSignal: (signal: string) => void;
}) {
  const { master, uiLang } = useLearner();
  const [previewChar, setPreviewChar] = useState<string | null>(() => {
    if (page.stroke_order_rule?.example_char) return page.stroke_order_rule.example_char;
    if (page.stroke_order_rules?.[0]?.example_char) return page.stroke_order_rules[0].example_char;
    if (page.structures?.[0]?.examples?.[0]) return page.structures[0].examples[0];
    if (page.radicals?.[0]?.example) return page.radicals[0].example;
    if (page.similar_chars?.pair?.[0]) return page.similar_chars.pair[0];
    if (page.polyphonic_char?.char) return page.polyphonic_char.char;
    if (page.copy_words?.[0]) return [...page.copy_words[0]][0] ?? null;
    return null;
  });

  const rules = [
    ...(page.stroke_order_rule ? [page.stroke_order_rule] : []),
    ...(page.stroke_order_rules ?? []),
  ];

  return (
    <div className="stack-lg">
      {page.strokes && page.strokes.length > 0 && (
        <section className="card stack-md">
          <h3>{tr(uiLang, 'Các nét cơ bản', 'Basic Strokes')}</h3>
          <div className="two-col">
            {page.strokes.map((st, idx) => (
              <div key={idx} className="card-flat">
                <span className="zh" style={{ fontSize: 19, fontWeight: 800 }}>{st.name_zh}</span>
                {st.pinyin && <span className="muted" style={{ marginLeft: 8, fontSize: 13 }}>({st.pinyin})</span>}
                <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 2 }}>
                  {pickText(uiLang, st.vi, st.en)}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {rules.length > 0 && (
        <section className="card stack-md">
          <h3>{tr(uiLang, 'Quy tắc bút thuận', 'Stroke Order Rules')}</h3>
          <div className="stack-xs">
            {rules.map((r, idx) => (
              <div key={idx} className="card-flat row-between">
                <div>
                  <div className="zh" style={{ fontSize: 17.5, fontWeight: 800 }}>{r.rule_zh}</div>
                  <div className="muted" style={{ fontSize: 13.5 }}>
                    {pickText(uiLang, r.rule_vi, r.rule_en)}
                  </div>
                </div>
                {r.example_char && (
                  <button
                    type="button"
                    className={`sm ${previewChar === r.example_char ? 'primary' : ''}`}
                    onClick={() => setPreviewChar(r.example_char!)}
                  >
                    <span className="zh" style={{ fontSize: 18 }}>{r.example_char}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {page.structures && page.structures.length > 0 && (
        <section className="card stack-md">
          <h3>{tr(uiLang, 'Cấu trúc chữ Hán', 'Character Structures')}</h3>
          <div className="two-col">
            {page.structures.map((st, idx) => (
              <div key={idx} className="card-flat stack-xs">
                <div style={{ fontWeight: 800 }}>
                  <span className="zh" style={{ fontSize: 17 }}>{st.type_zh}</span>:{' '}
                  {pickText(uiLang, st.vi, st.en)}
                </div>
                {st.examples && (
                  <div className="row-wrap" style={{ gap: 6 }}>
                    {st.examples.map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        className={`sm zh ${previewChar === ex ? 'primary' : ''}`}
                        style={{ fontSize: 19 }}
                        onClick={() => setPreviewChar(ex)}
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {page.radicals && page.radicals.length > 0 && (
        <section className="card stack-md">
          <h3>{tr(uiLang, 'Bộ thủ thông dụng', 'Common Radicals')}</h3>
          <div className="three-col">
            {page.radicals.map((rad, idx) => (
              <div key={idx} className="card-flat stack-xs" style={{ textAlign: 'center' }}>
                <div className="zh" style={{ fontSize: 32, fontWeight: 800 }}>{rad.glyph}</div>
                <div className="zh muted" style={{ fontWeight: 700, fontSize: 13.5 }}>{rad.name_zh}</div>
                {rad.example && (
                  <button type="button" className="sm" onClick={() => setPreviewChar(rad.example!)}>
                    <span className="zh" style={{ fontSize: 17 }}>{rad.example}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {page.similar_chars && page.similar_chars.examples?.length > 0 && (
        <section className="card stack-md">
          <div className="row-between">
            <h3>{tr(uiLang, 'Phân biệt chữ gần giống', 'Similar-Looking Characters')}</h3>
            <span className="pill pill-char zh" style={{ fontSize: 15 }}>
              {page.similar_chars.pair.join(' / ')}
            </span>
          </div>
          <div className="two-col">
            {page.similar_chars.examples.map((ex, idx) => (
              <div key={idx} className="card-flat stack-sm">
                <div className="row-between">
                  <button
                    type="button"
                    className={`zh ${previewChar === ex.char ? 'primary' : ''}`}
                    style={{ fontSize: 34, fontWeight: 800, padding: '4px 14px' }}
                    onClick={() => {
                      setPreviewChar(ex.char);
                      speakChinese(ex.char);
                      const found = master ? lookupCharByGlyph(master, ex.char) : null;
                      if (found) onInspect({ type: 'char', id: found.char_id });
                    }}
                  >
                    {ex.char}
                  </button>
                  <button
                    type="button"
                    className="ghost icon-only"
                    onClick={() => speakChinese(ex.sentence)}
                    aria-label="Nghe câu ví dụ"
                  >
                    <Volume2 size={15} />
                  </button>
                </div>
                {ex.words && ex.words.length > 0 && (
                  <div className="row-wrap" style={{ gap: 6 }}>
                    {ex.words.map((w) => (
                      <button
                        key={w}
                        type="button"
                        className="sm zh"
                        onClick={() => speakChinese(w)}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                )}
                {ex.sentence && (
                  <div className="zh muted" style={{ fontSize: 15, fontWeight: 600 }}>
                    {ex.sentence}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {page.polyphonic_char && page.polyphonic_char.readings?.length > 0 && (
        <section className="card stack-md">
          <div className="row-between">
            <h3>{tr(uiLang, 'Chữ đa âm', 'Polyphonic Character')}</h3>
            <button
              type="button"
              className={`sm zh ${previewChar === page.polyphonic_char.char ? 'primary' : ''}`}
              style={{ fontSize: 22, fontWeight: 800, padding: '4px 14px' }}
              onClick={() => {
                setPreviewChar(page.polyphonic_char!.char);
                const found = master ? lookupCharByGlyph(master, page.polyphonic_char!.char) : null;
                if (found) onInspect({ type: 'char', id: found.char_id });
              }}
            >
              {page.polyphonic_char.char}
            </button>
          </div>
          <div className="stack-sm">
            {page.polyphonic_char.readings.map((rd, idx) => (
              <div key={idx} className="card-flat stack-xs">
                <div className="row-between">
                  <div className="row" style={{ gap: 10 }}>
                    <strong className="zh" style={{ fontSize: 20 }}>
                      {rd.word}
                    </strong>
                    <span className="pill pill-comp" style={{ fontSize: 13 }}>
                      {rd.pinyin}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="ghost icon-only"
                    onClick={() => speakChinese(rd.sentence || rd.word)}
                    aria-label="Nghe câu ví dụ"
                  >
                    <Volume2 size={15} />
                  </button>
                </div>
                {rd.sentence && (
                  <div className="zh muted" style={{ fontSize: 15.5, fontWeight: 600 }}>
                    {rd.sentence}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {previewChar && (
        <section className="card stack-sm" style={{ alignItems: 'center' }}>
          <HanziWriterBox
            key={previewChar}
            character={previewChar}
            mode="trace"
            size={196}
            onComplete={() => onSignal('wb_char_done')}
          />
        </section>
      )}

      {page.copy_words && page.copy_words.length > 0 && (
        <section className="card stack-sm">
          <h3>{tr(uiLang, 'Từ tập viết', 'Practice Words')}</h3>
          <div className="row-wrap" style={{ gap: 10 }}>
            {page.copy_words.map((w, i) => (
              <div key={i} className="card-flat row" style={{ gap: 6, padding: '7px 11px' }}>
                {[...w].map((ch, ci) => (
                  <button
                    key={ci}
                    type="button"
                    className={`sm zh ${previewChar === ch ? 'primary' : ''}`}
                    style={{ fontSize: 19, padding: '4px 9px' }}
                    onClick={() => {
                      setPreviewChar(ch);
                      const found = master ? lookupCharByGlyph(master, ch) : null;
                      if (found) onInspect({ type: 'char', id: found.char_id });
                    }}
                  >
                    {ch}
                  </button>
                ))}
                <button type="button" className="ghost icon-only" onClick={() => speakChinese(w)} aria-label="Nghe">
                  <Volume2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** 4.1: Radical Practice (部首) — Duolingo Card Flow with Variants + Auto-Advance */
type RadicalStep =
  | { kind: 'intro'; comp: ComponentEntry; linkedChars: CharacterEntry[] }
  | {
      kind: 'r01';
      comp: ComponentEntry;
      options: Array<{ id: string; label: string; sub: string; correct: boolean }>;
    }
  | {
      kind: 'r02';
      char: CharacterEntry;
      comp: ComponentEntry;
      options: Array<{ id: string; glyph: string; sub: string; correct: boolean }>;
    }
  | { kind: 'r05'; components: ComponentEntry[] };

export function RadicalPracticeView({
  page,
  lessonId,
  onInspect,
  onSignal,
}: {
  page: RadicalPracticePage;
  lessonId: string;
  onInspect: (target: InspectorTarget) => void;
  onSignal: (signal: string) => void;
}) {
  const { master, snapshot, setExerciseState, logAttempt, markMastery, uiLang } = useLearner();
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');
  const [seed, setSeed] = useState(0);
  const stepKey = `${page.page_id}:stepIdx`;
  const [stepIdx, setStepIdxRaw] = useState<number>(() => {
    const saved = snapshot.exerciseState[stepKey];
    return typeof saved === 'number' && saved >= 0 ? saved : 0;
  });
  const setStepIdx = (val: number | ((prev: number) => number)) => {
    const next = typeof val === 'function' ? val(stepIdx) : val;
    setStepIdxRaw(next);
    setExerciseState(stepKey, next);
  };
  const [pickedIdx, setPickedIdx] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const tracker = useDeckTracker();
  const scoredStepsRef = useRef<Set<number>>(new Set());

  const recordStepOnce = (idxKey: number, ok: boolean) => {
    if (scoredStepsRef.current.has(idxKey)) return;
    scoredStepsRef.current.add(idxKey);
    tracker.record(ok);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const components = useMemo(
    () =>
      master
        ? page.target_component_ids
            .map((id) => lookupComponent(master, id))
            .filter((c): c is ComponentEntry => Boolean(c))
        : [],
    [master, page.target_component_ids]
  );

  const linksMap = useMemo(
    () => new Map((page.radical_to_char_links ?? []).map((l) => [l.component_id, l.char_ids])),
    [page.radical_to_char_links]
  );

  const steps: RadicalStep[] = useMemo(() => {
    if (!master || components.length === 0) return [];
    const allComps = Object.values(master.components);
    const out: RadicalStep[] = [];

    for (let i = 0; i < components.length; i += 3) {
      const chunk = components.slice(i, i + 3);
      for (const comp of chunk) {
        const linkedChars = (linksMap.get(comp.component_id) ?? [])
          .map((cid) => lookupChar(master, cid))
          .filter((c): c is CharacterEntry => Boolean(c));
        out.push({ kind: 'intro', comp, linkedChars });
      }
      for (const comp of chunk) {
        const compMean = getComponentMeaning(comp, uiLang);
        const dist = shuffle(
          allComps.filter(
            (d) =>
              d.component_id !== comp.component_id &&
              getComponentMeaning(d, uiLang).toLowerCase() !== compMean.toLowerCase()
          )
        ).slice(0, 3);
        out.push({
          kind: 'r01',
          comp,
          options: shuffle([
            {
              id: comp.component_id,
              label: compMean,
              sub: uiLang === 'vi' ? comp.han_viet : comp.pinyin || '',
              correct: true,
            },
            ...dist.map((d) => ({
              id: d.component_id,
              label: getComponentMeaning(d, uiLang),
              sub: uiLang === 'vi' ? d.han_viet : d.pinyin || '',
              correct: false,
            })),
          ]),
        });
      }
      for (const comp of chunk) {
        const firstCid = (linksMap.get(comp.component_id) ?? [])[0];
        const ch = firstCid ? lookupChar(master, firstCid) : null;
        if (!ch) continue;
        const dist = shuffle(
          allComps.filter(
            (d) =>
              d.component_id !== comp.component_id &&
              d.glyph !== comp.glyph &&
              !ch.components?.some((cc) => cc.component_id === d.component_id)
          )
        ).slice(0, 3);
        out.push({
          kind: 'r02',
          char: ch,
          comp,
          options: shuffle([
            { id: comp.component_id, glyph: comp.glyph, sub: getComponentMeaning(comp, uiLang), correct: true },
            ...dist.map((d) => ({
              id: d.component_id,
              glyph: d.glyph,
              sub: getComponentMeaning(d, uiLang),
              correct: false,
            })),
          ]),
        });
        break;
      }
    }

    if (components.length >= 2) {
      out.push({ kind: 'r05', components: components.slice(0, 8) });
    }
    return out;
  }, [master, components, linksMap, seed, uiLang]);

  if (!master || components.length === 0) return null;

  const advance = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setPickedIdx(null);
    const next = stepIdx + 1;
    setStepIdx(next);
    if (next >= steps.length) {
      tracker.finish();
      onSignal('radicals_done');
    }
  };

  const scheduleAutoAdvance = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(advance, 900);
  };

  if (viewMode === 'list') {
    return (
      <div className="stack-md">
        <div className="row-between">
          <h2 className="zh">部首</h2>
          <div className="segmented">
            <button type="button" onClick={() => setViewMode('cards')}>
              {tr(uiLang, 'Thẻ', 'Cards')}
            </button>
            <button type="button" className="active" onClick={() => setViewMode('list')}>
              {tr(uiLang, 'Danh sách', 'List')}
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
          {components.map((comp) => {
            const linkedCharIds = linksMap.get(comp.component_id) ?? [];
            return (
              <div key={comp.component_id} className="card stack-xs">
                <div className="row-between">
                  <button
                    type="button"
                    className="zh"
                    style={{ fontSize: 34, fontWeight: 800, padding: '2px 10px' }}
                    onClick={() => onInspect({ type: 'component', id: comp.component_id })}
                  >
                    {comp.glyph}
                  </button>
                  {comp.stroke_count != null && (
                    <span className="pill">
                      {comp.stroke_count} {tr(uiLang, 'nét', 'strokes')}
                    </span>
                  )}
                </div>
                <div style={{ fontWeight: 800 }}>{getComponentMeaning(comp, uiLang)}</div>
                {uiLang === 'vi' && comp.han_viet && (
                  <div className="muted" style={{ fontSize: 12.5 }}>
                    Hán Việt: {comp.han_viet}
                  </div>
                )}
                {comp.variants && (
                  <div className="pill pill-comp" style={{ width: 'fit-content' }}>
                    {tr(uiLang, 'Biến thể', 'Variants')}:{' '}
                    <span className="zh" style={{ fontSize: 14 }}>{comp.variants}</span>
                  </div>
                )}
                {linkedCharIds.length > 0 && (
                  <div className="row-wrap" style={{ gap: 5, marginTop: 4 }}>
                    {linkedCharIds.map((cid) => {
                      const ch = lookupChar(master, cid);
                      if (!ch) return null;
                      return (
                        <button
                          key={cid}
                          type="button"
                          className="sm zh"
                          style={{ fontSize: 16, padding: '2px 8px' }}
                          onClick={() => onInspect({ type: 'char', id: cid })}
                        >
                          {ch.char}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const step = steps[stepIdx];
  const pct = Math.round((Math.min(stepIdx, steps.length) / Math.max(1, steps.length)) * 100);

  return (
    <div className="duo-stage">
      <div className="row-between">
        <div className="progress-track" style={{ flex: 1 }}>
          <div className="progress-fill jade" style={{ width: `${pct}%` }} />
        </div>
        <div className="segmented" style={{ flexShrink: 0 }}>
          <button type="button" className="active" onClick={() => setViewMode('cards')}>
            {tr(uiLang, 'Thẻ', 'Cards')}
          </button>
          <button type="button" onClick={() => setViewMode('list')}>
            {tr(uiLang, 'Danh sách', 'List')}
          </button>
        </div>
      </div>

      {!step ? (
        <DeckSummaryCard
          correct={tracker.correct}
          total={Math.max(1, tracker.total)}
          elapsedSeconds={tracker.getElapsedSeconds()}
          maxStreak={tracker.maxStreak}
          onRetry={() => {
            scoredStepsRef.current.clear();
            tracker.reset();
            setSeed((s) => s + 1);
            setStepIdx(0);
          }}
        />
      ) : step.kind === 'intro' ? (
        <div key={`rad-intro-${stepIdx}`} className="duo-card" style={{ textAlign: 'center' }}>
          <div className="row-between">
            <span className="pill pill-comp">{tr(uiLang, 'Bộ thủ mới', 'New Radical')}</span>
            {step.comp.stroke_count != null && (
              <span className="pill">
                {step.comp.stroke_count} {tr(uiLang, 'nét', 'strokes')}
              </span>
            )}
          </div>

          <div className="zh" style={{ fontSize: 82, fontWeight: 800, lineHeight: 1.1, padding: '6px 0' }}>
            {step.comp.glyph}
          </div>

          {step.comp.variants && (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <span className="pill pill-comp" style={{ fontSize: 13.5, padding: '5px 13px' }}>
                {tr(uiLang, 'Biến thể', 'Variants')}:{' '}
                <strong className="zh" style={{ fontSize: 17 }}>{step.comp.variants}</strong>
              </span>
            </div>
          )}

          <div className="stack-xs">
            <div style={{ fontSize: 20, fontWeight: 800 }}>
              {getComponentMeaning(step.comp, uiLang)}
            </div>
            {uiLang === 'vi' && step.comp.han_viet && (
              <div className="muted" style={{ fontSize: 13.5, fontWeight: 700 }}>
                Hán Việt: {step.comp.han_viet}
              </div>
            )}
          </div>

          {step.linkedChars.length > 0 && (
            <div className="row-wrap" style={{ justifyContent: 'center', gap: 8 }}>
              {step.linkedChars.map((ch) => (
                <button
                  key={ch.char_id}
                  type="button"
                  className="sm"
                  onClick={() => onInspect({ type: 'char', id: ch.char_id })}
                >
                  <span className="zh" style={{ fontSize: 18 }}>{ch.char}</span>
                  <span className="muted">{getCharMeaning(ch, uiLang)}</span>
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            className="primary"
            style={{ width: '100%', padding: 12 }}
            onClick={() => {
              markMastery({
                itemId: step.comp.component_id,
                kind: 'radical',
                glyph: step.comp.glyph,
                pinyin: step.comp.pinyin ?? undefined,
                meaning: getComponentMeaning(step.comp, uiLang),
                lessonId,
                outcome: 'encounter',
              });
              advance();
            }}
          >
            {tr(uiLang, 'Tiếp tục', 'Continue')} <ArrowRight size={15} />
          </button>
        </div>
      ) : step.kind === 'r01' ? (
        <div key={`rad-r01-${stepIdx}`} className="duo-card">
          <div className="eyebrow">{tr(uiLang, 'Chọn nghĩa của bộ thủ', 'Choose the meaning of this radical')}</div>
          <div style={{ textAlign: 'center' }}>
            <div className="zh" style={{ fontSize: 72, fontWeight: 800, lineHeight: 1.1 }}>
              {step.comp.glyph}
            </div>
            {step.comp.variants && (
              <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
                {tr(uiLang, 'Biến thể', 'Variants')}: <span className="zh">{step.comp.variants}</span>
              </div>
            )}
          </div>
          <div className="options-col">
            {step.options.map((opt, i) => {
              const cls =
                pickedIdx === null ? '' : opt.correct ? 'correct' : pickedIdx === i ? 'incorrect' : '';
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`option-card ${cls}`}
                  disabled={pickedIdx !== null}
                  onClick={() => {
                    setPickedIdx(i);
                    recordStepOnce(stepIdx, opt.correct);
                    if (opt.correct) {
                      playCorrect();
                      scheduleAutoAdvance();
                    } else {
                      playWrong();
                    }
                    logAttempt({
                      skill: 'radicals',
                      exType: 'R01',
                      lessonId,
                      itemId: step.comp.component_id,
                      correct: opt.correct,
                    });
                    markMastery({
                      itemId: step.comp.component_id,
                      kind: 'radical',
                      glyph: step.comp.glyph,
                      meaning: getComponentMeaning(step.comp, uiLang),
                      lessonId,
                      outcome: opt.correct ? 'pass' : 'wrong',
                    });
                  }}
                >
                  <span>{opt.label}</span>
                  {uiLang === 'vi' && opt.sub && (
                    <span className="muted" style={{ fontSize: 12 }}>
                      Hán Việt: {opt.sub}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {pickedIdx !== null && !step.options[pickedIdx].correct && (
            <div className="row" style={{ gap: 8 }}>
              <button type="button" style={{ flex: 1 }} onClick={() => setPickedIdx(null)}>
                {tr(uiLang, 'Thử lại', 'Try again')}
              </button>
              <button type="button" className="primary" style={{ flex: 1 }} onClick={advance}>
                {tr(uiLang, 'Tiếp tục', 'Continue')} <ArrowRight size={15} />
              </button>
            </div>
          )}
        </div>
      ) : step.kind === 'r02' ? (
        <div key={`rad-r02-${stepIdx}`} className="duo-card">
          <div className="eyebrow">{tr(uiLang, 'Chữ này chứa bộ thủ nào?', 'Which radical is in this character?')}</div>
          <div style={{ textAlign: 'center' }}>
            <div className="zh" style={{ fontSize: 72, fontWeight: 800, lineHeight: 1.1 }}>
              {step.char.char}
            </div>
            <div className="muted" style={{ fontSize: 13.5, marginTop: 4 }}>
              {getCharMeaning(step.char, uiLang)}
            </div>
          </div>
          <div className="options-grid">
            {step.options.map((opt, i) => {
              const cls =
                pickedIdx === null ? '' : opt.correct ? 'correct' : pickedIdx === i ? 'incorrect' : '';
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`option-card ${cls}`}
                  disabled={pickedIdx !== null}
                  onClick={() => {
                    setPickedIdx(i);
                    recordStepOnce(stepIdx, opt.correct);
                    if (opt.correct) {
                      playCorrect();
                      scheduleAutoAdvance();
                    } else {
                      playWrong();
                    }
                    logAttempt({
                      skill: 'radicals',
                      exType: 'R02',
                      lessonId,
                      itemId: step.comp.component_id,
                      correct: opt.correct,
                    });
                    markMastery({
                      itemId: step.comp.component_id,
                      kind: 'radical',
                      glyph: step.comp.glyph,
                      pinyin: step.comp.pinyin ?? undefined,
                      meaning: getComponentMeaning(step.comp, uiLang),
                      lessonId,
                      outcome: opt.correct ? 'pass' : 'wrong',
                      enrollInReview: !opt.correct,
                    });
                  }}
                >
                  <span className="zh" style={{ fontSize: 32 }}>{opt.glyph}</span>
                  <span className="muted" style={{ fontSize: 12 }}>{opt.sub}</span>
                </button>
              );
            })}
          </div>
          {pickedIdx !== null && !step.options[pickedIdx].correct && (
            <div className="row" style={{ gap: 8 }}>
              <button type="button" style={{ flex: 1 }} onClick={() => setPickedIdx(null)}>
                {tr(uiLang, 'Thử lại', 'Try again')}
              </button>
              <button type="button" className="primary" style={{ flex: 1 }} onClick={advance}>
                {tr(uiLang, 'Tiếp tục', 'Continue')} <ArrowRight size={15} />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div key={`rad-r05-${stepIdx}`} className="stack-md">
          <MatchingExercise
            title={tr(uiLang, 'Ghép bộ thủ', 'Match Radicals')}
            subtitle={tr(uiLang, 'Ghép bộ thủ với nghĩa tiếng Việt', 'Match each radical with its meaning')}
            pairs={step.components.map((c) => ({
              id: c.component_id,
              leftZh: c.glyph,
              leftSub: c.variants ? `(${c.variants})` : undefined,
              rightText: getComponentMeaning(c, uiLang),
              rightSub: uiLang === 'vi' && c.han_viet ? `Hán Việt: ${c.han_viet}` : undefined,
              speakLeft: false,
            }))}
            onAllMatched={() => scheduleAutoAdvance()}
            onPairResult={(id, ok) => {
              tracker.record(ok);
              logAttempt({ skill: 'radicals', exType: 'R05', lessonId, itemId: id, correct: ok });
              if (!ok) {
                const comp = step.components.find((c) => c.component_id === id);
                if (comp) {
                  markMastery({
                    itemId: comp.component_id,
                    kind: 'radical',
                    glyph: comp.glyph,
                    pinyin: comp.pinyin ?? undefined,
                    meaning: getComponentMeaning(comp, uiLang),
                    lessonId,
                    outcome: 'wrong',
                    enrollInReview: true,
                  });
                }
              }
            }}
          />
        </div>
      )}
    </div>
  );
}

/** 4.2: Character Writing (汉字书写) — Duolingo Card Flow with Auto-Advance & Pale-Yellow Mnemonic */
type CharStep =
  | { kind: 'intro'; char: CharacterEntry; words: Array<{ id: string; word: string; meaning: string }> }
  | {
      kind: 'c06';
      char: CharacterEntry;
      options: Array<{ id: string; entry: CharacterEntry; correct: boolean }>;
    }
  | { kind: 'trace'; char: CharacterEntry }
  | { kind: 'blind'; char: CharacterEntry }
  | { kind: 'confusable'; pair: ConfusablePair; target: CharacterEntry; choices: CharacterEntry[] };

export function CharacterWritingView({
  page,
  lessonId,
  onInspect,
  onSignal,
}: {
  page: CharacterWritingPage;
  lessonId: string;
  onInspect: (target: InspectorTarget) => void;
  onSignal: (signal: string) => void;
}) {
  const {
    master,
    snapshot,
    setExerciseState,
    showPinyin,
    logAttempt,
    markMastery,
    logConfusableMiss,
    resolveConfusable,
    uiLang,
  } = useLearner();
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');
  const setIdxKey = `${page.page_id}:setIdx`;
  const completedSetsKey = `${page.page_id}:completedSets`;
  const [activeSetIdx, setActiveSetIdxRaw] = useState<number>(() => {
    const saved = snapshot.exerciseState[setIdxKey];
    return typeof saved === 'number' && saved >= 0 ? saved : 0;
  });
  const setActiveSetIdx = (next: number) => {
    setActiveSetIdxRaw(next);
    setExerciseState(setIdxKey, next);
  };
  const completedSets = (snapshot.exerciseState[completedSetsKey] as number[] | undefined) ?? [];

  const allCharsInPage = useMemo(
    () =>
      master
        ? page.target_char_ids
            .map((id) => lookupChar(master, id))
            .filter((c): c is CharacterEntry => Boolean(c))
        : [],
    [master, page.target_char_ids]
  );

  const charSets = useMemo(() => {
    const chunkSize = 5;
    const chunks: CharacterEntry[][] = [];
    for (let i = 0; i < allCharsInPage.length; i += chunkSize) {
      chunks.push(allCharsInPage.slice(i, i + chunkSize));
    }
    return chunks.length > 0 ? chunks : [[]];
  }, [allCharsInPage]);

  const safeSetIdx = Math.min(activeSetIdx, Math.max(0, charSets.length - 1));
  const chars = charSets[safeSetIdx] ?? [];

  const stepKey = `${page.page_id}:set${safeSetIdx}:stepIdx`;
  const [stepIdx, setStepIdxRaw] = useState<number>(() => {
    const saved = snapshot.exerciseState[stepKey];
    return typeof saved === 'number' && saved >= 0 ? saved : 0;
  });
  useEffect(() => {
    const saved = snapshot.exerciseState[stepKey];
    setStepIdxRaw(typeof saved === 'number' && saved >= 0 ? saved : 0);
    setPickedIdx(null);
    scoredStepsRef.current.clear();
    tracker.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey]);

  const setStepIdx = (val: number | ((prev: number) => number)) => {
    const next = typeof val === 'function' ? val(stepIdx) : val;
    setStepIdxRaw(next);
    setExerciseState(stepKey, next);
  };
  const [pickedIdx, setPickedIdx] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const tracker = useDeckTracker();
  const scoredStepsRef = useRef<Set<number>>(new Set());

  const recordStepOnce = (idxKey: number, ok: boolean) => {
    if (scoredStepsRef.current.has(idxKey)) return;
    scoredStepsRef.current.add(idxKey);
    tracker.record(ok);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const wordLinksMap = useMemo(
    () => new Map((page.char_to_word_links ?? []).map((l) => [l.char_id, l.vocab_ids])),
    [page.char_to_word_links]
  );

  const steps: CharStep[] = useMemo(() => {
    if (!master || chars.length === 0) return [];
    const allChars = Object.values(master.characters);
    const out: CharStep[] = [];

    for (const ch of chars) {
      const words = (wordLinksMap.get(ch.char_id) ?? [])
        .map((vid) => lookupVocab(master, vid))
        .filter((v): v is NonNullable<typeof v> => Boolean(v))
        .map((v) => ({ id: v.word_group_id, word: v.word, meaning: getVocabMeaning(v, uiLang) }));

      out.push({ kind: 'intro', char: ch, words });

      const dist = shuffle(
        allChars.filter(
          (d) =>
            d.char_id !== ch.char_id &&
            getCharMeaning(d, uiLang).toLowerCase() !== getCharMeaning(ch, uiLang).toLowerCase()
        )
      ).slice(0, 3);
      out.push({
        kind: 'c06',
        char: ch,
        options: shuffle([
          { id: ch.char_id, entry: ch, correct: true },
          ...dist.map((d) => ({ id: d.char_id, entry: d, correct: false })),
        ]),
      });

      out.push({ kind: 'trace', char: ch });
      out.push({ kind: 'blind', char: ch });
    }

    if (page.auto_confusable_check) {
      const seenPairs = new Set<string>();
      for (const ch of chars) {
        for (const p of lookupConfusables(master, ch.char_id)) {
          if (p.confusion_type === 'exact_homophone' || seenPairs.has(p.pair_id)) continue;
          const a = lookupChar(master, p.item_a_id);
          const b = lookupChar(master, p.item_b_id);
          if (!a || !b) continue;
          seenPairs.add(p.pair_id);
          const target = ch.char_id === a.char_id ? a : b;
          out.push({ kind: 'confusable', pair: p, target, choices: shuffle([a, b]) });
          if (seenPairs.size >= 4) break;
        }
        if (seenPairs.size >= 4) break;
      }
    }

    return out;
  }, [master, chars, wordLinksMap, page.auto_confusable_check, uiLang]);

  if (!master || allCharsInPage.length === 0) return null;

  const advance = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setPickedIdx(null);
    const next = stepIdx + 1;
    setStepIdx(next);
    if (next >= steps.length) {
      tracker.finish();
      const nextCompleted = completedSets.includes(safeSetIdx)
        ? completedSets
        : [...completedSets, safeSetIdx];
      setExerciseState(completedSetsKey, nextCompleted);
      if (nextCompleted.length >= charSets.length) {
        onSignal('chars_done');
      }
    }
  };

  const scheduleAutoAdvance = (ms = 900) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(advance, ms);
  };

  if (viewMode === 'list') {
    return (
      <div className="stack-md">
        <div className="row-between">
          <h2 className="zh">汉字书写</h2>
          <div className="segmented">
            <button type="button" onClick={() => setViewMode('cards')}>
              {tr(uiLang, 'Thẻ', 'Cards')}
            </button>
            <button type="button" className="active" onClick={() => setViewMode('list')}>
              {tr(uiLang, 'Danh sách', 'List')}
            </button>
          </div>
        </div>
        <div className="two-col">
          {allCharsInPage.map((ch, idx) => {
            const targetSet = Math.floor(idx / 5);
            const idxInSet = idx % 5;
            const breakdownText =
              uiLang === 'vi' ? ch.breakdown_vi : ch.breakdown_en || buildCharBreakdownEn(ch, master);
            const mnemonicText = uiLang === 'vi' ? ch.mnemonic_vi : ch.mnemonic_en;
            return (
            <div key={ch.char_id} className="card stack-xs">
              <div className="row-between" style={{ flexWrap: 'nowrap', alignItems: 'flex-start', gap: 10 }}>
                <div className="row" style={{ gap: 12, flex: 1, minWidth: 0, alignItems: 'flex-start' }}>
                  <button
                    type="button"
                    className="zh"
                    style={{ fontSize: 38, fontWeight: 800, padding: '2px 12px', flexShrink: 0 }}
                    onClick={() => {
                      speakChinese(ch.char);
                      onInspect({ type: 'char', id: ch.char_id });
                    }}
                  >
                    {ch.char}
                  </button>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 800 }}>{getCharMeaning(ch, uiLang)}</div>
                    {showPinyin && (
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ice-dark)' }}>
                        {ch.pinyin}
                      </div>
                    )}
                    {uiLang === 'vi' && ch.han_viet && (
                      <div className="muted" style={{ fontSize: 12.5 }}>
                        Hán Việt: {ch.han_viet}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className="sm primary"
                  style={{ flexShrink: 0 }}
                  onClick={() => {
                    setActiveSetIdx(targetSet);
                    setExerciseState(`${page.page_id}:set${targetSet}:stepIdx`, idxInSet * 4);
                    setStepIdxRaw(idxInSet * 4);
                    setPickedIdx(null);
                    setViewMode('cards');
                  }}
                >
                  {tr(uiLang, 'Học', 'Study')}
                </button>
              </div>
              {breakdownText && (
                <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.5 }}>
                  {breakdownText}
                </div>
              )}
              {mnemonicText && <div className="mnemonic-yellow">💡 {mnemonicText}</div>}
            </div>
            );
          })}
        </div>
      </div>
    );
  }

  const step = steps[stepIdx];
  const pct = Math.round((Math.min(stepIdx, steps.length) / Math.max(1, steps.length)) * 100);

  return (
    <div className="duo-stage">
      {charSets.length > 1 && (
        <div className="row-wrap" style={{ gap: 6, justifyContent: 'center' }}>
          {charSets.map((chunk, sIdx) => {
            const isDone = completedSets.includes(sIdx);
            const isActive = sIdx === safeSetIdx;
            return (
              <button
                key={sIdx}
                type="button"
                className={`sm ${isActive ? 'primary' : isDone ? 'jade' : ''}`}
                onClick={() => setActiveSetIdx(sIdx)}
              >
                {tr(uiLang, `Nhóm ${sIdx + 1}`, `Set ${sIdx + 1}`)} ({chunk.map((c) => c.char).join('')})
                {isDone ? ' ✓' : ''}
              </button>
            );
          })}
        </div>
      )}
      <div className="row-between">
        <div className="progress-track" style={{ flex: 1 }}>
          <div className="progress-fill jade" style={{ width: `${pct}%` }} />
        </div>
        <div className="segmented" style={{ flexShrink: 0 }}>
          <button type="button" className="active" onClick={() => setViewMode('cards')}>
            {tr(uiLang, 'Thẻ', 'Cards')}
          </button>
          <button type="button" onClick={() => setViewMode('list')}>
            {tr(uiLang, 'Danh sách', 'List')}
          </button>
        </div>
      </div>

      {!step ? (
        <div className="stack-md">
          <DeckSummaryCard
            correct={tracker.correct}
            total={Math.max(1, tracker.total)}
            elapsedSeconds={tracker.getElapsedSeconds()}
            maxStreak={tracker.maxStreak}
            onRetry={() => {
              scoredStepsRef.current.clear();
              tracker.reset();
              setStepIdx(0);
            }}
          />
          {safeSetIdx + 1 < charSets.length && (
            <button
              type="button"
              className="primary"
              style={{ width: '100%', padding: 12 }}
              onClick={() => setActiveSetIdx(safeSetIdx + 1)}
            >
              {tr(
                uiLang,
                `Sang Nhóm ${safeSetIdx + 2}/${charSets.length}`,
                `Continue to Set ${safeSetIdx + 2}/${charSets.length}`
              )}{' '}
              <ArrowRight size={15} />
            </button>
          )}
        </div>
      ) : step.kind === 'intro' ? (
        <div key={`ch-intro-${stepIdx}`} className="duo-card" style={{ textAlign: 'center' }}>
          <div className="row-between">
            <span className="pill">{tr(uiLang, 'Chữ Hán mới', 'New Character')}</span>
            <button
              type="button"
              className="ghost icon-only"
              onClick={() => speakChinese(step.char.char)}
              aria-label={tr(uiLang, 'Nghe', 'Listen')}
            >
              <Volume2 size={16} />
            </button>
          </div>

          <div
            className="zh"
            style={{ fontSize: 88, fontWeight: 800, lineHeight: 1.1, cursor: 'pointer' }}
            onClick={() => speakChinese(step.char.char)}
          >
            {step.char.char}
          </div>

          <div className="stack-xs">
            <div style={{ fontSize: 19, fontWeight: 800 }}>{getCharMeaning(step.char, uiLang)}</div>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--ice-dark)' }}>
              {step.char.pinyin}
            </div>
            {uiLang === 'vi' && step.char.han_viet && (
              <div className="muted" style={{ fontSize: 13, fontWeight: 700 }}>
                Hán Việt: {step.char.han_viet}
              </div>
            )}
          </div>

          {uiLang === 'vi' ? (
            <>
              {step.char.breakdown_vi && (
                <div className="muted" style={{ fontSize: 13.5, lineHeight: 1.5 }}>
                  {step.char.breakdown_vi}
                </div>
              )}
              {step.char.mnemonic_vi && <div className="mnemonic-yellow">💡 {step.char.mnemonic_vi}</div>}
            </>
          ) : (
            <>
              {(step.char.breakdown_en || buildCharBreakdownEn(step.char, master)) && (
                <div className="muted" style={{ fontSize: 13.5, lineHeight: 1.5 }}>
                  {step.char.breakdown_en || buildCharBreakdownEn(step.char, master)}
                </div>
              )}
              {step.char.mnemonic_en && <div className="mnemonic-yellow">💡 {step.char.mnemonic_en}</div>}
            </>
          )}

          {step.words.length > 0 && (
            <div className="row-wrap" style={{ justifyContent: 'center', gap: 7 }}>
              {step.words.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  className="sm"
                  onClick={() => {
                    speakChinese(w.word);
                    onInspect({ type: 'vocab', id: w.id });
                  }}
                >
                  <span className="zh" style={{ fontSize: 16 }}>{w.word}</span>
                  <span className="muted">{w.meaning}</span>
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            className="primary"
            style={{ width: '100%', padding: 12 }}
            onClick={() => {
              markMastery({
                itemId: step.char.char_id,
                kind: 'character',
                glyph: step.char.char,
                pinyin: step.char.pinyin,
                meaning: getCharMeaning(step.char, uiLang),
                lessonId,
                outcome: 'encounter',
              });
              advance();
            }}
          >
            {tr(uiLang, 'Tiếp tục', 'Continue')} <ArrowRight size={15} />
          </button>
        </div>
      ) : step.kind === 'c06' ? (
        <div key={`ch-c06-${stepIdx}`} className="duo-card">
          <div className="row-between">
            <span className="eyebrow">{tr(uiLang, 'Chọn nghĩa đúng', 'Choose the right meaning')}</span>
            <button type="button" className="ghost icon-only" onClick={() => speakChinese(step.char.char)}>
              <Volume2 size={15} />
            </button>
          </div>
          <div className="zh" style={{ fontSize: 74, fontWeight: 800, textAlign: 'center', lineHeight: 1.1 }}>
            {step.char.char}
          </div>
          <div className="options-col">
            {step.options.map((opt, i) => {
              const cls =
                pickedIdx === null ? '' : opt.correct ? 'correct' : pickedIdx === i ? 'incorrect' : '';
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`option-card ${cls}`}
                  disabled={pickedIdx !== null}
                  onClick={() => {
                    setPickedIdx(i);
                    recordStepOnce(stepIdx, opt.correct);
                    if (opt.correct) {
                      playCorrect();
                      scheduleAutoAdvance();
                    } else {
                      playWrong();
                    }
                    speakChinese(step.char.char);
                    logAttempt({
                      skill: 'characters',
                      exType: 'C06',
                      lessonId,
                      itemId: step.char.char_id,
                      correct: opt.correct,
                    });
                    markMastery({
                      itemId: step.char.char_id,
                      kind: 'character',
                      glyph: step.char.char,
                      pinyin: step.char.pinyin,
                      meaning: getCharMeaning(step.char, uiLang),
                      lessonId,
                      outcome: opt.correct ? 'pass' : 'wrong',
                    });
                  }}
                >
                  <div style={{ fontWeight: 800 }}>{getCharMeaning(opt.entry, uiLang)}</div>
                  {pickedIdx !== null && showPinyin && opt.entry.pinyin && (
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ice-dark)' }}>
                      {opt.entry.pinyin}
                    </div>
                  )}
                  {pickedIdx !== null && uiLang === 'vi' && opt.entry.han_viet && (
                    <div className="muted" style={{ fontSize: 12 }}>
                      Hán Việt: {opt.entry.han_viet}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
          {pickedIdx !== null && !step.options[pickedIdx].correct && (
            <div className="row" style={{ gap: 8 }}>
              <button type="button" style={{ flex: 1 }} onClick={() => setPickedIdx(null)}>
                {tr(uiLang, 'Thử lại', 'Try again')}
              </button>
              <button type="button" className="primary" style={{ flex: 1 }} onClick={advance}>
                {tr(uiLang, 'Tiếp tục', 'Continue')} <ArrowRight size={15} />
              </button>
            </div>
          )}
        </div>
      ) : step.kind === 'trace' || step.kind === 'blind' ? (
        <div key={`ch-w-${stepIdx}`} className="duo-card" style={{ alignItems: 'center' }}>
          <div className="row-between" style={{ width: '100%' }}>
            <span className="pill">
              {step.kind === 'trace'
                ? tr(uiLang, 'Tập tô bút thuận', 'Stroke Order Trace')
                : tr(uiLang, 'Viết từ trí nhớ', 'Write from Memory')}
            </span>
            <button
              type="button"
              className="ghost sm"
              onClick={() => {
                recordStepOnce(stepIdx, false);
                markMastery({
                  itemId: step.char.char_id,
                  kind: 'character',
                  glyph: step.char.char,
                  pinyin: step.char.pinyin,
                  meaning: getCharMeaning(step.char, uiLang),
                  lessonId,
                  outcome: 'wrong',
                  enrollInReview: true,
                });
                advance();
              }}
            >
              {tr(uiLang, 'Bỏ qua', 'Skip')}
            </button>
          </div>

          <HanziWriterBox
            key={`${step.kind}-${step.char.char_id}`}
            character={step.char.char}
            mode={step.kind}
            size={210}
            meaning={getCharMeaning(step.char, uiLang)}
            pinyin={step.char.pinyin}
            hanViet={uiLang === 'vi' ? step.char.han_viet : undefined}
            showPinyin={showPinyin}
            mnemonic={
              uiLang === 'vi'
                ? step.char.mnemonic_vi
                : step.char.mnemonic_en || buildCharBreakdownEn(step.char, master)
            }
            onComplete={({ correct, usedHint }) => {
              recordStepOnce(stepIdx, correct);
              logAttempt({
                skill: 'characters',
                exType: step.kind === 'trace' ? 'C_TRACE' : 'C_WRITE_BLIND',
                lessonId,
                itemId: step.char.char_id,
                correct,
              });
              markMastery({
                itemId: step.char.char_id,
                kind: 'character',
                glyph: step.char.char,
                pinyin: step.char.pinyin,
                meaning: getCharMeaning(step.char, uiLang),
                lessonId,
                outcome: !correct ? 'wrong' : usedHint ? 'close' : 'pass',
              });
              if (correct) scheduleAutoAdvance(950);
            }}
          />
        </div>
      ) : (
        <div key={`ch-cf-${stepIdx}`} className="duo-card">
          <div className="row-between">
            <span className="pill pill-rev">
              {tr(uiLang, 'Phân biệt chữ dễ nhầm', 'Confusable Characters')}
            </span>
            <button type="button" className="ghost icon-only" onClick={() => speakChinese(step.target.char)}>
              <Volume2 size={15} />
            </button>
          </div>
          <div style={{ textAlign: 'center', fontWeight: 800, fontSize: 17 }}>
            {tr(uiLang, 'Chọn chữ có nghĩa:', 'Choose the character meaning:')}{' '}
            &ldquo;{getCharMeaning(step.target, uiLang)}&rdquo;
          </div>
          <div className="options-grid">
            {step.choices.map((ch, i) => {
              const isTarget = ch.char_id === step.target.char_id;
              const cls =
                pickedIdx === null ? '' : isTarget ? 'correct' : pickedIdx === i ? 'incorrect' : '';
              return (
                <button
                  key={ch.char_id}
                  type="button"
                  className={`option-card ${cls}`}
                  disabled={pickedIdx !== null}
                  onClick={() => {
                    setPickedIdx(i);
                    recordStepOnce(stepIdx, isTarget);
                    if (isTarget) {
                      playCorrect();
                      resolveConfusable([step.pair.item_a_id, step.pair.item_b_id].sort().join(':'));
                      scheduleAutoAdvance(1100);
                    } else {
                      playWrong();
                      logConfusableMiss({
                        itemAId: step.pair.item_a_id,
                        itemBId: step.pair.item_b_id,
                        itemA: step.pair.item_a,
                        itemB: step.pair.item_b,
                        noteVi: step.pair.note_vi,
                      });
                    }
                    logAttempt({
                      skill: 'characters',
                      exType: 'auto_confusable_check',
                      lessonId,
                      itemId: step.pair.pair_id,
                      correct: isTarget,
                    });
                    markMastery({
                      itemId: step.target.char_id,
                      kind: 'character',
                      glyph: step.target.char,
                      pinyin: step.target.pinyin,
                      meaning: getCharMeaning(step.target, uiLang),
                      lessonId,
                      outcome: isTarget ? 'pass' : 'wrong',
                      enrollInReview: !isTarget,
                    });
                  }}
                >
                  <span className="zh" style={{ fontSize: 52 }}>{ch.char}</span>
                  {pickedIdx !== null && (
                    <>
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ice-dark)' }}>
                        {ch.pinyin}
                      </span>
                      <span className="muted" style={{ fontSize: 12 }}>{getCharMeaning(ch, uiLang)}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
          {pickedIdx !== null && (
            <>
              {uiLang === 'vi' && <div className="mnemonic-yellow">{step.pair.note_vi}</div>}
              {step.choices[pickedIdx].char_id !== step.target.char_id && (
                <div className="row" style={{ gap: 8 }}>
                  <button type="button" style={{ flex: 1 }} onClick={() => setPickedIdx(null)}>
                    {tr(uiLang, 'Thử lại', 'Try again')}
                  </button>
                  <button type="button" className="primary" style={{ flex: 1 }} onClick={advance}>
                    {tr(uiLang, 'Tiếp tục', 'Continue')} <ArrowRight size={15} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** 4.3: Sentence Writing (造句) — Unified Mixed Duolingo Deck (Words + Sentences Interleaved!) */
type SentenceMixCard =
  | { kind: 'word'; vocab: VocabEntry; mnemonics: string[] }
  | { kind: 'sentence'; prompt: { vi: string; en?: string; answer_zh: string } };

export function SentenceWritingView({
  page,
  lessonId,
  onSignal,
}: {
  page: SentenceWritingPage;
  lessonId: string;
  onSignal: (signal: string) => void;
}) {
  const { master, snapshot, setExerciseState, showPinyin, logAttempt, markMastery, uiLang } = useLearner();
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');
  const [seed, setSeed] = useState(0);
  const idxKey = `${page.page_id}:idx`;
  const [idx, setIdxRaw] = useState<number>(() => {
    const saved = snapshot.exerciseState[idxKey];
    return typeof saved === 'number' && saved >= 0 ? saved : 0;
  });
  const setIdx = (val: number | ((prev: number) => number)) => {
    const next = typeof val === 'function' ? val(idx) : val;
    setIdxRaw(next);
    setExerciseState(idxKey, next);
  };
  const [listWordIdx, setListWordIdx] = useState(0);
  const timerRef = useRef<number | null>(null);
  const tracker = useDeckTracker();
  const scoredStepsRef = useRef<Set<number>>(new Set());

  const recordStepOnce = (idxKey: number, ok: boolean) => {
    if (scoredStepsRef.current.has(idxKey)) return;
    scoredStepsRef.current.add(idxKey);
    tracker.record(ok);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const words = useMemo(
    () =>
      master
        ? page.word_blind_write_ids
            .map((id) => lookupVocab(master, id))
            .filter((v): v is VocabEntry => Boolean(v))
        : [],
    [master, page.word_blind_write_ids]
  );

  const deck: SentenceMixCard[] = useMemo(() => {
    if (!master) return [];
    const wordCards: SentenceMixCard[] = words.map((v) => {
      const mns = [...v.word]
        .map((g) => {
          const ce = lookupCharByGlyph(master, g);
          if (!ce) return undefined;
          return uiLang === 'vi'
            ? ce.mnemonic_vi
            : ce.mnemonic_en || buildCharBreakdownEn(ce, master);
        })
        .filter((x): x is string => Boolean(x));
      return { kind: 'word', vocab: v, mnemonics: mns };
    });
    const sentCards: SentenceMixCard[] = (page.sentence_prompts ?? []).map((p) => ({
      kind: 'sentence',
      prompt: p,
    }));
    return shuffle([...wordCards, ...sentCards]);
  }, [master, words, page.sentence_prompts, seed, uiLang]);

  const hasUnscramble = Boolean(page.unscramble_items && page.unscramble_items.length > 0);
  const [stageTab, setStageTab] = useState<'unscramble' | 'write'>(hasUnscramble ? 'unscramble' : 'write');

  if (!master) return null;

  if (hasUnscramble && stageTab === 'unscramble') {
    return (
      <div className="stack-lg">
        <div className="row-between">
          <div className="segmented">
            <button type="button" className="active" onClick={() => setStageTab('unscramble')}>
              {tr(uiLang, 'Bước 1: Xếp từ thành câu', 'Step 1: Unscramble')}
            </button>
            <button type="button" onClick={() => setStageTab('write')}>
              {tr(uiLang, 'Bước 2: Viết từ & câu', 'Step 2: Write')}
            </button>
          </div>
          <button type="button" className="primary sm" onClick={() => setStageTab('write')}>
            {tr(uiLang, 'Sang Bước 2', 'Go to Step 2')} <ArrowRight size={14} />
          </button>
        </div>

        <SentenceUnscrambleDeck
          items={page.unscramble_items!}
          storageKey={`${page.page_id}:step1_unscr`}
          lessonId={lessonId}
          title={tr(uiLang, 'Bước 1: Xếp từ thành câu', 'Step 1: Unscramble Sentences')}
          onAllCompleted={() => onSignal('sentence_done')}
        />
      </div>
    );
  }

  const advance = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const next = idx + 1;
    setIdx(next);
    if (next >= deck.length) {
      tracker.finish();
      onSignal('sentence_done');
    }
  };

  if (viewMode === 'list') {
    const curW = words[Math.min(listWordIdx, Math.max(0, words.length - 1))];
    return (
      <div className="stack-lg">
        <div className="row-between">
          <h2 className="zh">造句</h2>
          <div className="segmented">
            <button type="button" onClick={() => setViewMode('cards')}>
              {tr(uiLang, 'Thẻ trộn', 'Mixed Cards')}
            </button>
            <button type="button" className="active" onClick={() => setViewMode('list')}>
              {tr(uiLang, 'Danh sách', 'List')}
            </button>
          </div>
        </div>

        {curW && (
          <section className="card stack-md">
            <div className="row-between">
              <h3>{tr(uiLang, 'Viết từ từ trí nhớ', 'Write Words from Memory')}</h3>
              <div className="row-wrap" style={{ gap: 5 }}>
                {words.map((w, i) => (
                  <button
                    key={w.word_group_id}
                    type="button"
                    className={`sm ${i === listWordIdx ? 'primary' : ''}`}
                    onClick={() => setListWordIdx(i)}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
            </div>
            <WordBlindWriter
              key={curW.word_group_id}
              word={curW.word}
              meaning={getVocabMeaning(curW, uiLang)}
              pinyin={curW.pinyin}
              hanViet={uiLang === 'vi' ? curW.han_viet : undefined}
              showPinyin={showPinyin}
              onComplete={(ok) => {
                logAttempt({ skill: 'characters', exType: 'W_WRITE_BLIND', lessonId, itemId: curW.word_group_id, correct: ok });
                markMastery({
                  itemId: curW.word_group_id,
                  kind: 'vocab',
                  glyph: curW.word,
                  pinyin: curW.pinyin,
                  meaning: getVocabMeaning(curW, uiLang),
                  lessonId,
                  outcome: ok ? 'pass' : 'wrong',
                  enrollInReview: !ok,
                });
              }}
            />
          </section>
        )}

        {page.sentence_prompts?.length > 0 && (
          <SentenceTranslationDeck
            prompts={page.sentence_prompts}
            onResult={(ansZh, ok) => {
              logAttempt({ skill: 'grammar', exType: 'sentence_writing', lessonId, itemId: ansZh, correct: ok });
              if (!ok) {
                const found = page.sentence_prompts.find((p) => p.answer_zh === ansZh);
                markMastery({
                  itemId: `sent_${lessonId}_${ansZh}`,
                  kind: 'sentence',
                  glyph: ansZh,
                  meaning: found ? pickText(uiLang, found.vi, found.en) : tr(uiLang, 'Dịch câu tiếng Trung', 'Translate Chinese sentence'),
                  lessonId,
                  outcome: 'wrong',
                  enrollInReview: true,
                });
              }
            }}
          />
        )}
      </div>
    );
  }

  const card = deck[idx];
  const pct = Math.round((Math.min(idx, deck.length) / Math.max(1, deck.length)) * 100);

  return (
    <div className="duo-stage" style={{ maxWidth: 620 }}>
      <div className="row-between">
        {hasUnscramble && (
          <div className="segmented" style={{ flexShrink: 0 }}>
            <button type="button" onClick={() => setStageTab('unscramble')}>
              {tr(uiLang, 'Bước 1: Xếp câu', 'Step 1: Unscramble')}
            </button>
            <button type="button" className="active" onClick={() => setStageTab('write')}>
              {tr(uiLang, 'Bước 2: Viết', 'Step 2: Write')}
            </button>
          </div>
        )}
        <div className="progress-track" style={{ flex: 1 }}>
          <div className="progress-fill jade" style={{ width: `${pct}%` }} />
        </div>
        <div className="row" style={{ gap: 6, flexShrink: 0 }}>
          <button
            type="button"
            className="ghost icon-only"
            title={tr(uiLang, 'Trộn ngẫu nhiên', 'Shuffle deck')}
            aria-label={tr(uiLang, 'Trộn ngẫu nhiên', 'Shuffle deck')}
            onClick={() => {
              scoredStepsRef.current.clear();
              tracker.reset();
              setSeed((s) => s + 1);
              setIdx(0);
            }}
          >
            <Shuffle size={14} />
          </button>
          <div className="segmented">
            <button type="button" className="active" onClick={() => setViewMode('cards')}>
              {tr(uiLang, 'Thẻ trộn', 'Mixed Cards')}
            </button>
            <button type="button" onClick={() => setViewMode('list')}>
              {tr(uiLang, 'Danh sách', 'List')}
            </button>
          </div>
        </div>
      </div>

      {!card ? (
        <DeckSummaryCard
          correct={tracker.correct}
          total={Math.max(1, tracker.total)}
          elapsedSeconds={tracker.getElapsedSeconds()}
          maxStreak={tracker.maxStreak}
          onRetry={() => {
            scoredStepsRef.current.clear();
            tracker.reset();
            setIdx(0);
          }}
          onShuffle={() => {
            scoredStepsRef.current.clear();
            tracker.reset();
            setSeed((s) => s + 1);
            setIdx(0);
          }}
        />
      ) : card.kind === 'word' ? (
        <div key={`sw-w-${idx}-${card.vocab.word_group_id}`} className="duo-card">
          <div className="row-between">
            <span className="pill">{tr(uiLang, 'Viết từ từ trí nhớ', 'Write Word from Memory')}</span>
            <button
              type="button"
              className="ghost sm"
              onClick={() => {
                recordStepOnce(idx, false);
                markMastery({
                  itemId: card.vocab.word_group_id,
                  kind: 'vocab',
                  glyph: card.vocab.word,
                  pinyin: card.vocab.pinyin,
                  meaning: getVocabMeaning(card.vocab, uiLang),
                  lessonId,
                  outcome: 'wrong',
                  enrollInReview: true,
                });
                advance();
              }}
            >
              {tr(uiLang, 'Bỏ qua', 'Skip')}
            </button>
          </div>
          <WordBlindWriter
            word={card.vocab.word}
            meaning={getVocabMeaning(card.vocab, uiLang)}
            pinyin={card.vocab.pinyin}
            hanViet={uiLang === 'vi' ? card.vocab.han_viet : undefined}
            mnemonics={card.mnemonics}
            showPinyin={showPinyin}
            onComplete={(ok) => {
              recordStepOnce(idx, ok);
              logAttempt({
                skill: 'characters',
                exType: 'W_WRITE_BLIND',
                lessonId,
                itemId: card.vocab.word_group_id,
                correct: ok,
              });
              markMastery({
                itemId: card.vocab.word_group_id,
                kind: 'vocab',
                glyph: card.vocab.word,
                pinyin: card.vocab.pinyin,
                meaning: getVocabMeaning(card.vocab, uiLang),
                lessonId,
                outcome: ok ? 'pass' : 'wrong',
              });
              if (ok) {
                timerRef.current = window.setTimeout(advance, 950);
              }
            }}
          />
        </div>
      ) : (
        <div key={`sw-s-${idx}`} className="duo-card">
          <SingleSentenceCard
            prompt={card.prompt}
            onComplete={(ok) => {
              recordStepOnce(idx, ok);
              logAttempt({
                skill: 'grammar',
                exType: 'sentence_writing',
                lessonId,
                itemId: card.prompt.answer_zh,
                correct: ok,
              });
              if (!ok) {
                markMastery({
                  itemId: `sent_${lessonId}_${card.prompt.answer_zh}`,
                  kind: 'sentence',
                  glyph: card.prompt.answer_zh,
                  meaning: pickText(uiLang, card.prompt.vi, card.prompt.en),
                  lessonId,
                  outcome: 'wrong',
                  enrollInReview: true,
                });
              }
              if (ok) {
                timerRef.current = window.setTimeout(advance, 1000);
              }
            }}
          />
        </div>
      )}
    </div>
  );
}
