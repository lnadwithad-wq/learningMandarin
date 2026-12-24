import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, ChevronDown, ChevronUp, Eye, Mic, RotateCcw, Volume2 } from 'lucide-react';
import type {
  Hsk2WritingPracticePage,
  Hsk3WritingPracticePage,
  NarrativeLessonPage,
  WordBankPage,
  WordExpansionPage,
} from '../../types/hsk';
import { useLearner } from '../../context/LearnerContext';
import { getVocabMeaning, lookupCharByGlyph, lookupVocab } from '../../data/hskLoader';
import { AudioTrackPlayer } from '../AudioTrackPlayer';
import { FreezeDragCloze } from '../exercises/FreezeDragCloze';
import { RadicalAssemblyExercise } from '../exercises/RadicalAssemblyExercise';
import { BearLoadingBar } from '../BearLoadingBar';
import { speakChinese } from '../../utils/audioEngine';
import { playCorrect, playPop, playWrong } from '../../utils/soundEngine';
import type { SentenceGradeResult } from '../../utils/aiGrader';
import { pickText, tr } from '../../utils/i18n';
import type { InspectorTarget } from '../TokenInspectorDrawer';

function parseChoice(raw: string): { key: string; text: string } {
  const m = String(raw).trim().match(/^([A-F])[.、\s]+(.+)$/i);
  if (m) return { key: m[1].toUpperCase(), text: m[2].trim() };
  return { key: String(raw).trim(), text: '' };
}

function normalizeZh(s: string): string {
  return s.replace(/[\s，。！？,.!?;；：:、\-—""''（）()]/g, '').trim();
}

/** Narrative Lesson (HSK 2 & 3 Text 4 — Sticky Progress + Pre-Listening + Vocab Tokens + Grammar Points) */
export function NarrativeLessonView({
  page,
  lessonId,
  onInspect,
  onSignal,
}: {
  page: NarrativeLessonPage;
  lessonId: string;
  onInspect: (target: InspectorTarget) => void;
  onSignal: (signal: string) => void;
}) {
  const { master, snapshot, showPinyin, logAttempt, markMastery, setExerciseState, uiLang } = useLearner();
  const preKey = `${page.page_id}:pre`;
  const tfKey = `${page.page_id}:tf`;
  const mcqKey = `${page.page_id}:mcq`;
  const gpKey = `${page.page_id}:gp_prac`;

  const preAnswers = (snapshot.exerciseState[preKey] as Record<string, string> | undefined) ?? {};
  const tfAnswers = (snapshot.exerciseState[tfKey] as Record<number, boolean> | undefined) ?? {};
  const mcqAnswers = (snapshot.exerciseState[mcqKey] as Record<number, string> | undefined) ?? {};
  const gpState = (snapshot.exerciseState[gpKey] as
    | { drafts: Record<string, string>; checked: Record<string, 'ok' | 'err'> }
    | undefined) ?? { drafts: {}, checked: {} };

  const [showTranslation, setShowTranslation] = useState(false);
  const [openGrammar, setOpenGrammar] = useState<Record<string, boolean>>({});
  const [listeningPrKey, setListeningPrKey] = useState<string | null>(null);

  if (!master) return null;

  const newVocab = (page.new_vocab_ids ?? [])
    .map((id) => lookupVocab(master, id))
    .filter((v): v is NonNullable<typeof v> => Boolean(v));

  const startPracticeMic = (pk: string) => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = 'zh-CN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListeningPrKey(pk);
    rec.onresult = (ev: any) => {
      const text = ev.results?.[0]?.[0]?.transcript || '';
      if (text) {
        setExerciseState(gpKey, {
          drafts: { ...gpState.drafts, [pk]: text },
          checked: gpState.checked,
        });
      }
      setListeningPrKey(null);
    };
    rec.onerror = () => setListeningPrKey(null);
    rec.onend = () => setListeningPrKey(null);
    try {
      rec.start();
    } catch {
      setListeningPrKey(null);
    }
  };

  return (
    <div className="stack-lg">
      {page.scene && (
        <section className="card stack-xs">
          <div className="eyebrow">{tr(uiLang, 'Bối cảnh', 'Scene')}</div>
          <div className="zh" style={{ fontSize: 17, fontWeight: 700 }}>
            {page.scene.zh}
          </div>
          {pickText(uiLang, page.scene.vi, page.scene.en) && (
            <div className="muted" style={{ fontSize: 14 }}>
              {pickText(uiLang, page.scene.vi, page.scene.en)}
            </div>
          )}
        </section>
      )}

      {page.pre_listening && page.pre_listening.length > 0 && (
        <section className="card stack-md">
          <h3>{tr(uiLang, 'Nghe & trả lời câu hỏi', 'Listen & Answer')}</h3>
          {page.audio_dialogue && (
            <AudioTrackPlayer
              src={page.audio_dialogue}
              fallbackText={page.paragraph.zh}
              compact
              onPlayed={() => onSignal('audio_dialogue')}
            />
          )}
          <div className="stack-sm">
            {page.pre_listening.map((q, idx) => {
              const picked = preAnswers[q.id];
              return (
                <div key={q.id} className="card-flat stack-sm">
                  <div className="zh" style={{ fontSize: 16.5, fontWeight: 700 }}>
                    {idx + 1}. {q.question_zh}
                  </div>
                  <div className="row-wrap" style={{ gap: 8 }}>
                    {q.options.map((opt) => {
                      const isRight = q.answer ? opt.key === q.answer : false;
                      const isPicked = picked === opt.key;
                      const cls = !picked
                        ? ''
                        : q.answer
                        ? isRight
                          ? 'jade'
                          : isPicked
                          ? 'pink'
                          : ''
                        : isPicked
                        ? 'primary'
                        : '';
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          className={`sm ${cls}`}
                          disabled={Boolean(picked)}
                          onClick={() => {
                            setExerciseState(preKey, { ...preAnswers, [q.id]: opt.key });
                            const ok = q.answer ? isRight : true;
                            if (ok) playCorrect();
                            else playWrong();
                            logAttempt({
                              skill: 'listening',
                              exType: 'pre_listening',
                              lessonId,
                              itemId: q.id,
                              correct: ok,
                            });
                            onSignal('done');
                          }}
                        >
                          <strong>{opt.key}.</strong>{' '}
                          <span className="zh">{opt.zh || opt.key}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {page.pre_listening_tf && page.pre_listening_tf.length > 0 && (
        <section className="card stack-md">
          <h3>{tr(uiLang, 'Nghe & phán đoán Đúng / Sai', 'Listen: True or False')}</h3>
          {page.audio_dialogue && (
            <AudioTrackPlayer
              src={page.audio_dialogue}
              fallbackText={page.paragraph.zh}
              compact
              onPlayed={() => onSignal('audio_dialogue')}
            />
          )}
          <div className="stack-sm">
            {page.pre_listening_tf.map((item, idx) => {
              const picked = tfAnswers[idx];
              const answered = picked !== undefined;
              const isRight = answered && picked === item.answer;
              return (
                <div
                  key={idx}
                  className="card-flat row-between"
                  style={{
                    background: !answered
                      ? undefined
                      : isRight
                      ? 'var(--word-soft)'
                      : 'var(--rev-soft)',
                  }}
                >
                  <div className="zh" style={{ fontSize: 16, fontWeight: 700, flex: 1 }}>
                    {idx + 1}. {item.statement}
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    {[true, false].map((val) => (
                      <button
                        key={String(val)}
                        type="button"
                        className={`sm ${
                          answered
                            ? val === item.answer
                              ? 'jade'
                              : picked === val
                              ? 'pink'
                              : ''
                            : ''
                        }`}
                        disabled={answered}
                        onClick={() => {
                          setExerciseState(tfKey, { ...tfAnswers, [idx]: val });
                          const ok = val === item.answer;
                          if (ok) playCorrect();
                          else playWrong();
                          logAttempt({
                            skill: 'listening',
                            exType: 'pre_listening',
                            lessonId,
                            itemId: `${page.page_id}_tf_${idx}`,
                            correct: ok,
                          });
                        }}
                      >
                        {val ? tr(uiLang, '✓ Đúng', '✓ True') : tr(uiLang, '✕ Sai', '✕ False')}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="card stack-md">
        <div className="row-between">
          <h3 className="zh">课文</h3>
          {(page.paragraph.vi || page.paragraph.en) && (
            <button
              type="button"
              className="sm"
              onClick={() => setShowTranslation((v) => !v)}
            >
              <Eye size={14} />{' '}
              {showTranslation
                ? tr(uiLang, 'Ẩn dịch', 'Hide translation')
                : tr(uiLang, 'Xem dịch', 'Show translation')}
            </button>
          )}
        </div>

        {page.audio_dialogue && (
          <AudioTrackPlayer
            src={page.audio_dialogue}
            fallbackText={page.paragraph.zh}
            onPlayed={() => onSignal('audio_dialogue')}
          />
        )}

        {showPinyin && !page.paragraph.pinyin?.trim() && (
          <div className="hsk3-no-pinyin-note">
            {tr(uiLang, 'HSK 3 rồi, đọc chữ hoặc nghe đi!', "It's HSK 3 — read the characters or listen!")}
          </div>
        )}

        <div className="zh" style={{ fontSize: 20, lineHeight: 1.9, fontWeight: 600 }}>
          {page.paragraph.tokens && page.paragraph.tokens.length > 0
            ? page.paragraph.tokens.map((tok, idx) => {
                if (tok.punct) return <span key={idx}>{tok.text}</span>;
                if (tok.ref_id) {
                  return (
                    <button
                      key={idx}
                      type="button"
                      className="token-btn"
                      onClick={() => {
                        speakChinese(tok.text);
                        const v = lookupVocab(master, tok.ref_id);
                        if (v) {
                          markMastery({
                            itemId: v.word_group_id,
                            kind: 'vocab',
                            glyph: v.word,
                            pinyin: v.pinyin,
                            meaning: getVocabMeaning(v, uiLang),
                            lessonId,
                            outcome: 'encounter',
                          });
                        }
                        onInspect({ type: 'vocab', id: tok.ref_id!, fallbackText: tok.text });
                      }}
                    >
                      {tok.text}
                    </button>
                  );
                }
                if (tok.char_id) {
                  return (
                    <button
                      key={idx}
                      type="button"
                      className="token-btn"
                      onClick={() => {
                        speakChinese(tok.text);
                        onInspect({ type: 'char', id: tok.char_id! });
                      }}
                    >
                      {tok.text}
                    </button>
                  );
                }
                return <span key={idx}>{tok.text}</span>;
              })
            : [...page.paragraph.zh].map((ch, idx) => {
                const isHanzi = /[\u4e00-\u9fff]/.test(ch);
                if (!isHanzi) return <span key={idx}>{ch}</span>;
                const charEntry = lookupCharByGlyph(master, ch);
                return (
                  <button
                    key={idx}
                    type="button"
                    className="token-btn"
                    onClick={() => {
                      if (charEntry) onInspect({ type: 'char', id: charEntry.char_id });
                      else speakChinese(ch);
                    }}
                  >
                    {ch}
                  </button>
                );
              })}
        </div>

        {showPinyin && page.paragraph.pinyin && (
          <div style={{ fontSize: 14.5, color: 'var(--ice-dark)', fontWeight: 600 }}>
            {page.paragraph.pinyin}
          </div>
        )}

        {showTranslation && pickText(uiLang, page.paragraph.vi, page.paragraph.en) && (
          <div className="card-flat muted" style={{ fontSize: 14 }}>
            {pickText(uiLang, page.paragraph.vi, page.paragraph.en)}
          </div>
        )}
      </section>

      {newVocab.length > 0 && (
        <section className="card stack-md">
          <div className="row-between">
            <h3 className="zh">生词</h3>
            {page.audio_vocab && (
              <AudioTrackPlayer
                src={page.audio_vocab}
                compact
                onPlayed={() => onSignal('audio_vocab')}
              />
            )}
          </div>
          <div className="two-col">
            {newVocab.map((v) => (
              <div
                key={v.word_group_id}
                className="card-flat row-between"
                style={{ cursor: 'pointer' }}
                onClick={() => onInspect({ type: 'vocab', id: v.word_group_id })}
              >
                <div>
                  <div className="zh" style={{ fontSize: 19, fontWeight: 800 }}>
                    {v.word}
                  </div>
                  {showPinyin && (
                    <div style={{ fontSize: 12.5, color: 'var(--ice-dark)', fontWeight: 700 }}>
                      {v.pinyin}
                    </div>
                  )}
                  <div className="muted" style={{ fontSize: 13 }}>
                    {getVocabMeaning(v, uiLang)}
                  </div>
                </div>
                <button
                  type="button"
                  className="ghost icon-only"
                  onClick={(e) => {
                    e.stopPropagation();
                    speakChinese(v.word);
                  }}
                  aria-label="Nghe"
                >
                  <Volume2 size={15} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {page.post_reading_mcq && page.post_reading_mcq.length > 0 && (
        <section className="card stack-md">
          <h3>{tr(uiLang, 'Kiểm tra đọc hiểu', 'Reading Comprehension')}</h3>
          <div className="stack-sm">
            {page.post_reading_mcq.map((q, idx) => {
              const picked = mcqAnswers[idx];
              return (
                <div key={idx} className="card-flat stack-sm">
                  <div className="zh" style={{ fontSize: 16.5, fontWeight: 700 }}>
                    {idx + 1}. {q.q}
                  </div>
                  <div className="row-wrap" style={{ gap: 8 }}>
                    {q.options.map((rawOpt) => {
                      const opt = parseChoice(rawOpt);
                      const isRight = opt.key === q.answer;
                      const isPicked = picked === opt.key;
                      const cls = !picked ? '' : isRight ? 'jade' : isPicked ? 'pink' : '';
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          className={`sm ${cls}`}
                          disabled={Boolean(picked)}
                          onClick={() => {
                            setExerciseState(mcqKey, { ...mcqAnswers, [idx]: opt.key });
                            if (isRight) playCorrect();
                            else playWrong();
                            logAttempt({
                              skill: 'reading',
                              exType: 'post_reading',
                              lessonId,
                              itemId: `${page.page_id}_mcq_${idx}`,
                              correct: isRight,
                            });
                            onSignal('done');
                          }}
                        >
                          <strong>{opt.key}.</strong>{' '}
                          <span className="zh">{opt.text || rawOpt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {page.grammar_points && page.grammar_points.length > 0 && (
        <section className="card stack-md">
          <h3>{tr(uiLang, 'Ngữ pháp', 'Grammar')}</h3>
          {page.grammar_points.map((gp, gIdx) => {
            const gKey = gp.grammar_id || `${page.page_id}_gp_${gIdx}`;
            const isOpen = openGrammar[gKey] ?? true;
            return (
              <div key={gKey} className="grammar-card stack-sm">
                <div
                  className="row-between"
                  style={{ cursor: 'pointer' }}
                  onClick={() => setOpenGrammar((p) => ({ ...p, [gKey]: !isOpen }))}
                >
                  <div>
                    <div className="zh" style={{ fontWeight: 800, fontSize: 17, color: 'var(--ink-deep)' }}>
                      {gp.title_zh}
                    </div>
                    {pickText(uiLang, gp.title_vi, gp.title_en) && (
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ice-dark)', marginTop: 1 }}>
                        {pickText(uiLang, gp.title_vi, gp.title_en)}
                      </div>
                    )}
                  </div>
                  {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </div>

                {isOpen && (
                  <div className="stack-sm" style={{ paddingTop: 4 }}>
                    {pickText(uiLang, gp.explanation_vi, gp.explanation_en) && (
                      <div className="grammar-explain-box">
                        <p style={{ fontSize: 14.2, lineHeight: 1.65, margin: 0 }}>
                          {pickText(uiLang, gp.explanation_vi, gp.explanation_en)}
                        </p>
                      </div>
                    )}
                    {gp.read_aloud && gp.read_aloud.length > 0 && (
                      <div className="stack-xs">
                        {gp.read_aloud.map((ex, i) => (
                          <div key={i} className="grammar-example-row">
                            <div>
                              <div className="zh" style={{ fontSize: 17, fontWeight: 700 }}>
                                {ex.zh}
                              </div>
                              {showPinyin && ex.pinyin && (
                                <div style={{ fontSize: 12.5, color: 'var(--ice-dark)', fontWeight: 700 }}>
                                  {ex.pinyin}
                                </div>
                              )}
                              {pickText(uiLang, ex.vi, ex.en) && (
                                <div className="muted" style={{ fontSize: 13 }}>
                                  {pickText(uiLang, ex.vi, ex.en)}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              className="ghost icon-only"
                              onClick={() => speakChinese(ex.zh)}
                              aria-label={tr(uiLang, 'Nghe ví dụ', 'Listen')}
                            >
                              <Volume2 size={15} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {gp.practice && gp.practice.length > 0 && (
                      <div className="stack-xs" style={{ marginTop: 6 }}>
                        <div className="eyebrow">
                          {tr(
                            uiLang,
                            'Luyện nhanh mẫu câu (Gõ hoặc nói rồi kiểm tra)',
                            'Quick Pattern Practice (Type or speak, then check)'
                          )}
                        </div>
                        {gp.practice.map((pr, pIdx) => {
                          const pk = `${gKey}_pr_${pIdx}`;
                          const draft = gpState.drafts[pk] || '';
                          const status = gpState.checked[pk];
                          const isMicOn = listeningPrKey === pk;

                          const checkOne = () => {
                            const cleanDraft = normalizeZh(draft);
                            const cleanSample = normalizeZh(pr.sample || '');
                            const draftHanzi = [...cleanDraft].filter((c) => /[\u4e00-\u9fff]/.test(c));
                            const sampleHanzi = [...cleanSample].filter((c) => /[\u4e00-\u9fff]/.test(c));
                            const patternHanzi = [...normalizeZh(gp.title_zh || '')].filter((c) =>
                              /[\u4e00-\u9fff]/.test(c)
                            );
                            const hasEnoughHanzi =
                              draftHanzi.length >= 1 &&
                              draftHanzi.length / Math.max(1, [...cleanDraft].length) >= 0.5;
                            const sharedWithSample = sampleHanzi.filter((c) =>
                              draftHanzi.includes(c)
                            ).length;
                            const matchesPattern =
                              patternHanzi.length > 0 &&
                              patternHanzi.some((c) => draftHanzi.includes(c));
                            const ok =
                              hasEnoughHanzi &&
                              (!cleanSample ||
                                cleanDraft.includes(cleanSample) ||
                                cleanSample.includes(cleanDraft) ||
                                (sampleHanzi.length > 0 &&
                                  sharedWithSample / sampleHanzi.length >= 0.4) ||
                                (matchesPattern && draftHanzi.length >= Math.max(2, sampleHanzi.length - 1)));
                            if (ok) playCorrect();
                            else playWrong();
                            const nextChecked: Record<string, 'ok' | 'err'> = {
                              ...gpState.checked,
                              [pk]: ok ? 'ok' : 'err',
                            };
                            setExerciseState(gpKey, {
                              drafts: gpState.drafts,
                              checked: nextChecked,
                            });
                            logAttempt({
                              skill: 'grammar',
                              exType: 'grammar_practice',
                              lessonId,
                              itemId: pk,
                              correct: ok,
                            });
                            const allPracticeKeys = (page.grammar_points ?? []).flatMap((g, gi) => {
                              const k = g.grammar_id || `${page.page_id}_gp_${gi}`;
                              return (g.practice ?? []).map((_: unknown, idx: number) => `${k}_pr_${idx}`);
                            });
                            if (
                              allPracticeKeys.length > 0 &&
                              allPracticeKeys.every((k) => nextChecked[k] === 'ok')
                            ) {
                              onSignal('grammar_practice');
                            }
                          };

                          return (
                            <div
                              key={pk}
                              className="card-flat stack-xs"
                              style={{
                                background:
                                  status === 'ok'
                                    ? 'var(--word-soft)'
                                    : status === 'err'
                                    ? 'var(--rev-soft)'
                                    : undefined,
                              }}
                            >
                              {pr.a && <div className="zh" style={{ fontSize: 15.5, fontWeight: 700 }}>A：{pr.a}</div>}
                              {pr.b && <div className="zh" style={{ fontSize: 15.5, fontWeight: 700 }}>B：{pr.b}</div>}
                              <div className="row" style={{ gap: 6 }}>
                                <input
                                  type="text"
                                  className="zh"
                                  style={{ flex: 1, fontSize: 15.5 }}
                                  placeholder={tr(
                                    uiLang,
                                    'Gõ phần cần điền hoặc bấm micro để nói...',
                                    'Type the missing part or click the mic to speak...'
                                  )}
                                  value={draft}
                                  onChange={(e) =>
                                    setExerciseState(gpKey, {
                                      drafts: { ...gpState.drafts, [pk]: e.target.value },
                                      checked: gpState.checked,
                                    })
                                  }
                                />
                                <button
                                  type="button"
                                  className={`icon-only ${isMicOn ? 'pink' : ''}`}
                                  onClick={() => startPracticeMic(pk)}
                                  title={tr(uiLang, 'Nói tiếng Trung', 'Speak Chinese')}
                                  aria-label={tr(uiLang, 'Nói tiếng Trung', 'Speak Chinese')}
                                >
                                  <Mic size={15} />
                                </button>
                                <button
                                  type="button"
                                  className="primary sm"
                                  disabled={!draft.trim()}
                                  onClick={checkOne}
                                >
                                  <Check size={14} /> {tr(uiLang, 'Kiểm tra', 'Check')}
                                </button>
                              </div>
                              {status && pr.sample && (
                                <div className="row-between" style={{ fontSize: 13 }}>
                                  <span style={{ fontWeight: 700 }}>
                                    {status === 'ok'
                                      ? tr(uiLang, 'Chuẩn rồi. ', 'Spot on. ')
                                      : tr(uiLang, 'Gợi ý: ', 'Model: ')}
                                    <strong className="zh" style={{ fontSize: 15 }}>{pr.sample}</strong>
                                  </span>
                                  <button
                                    type="button"
                                    className="ghost icon-only"
                                    onClick={() => speakChinese(pr.sample!)}
                                    aria-label="Nghe mẫu"
                                  >
                                    <Volume2 size={14} />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}

/** HSK 2 Part 3: Word Expansion (字词拓展) — Duolingo Freeze Drag-and-Drop! */
export function WordExpansionView({
  page,
  lessonId,
  onSignal,
}: {
  page: WordExpansionPage;
  lessonId: string;
  onSignal: (signal: string) => void;
}) {
  const { showPinyin, logAttempt, uiLang } = useLearner();
  const compounds = page.new_compounds ?? [];
  const cloze = page.cloze ?? [];

  return (
    <div className="stack-lg">
      {compounds.length > 0 && (
        <section className="card stack-md">
          <h3 className="zh">字词拓展</h3>
          <div className="three-col">
            {compounds.map((c, idx) => (
              <div key={idx} className="card-flat stack-xs">
                <div className="row-between">
                  <strong className="zh" style={{ fontSize: 22 }}>
                    {c.zh}
                  </strong>
                  <button
                    type="button"
                    className="ghost icon-only"
                    onClick={() => speakChinese(c.zh)}
                    aria-label="Nghe"
                  >
                    <Volume2 size={15} />
                  </button>
                </div>
                {showPinyin && c.pinyin && (
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ice-dark)' }}>
                    {c.pinyin}
                  </div>
                )}
                {c.from && c.from.length > 0 && (
                  <div className="muted zh" style={{ fontSize: 13 }}>
                    {c.from.join(' + ')}
                  </div>
                )}
                {pickText(uiLang, c.vi, c.en) && (
                  <div className="muted" style={{ fontSize: 13 }}>
                    {pickText(uiLang, c.vi, c.en)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {cloze.length > 0 && (
        <FreezeDragCloze
          storageKey={`${page.page_id}:exp_cloze`}
          title={tr(uiLang, 'Điền từ mở rộng vào câu', 'Fill in the Expanded Words')}
          subtitle={tr(
            uiLang,
            'Kéo thả từ mới bên trên vào ô trống (bấm ô đã điền để tháo)',
            'Drag or click words above into each blank (click a filled blank to remove)'
          )}
          showKeyBadge={false}
          options={compounds.map((c) => ({ key: c.zh, label: c.zh, speakText: c.zh }))}
          items={cloze.map((it) => ({
            id: String(it.no),
            labelPrefix: `${it.no}.`,
            prompt: it.sentence,
            sub: showPinyin ? it.pinyin : undefined,
            answer: it.answer,
          }))}
          onChecked={(results) => {
            let allOk = true;
            for (const r of results) {
              if (!r.correct) allOk = false;
              logAttempt({
                skill: 'reading',
                exType: 'word_expansion',
                lessonId,
                itemId: `${page.page_id}_${r.id}`,
                correct: r.correct,
              });
            }
            if (allOk) onSignal('done');
          }}
        />
      )}
    </div>
  );
}

/** HSK 3 Part 3: Word Bank (词语汇聚) — Unified FreezeDragCloze with optional Type Mode */
export function WordBankView({
  page,
  lessonId,
  onSignal,
}: {
  page: WordBankPage;
  lessonId: string;
  onSignal: (signal: string) => void;
}) {
  const { snapshot, setExerciseState, logAttempt, uiLang } = useLearner();
  const [inputMode, setInputMode] = useState<'drag' | 'type'>('drag');
  const stateKey = `${page.page_id}:wb_cloze`;
  const persisted = (snapshot.exerciseState[stateKey] as
    | { answers: Record<number, string>; checked: boolean }
    | undefined) ?? { answers: {}, checked: false };

  const answers = persisted.answers || {};
  const checked = Boolean(persisted.checked);
  const cloze = page.cloze ?? [];

  const clozeOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ key: string; label: string; speakText: string }> = [];
    for (const item of cloze) {
      const primary = item.answer.split('/')[0].trim();
      if (primary && !seen.has(primary)) {
        seen.add(primary);
        list.push({ key: primary, label: primary, speakText: primary });
      }
    }
    return list;
  }, [cloze]);

  const isAnswerMatch = (userVal: string, expected: string) => {
    const clean = userVal.trim();
    if (!clean) return false;
    return expected
      .split('/')
      .map((x) => x.trim())
      .some((cand) => cand === clean);
  };

  const handleCheck = () => {
    setExerciseState(stateKey, { answers, checked: true });
    let okCount = 0;
    for (const item of cloze) {
      const ok = isAnswerMatch(answers[item.no] ?? '', item.answer);
      if (ok) okCount++;
      logAttempt({
        skill: 'reading',
        exType: 'word_bank',
        lessonId,
        itemId: `${page.page_id}_${item.no}`,
        correct: ok,
      });
    }
    if (okCount === cloze.length && cloze.length > 0) {
      playCorrect();
      onSignal('done');
    } else {
      playWrong();
    }
  };

  return (
    <div className="stack-lg">
      {page.themes && page.themes.length > 0 && (
        <section className="card stack-md">
          <h3 className="zh">词语汇聚</h3>
          <div className="two-col">
            {page.themes.map((t, idx) => (
              <div key={idx} className="card-flat stack-sm">
                <strong className="zh" style={{ fontSize: 15.5 }}>
                  {t.theme.replace(/\s*\([A-Za-z0-9\s,&/-]+\)\s*$/, '')}
                </strong>
                <div className="row-wrap" style={{ gap: 6 }}>
                  {t.words.map((w) => (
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
              </div>
            ))}
          </div>
        </section>
      )}

      {page.collocations && page.collocations.length > 0 && (
        <section className="card stack-md">
          <h3>{tr(uiLang, 'Cụm từ hay dùng', 'Common Collocations')}</h3>
          <div className="row-wrap" style={{ gap: 8 }}>
            {page.collocations.map((c, idx) => (
              <button
                key={idx}
                type="button"
                className="sm zh"
                style={{ fontSize: 15 }}
                onClick={() => speakChinese(c)}
              >
                {c}
              </button>
            ))}
          </div>
        </section>
      )}

      {cloze.length > 0 && (
        <div className="stack-sm">
          <div className="row-between">
            <span className="eyebrow">{tr(uiLang, 'Chế độ làm bài', 'Practice Mode')}</span>
            <div className="segmented">
              <button
                type="button"
                className={inputMode === 'drag' ? 'active' : ''}
                onClick={() => setInputMode('drag')}
              >
                {tr(uiLang, 'Kéo thả từ', 'Drag & Drop')}
              </button>
              <button
                type="button"
                className={inputMode === 'type' ? 'active' : ''}
                onClick={() => setInputMode('type')}
              >
                {tr(uiLang, 'Gõ phím', 'Type Mode')}
              </button>
            </div>
          </div>

          {inputMode === 'drag' && clozeOptions.length > 0 ? (
            <FreezeDragCloze
              storageKey={`${page.page_id}:wb_drag_cloze`}
              title={tr(uiLang, 'Điền từ phù hợp', 'Fill in the Blanks')}
              subtitle={tr(
                uiLang,
                'Kéo thả từ bên trên vào ô trống (bấm ô đã điền để tháo)',
                'Drag or click words above into each blank (click a filled blank to remove)'
              )}
              showKeyBadge={false}
              options={clozeOptions}
              items={cloze.map((it) => ({
                id: String(it.no),
                labelPrefix: `${it.no}.`,
                prompt: it.sentence,
                answer: it.answer.includes('/')
                  ? it.answer.split('/').map((x) => x.trim())
                  : it.answer,
              }))}
              onChecked={(results) => {
                let allOk = true;
                for (const r of results) {
                  if (!r.correct) allOk = false;
                  logAttempt({
                    skill: 'reading',
                    exType: 'word_bank',
                    lessonId,
                    itemId: `${page.page_id}_${r.id}`,
                    correct: r.correct,
                  });
                }
                if (allOk) onSignal('done');
              }}
            />
          ) : (
            <section className="card stack-md">
              <div className="row-between">
                <h3>{tr(uiLang, 'Điền từ phù hợp', 'Fill in the Blanks')}</h3>
                <button
                  type="button"
                  className="ghost icon-only"
                  onClick={() => setExerciseState(stateKey, { answers: {}, checked: false })}
                  aria-label={tr(uiLang, 'Làm lại', 'Reset')}
                >
                  <RotateCcw size={15} />
                </button>
              </div>
              <div className="stack-sm">
                {cloze.map((item) => {
                  const val = answers[item.no] ?? '';
                  const ok = checked && isAnswerMatch(val, item.answer);
                  return (
                    <div
                      key={item.no}
                      className="card-flat stack-xs"
                      style={{
                        background: !checked ? undefined : ok ? 'var(--word-soft)' : 'var(--rev-soft)',
                      }}
                    >
                      <div className="zh" style={{ fontSize: 17, fontWeight: 700 }}>
                        {item.no}. {item.sentence}
                      </div>
                      <input
                        type="text"
                        className="zh"
                        placeholder={tr(uiLang, 'Gõ từ tiếng Trung...', 'Type the Chinese word...')}
                        value={val}
                        onChange={(e) =>
                          setExerciseState(stateKey, {
                            answers: { ...answers, [item.no]: e.target.value },
                            checked: false,
                          })
                        }
                      />
                      {checked && !ok && (
                        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--rev-ink)' }}>
                          {tr(uiLang, 'Đáp án', 'Answer')}: <span className="zh">{item.answer}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div>
                <button type="button" className="primary" onClick={handleCheck}>
                  <Check size={15} /> {tr(uiLang, 'Kiểm tra', 'Check')}
                </button>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

interface PersistedSentBatch {
  drafts: Record<string, string>;
  grades?: Record<string, SentenceGradeResult>;
  selfOverride?: Record<string, 'pass' | 'review'>;
  frozen?: boolean;
}

/** HSK 2 & 3 Part 4: Writing Practice (Visual Radical Assembly + Pinyin-to-Hanzi + Batch Graded Sentence Making) */
export function Hsk23WritingPracticeView({
  page,
  lessonId,
  onSignal,
}: {
  page: Hsk2WritingPracticePage | Hsk3WritingPracticePage;
  lessonId: string;
  onSignal: (signal: string) => void;
}) {
  const {
    snapshot,
    setExerciseState,
    logAttempt,
    markMastery,
    gradingJobs,
    runBatchSentenceGrading,
    uiLang,
  } = useLearner();

  const p2hKey = `${page.page_id}:p2h`;
  const p2hPersisted = (snapshot.exerciseState[p2hKey] as
    | { ans: Record<number, string>; checked: boolean }
    | undefined) ?? { ans: {}, checked: false };
  const hanziAns = p2hPersisted.ans || {};
  const p2hChecked = Boolean(p2hPersisted.checked);

  const sentKey = `${page.page_id}:sent_batch`;
  const sentState = (snapshot.exerciseState[sentKey] as PersistedSentBatch | undefined) ?? {
    drafts: {},
  };
  const [revealedSamples, setRevealedSamples] = useState<Record<number, boolean>>({});
  const [showFeedback, setShowFeedback] = useState(true);

  const radBlock = 'radical_assembly' in page ? page.radical_assembly : undefined;
  const p2h = page.pinyin_to_hanzi ?? [];
  const sentences = 'sentence_making' in page ? page.sentence_making ?? [] : [];

  const isGradingBatch = gradingJobs[sentKey]?.status === 'running';
  const isSentFrozen = Boolean(sentState.frozen && sentState.grades);

  const handleGradeP2H = () => {
    setExerciseState(p2hKey, { ans: hanziAns, checked: true });
    let okCount = 0;
    for (const item of p2h) {
      const ok = (hanziAns[item.q_no] ?? '').trim() === item.answer.trim();
      if (ok) okCount++;
      logAttempt({
        skill: 'characters',
        exType: 'pinyin_to_hanzi',
        lessonId,
        itemId: `${page.page_id}_${item.q_no}`,
        correct: ok,
      });
      if (!ok) {
        markMastery({
          itemId: `p2h_${item.answer}`,
          kind: 'character',
          glyph: item.answer,
          pinyin: item.target_pinyin,
          meaning: item.sentence,
          lessonId,
          outcome: 'wrong',
          enrollInReview: true,
        });
      }
    }
    if (okCount === p2h.length) {
      playCorrect();
      onSignal('done');
    } else {
      playWrong();
    }
  };

  const handleBatchGradeSentences = async () => {
    if (sentences.length === 0 || isGradingBatch || isSentFrozen) return;
    await runBatchSentenceGrading({
      jobKey: sentKey,
      label: tr(uiLang, 'Chấm đặt câu HSK 3', 'Grading HSK 3 sentences'),
      lessonId,
      items: sentences.map((it) => ({
        item_id: String(it.q_no),
        prompt: tr(uiLang, `Đặt câu hoàn chỉnh với từ "${it.prompt_word}"`, `Write a complete sentence using "${it.prompt_word}"`),
        requiredWord: it.prompt_word,
        sampleAnswer: it.sample,
        userSentence: sentState.drafts[String(it.q_no)] || '',
      })),
      onResultsReady: () => onSignal('done'),
    });
  };

  const handleSelfMark = (it: { q_no: number; prompt_word: string; sample?: string }, verdict: 'pass' | 'review') => {
    playPop();
    const idStr = String(it.q_no);
    setExerciseState(sentKey, {
      ...sentState,
      selfOverride: { ...(sentState.selfOverride || {}), [idStr]: verdict },
    });
    markMastery({
      itemId: `sent_${sentKey}_${idStr}`,
      kind: 'sentence',
      glyph: it.sample || sentState.drafts[idStr] || it.prompt_word,
      meaning: tr(uiLang, `Đặt câu với "${it.prompt_word}"`, `Sentence with "${it.prompt_word}"`),
      lessonId,
      outcome: verdict === 'pass' ? 'pass' : 'wrong',
      enrollInReview: verdict === 'review',
    });
  };

  const anySentWritten = sentences.some((it) => Boolean((sentState.drafts[String(it.q_no)] || '').trim()));

  return (
    <div className="stack-lg">
      {radBlock && (
        <RadicalAssemblyExercise
          storageKey={`${page.page_id}:rad_asm`}
          options={radBlock.options}
          items={radBlock.items}
          lessonId={lessonId}
          onChecked={(ok) => {
            if (ok) onSignal('done');
          }}
        />
      )}

      {p2h.length > 0 && (
        <section className="card stack-md">
          <div className="row-between">
            <h3>{tr(uiLang, 'Nhìn Pinyin viết chữ Hán', 'Write Characters from Pinyin')}</h3>
            <button
              type="button"
              className="ghost icon-only"
              onClick={() => setExerciseState(p2hKey, { ans: {}, checked: false })}
              aria-label={tr(uiLang, 'Làm lại', 'Reset')}
            >
              <RotateCcw size={15} />
            </button>
          </div>
          <div className="stack-sm">
            {p2h.map((item) => {
              const val = hanziAns[item.q_no] ?? '';
              const ok = p2hChecked && val.trim() === item.answer.trim();
              return (
                <div
                  key={item.q_no}
                  className="card-flat stack-xs"
                  style={{
                    background: !p2hChecked ? undefined : ok ? 'var(--word-soft)' : 'var(--rev-soft)',
                  }}
                >
                  <div className="zh" style={{ fontSize: 17.5, fontWeight: 700 }}>
                    {tr(uiLang, 'Câu', 'Q')} {item.q_no}: {item.sentence}
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <input
                      type="text"
                      className="zh"
                      style={{ maxWidth: 160, fontSize: 18, fontWeight: 700 }}
                      placeholder={`${tr(uiLang, 'Gõ', 'Type')} (${item.target_pinyin})...`}
                      value={val}
                      onChange={(e) =>
                        setExerciseState(p2hKey, {
                          ans: { ...hanziAns, [item.q_no]: e.target.value },
                          checked: false,
                        })
                      }
                    />
                    {p2hChecked && (
                      <span className={`pill ${ok ? 'pill-word' : 'pill-rev'}`}>
                        {ok
                          ? tr(uiLang, '✓ Đúng', '✓ Correct')
                          : `${tr(uiLang, 'Đáp án', 'Answer')}: ${item.answer}`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div>
            <button type="button" className="primary" onClick={handleGradeP2H}>
              <Check size={15} /> {tr(uiLang, 'Kiểm tra', 'Check')}
            </button>
          </div>
        </section>
      )}

      {sentences.length > 0 && (
        <section className="card stack-md">
          <div className="row-between">
            <div>
              <h3>{tr(uiLang, 'Đặt câu với từ cho sẵn', 'Make a Sentence')}</h3>
              <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
                {tr(
                  uiLang,
                  'Viết trọn vẹn câu tiếng Trung sử dụng từ cho sẵn',
                  'Write a complete Chinese sentence using the given word'
                )}
              </div>
            </div>
            {isSentFrozen && (
              <button
                type="button"
                className="sm"
                onClick={() => setShowFeedback((v) => !v)}
              >
                <Eye size={14} />{' '}
                {showFeedback
                  ? tr(uiLang, 'Ẩn nhận xét', 'Hide feedback')
                  : tr(uiLang, 'Xem nhận xét', 'Show feedback')}
              </button>
            )}
          </div>
          <div className="stack-sm">
            {sentences.map((item) => {
              const idStr = String(item.q_no);
              const grade = sentState.grades?.[idStr];
              const selfMark = sentState.selfOverride?.[idStr];
              const effectivePass = selfMark ? selfMark === 'pass' : grade?.status === 'pass';

              return (
                <div
                  key={item.q_no}
                  className="card-flat stack-xs"
                  style={{
                    background: !isSentFrozen
                      ? undefined
                      : effectivePass
                      ? 'var(--word-soft)'
                      : 'var(--rev-soft)',
                  }}
                >
                  <div className="row-between">
                    <div>
                      <strong>
                        {tr(uiLang, 'Câu', 'Q')} {item.q_no}:
                      </strong>{' '}
                      <span className="zh" style={{ fontSize: 20, fontWeight: 800 }}>
                        {item.prompt_word}
                      </span>
                    </div>
                    {isSentFrozen && (
                      <div className="row" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className={`sm ${selfMark === 'pass' ? 'jade' : ''}`}
                          onClick={() => handleSelfMark(item, 'pass')}
                        >
                          {tr(uiLang, 'Tự chấm: Đạt', 'Self-mark: Pass')}
                        </button>
                        <button
                          type="button"
                          className={`sm ${selfMark === 'review' ? 'pink' : ''}`}
                          onClick={() => handleSelfMark(item, 'review')}
                        >
                          {tr(uiLang, 'Đưa vào Ôn tập', 'Add to Review')}
                        </button>
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    className="zh"
                    disabled={isSentFrozen || isGradingBatch}
                    placeholder={tr(
                      uiLang,
                      'Viết trọn vẹn câu tiếng Trung của bạn...',
                      'Write your complete Chinese sentence...'
                    )}
                    value={sentState.drafts[idStr] ?? ''}
                    onChange={(e) =>
                      setExerciseState(sentKey, {
                        ...sentState,
                        drafts: { ...sentState.drafts, [idStr]: e.target.value },
                      })
                    }
                  />

                  {isSentFrozen && showFeedback && grade && (
                    <div className={`feedback-banner ${grade.status === 'pass' ? 'ok' : 'err'}`}>
                      <div style={{ fontWeight: 700 }}>{grade.feedback_vi}</div>
                      {grade.tip_zh && (
                        <div className="row-between" style={{ marginTop: 2 }}>
                          <span className="zh" style={{ fontSize: 15.5, fontWeight: 700 }}>
                            {tr(uiLang, 'Mẹo tiếng Trung', 'Chinese Tip')}: {grade.tip_zh}
                          </span>
                          <button
                            type="button"
                            className="ghost icon-only"
                            onClick={() => speakChinese(grade.tip_zh!)}
                            aria-label={tr(uiLang, 'Nghe mẹo', 'Listen to tip')}
                          >
                            <Volume2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {isSentFrozen && item.sample && (
                    <div>
                      <button
                        type="button"
                        className="sm"
                        onClick={() =>
                          setRevealedSamples((p) => ({ ...p, [item.q_no]: !p[item.q_no] }))
                        }
                      >
                        <Eye size={14} />{' '}
                        {revealedSamples[item.q_no]
                          ? tr(uiLang, 'Ẩn câu mẫu', 'Hide model answer')
                          : tr(uiLang, 'Xem câu mẫu', 'Show model answer')}
                      </button>
                      {revealedSamples[item.q_no] && (
                        <div className="mnemonic-yellow row-between" style={{ marginTop: 8 }}>
                          <span className="zh" style={{ fontSize: 16, fontWeight: 700 }}>
                            {tr(uiLang, 'Mẫu', 'Model')}: {item.sample}
                          </span>
                          <button
                            type="button"
                            className="ghost icon-only"
                            onClick={() => speakChinese(item.sample!)}
                            aria-label={tr(uiLang, 'Nghe câu mẫu', 'Listen to model')}
                          >
                            <Volume2 size={15} />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {isGradingBatch ? (
            <BearLoadingBar
              label={tr(uiLang, 'Đang chấm toàn bộ câu đã viết...', 'Grading all sentences...')}
            />
          ) : !isSentFrozen ? (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="primary"
                disabled={!anySentWritten}
                onClick={handleBatchGradeSentences}
              >
                <CheckCircle2 size={15} /> {tr(uiLang, 'Chấm câu', 'Grade Sentences')}
              </button>
            </div>
          ) : (
            <div className="muted" style={{ fontSize: 12.5 }}>
              {tr(
                uiLang,
                'Đã chấm xong và khóa đáp án. Bạn có thể xem lại nhận xét, câu mẫu hoặc tự đánh dấu.',
                'Graded and locked. You can review feedback, check model answers, or self-mark each sentence.'
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
