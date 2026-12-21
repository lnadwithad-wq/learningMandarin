import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, FileText, RotateCcw, Shuffle, Volume2 } from 'lucide-react';
import type {
  CharacterEntry,
  LessonData,
  RandomizedReviewPage,
  SimulatedPracticeListeningPage,
  SimulatedPracticeReadingPage,
  VocabEntry,
} from '../../types/hsk';
import { useLearner } from '../../context/LearnerContext';
import { getCharMeaning, getVocabMeaning, lookupChar, lookupCharByGlyph, lookupVocab } from '../../data/hskLoader';
import { AudioTrackPlayer } from '../AudioTrackPlayer';
import { MatchingExercise } from '../exercises/MatchingExercise';
import {
  CharacterRecognitionC06,
  ListenMeaningDeck,
} from '../exercises/MultipleChoiceExercises';
import { ListenBuildHanzi } from '../exercises/SentenceBuilderExercise';
import { SpeakDeckExercise } from '../exercises/SpeakDeckExercise';
import { WordBlindWriter } from '../exercises/HanziWriterBox';
import { FreezeDragCloze } from '../exercises/FreezeDragCloze';
import { speakChinese } from '../../utils/audioEngine';
import { playCorrect, playPop, playWrong } from '../../utils/soundEngine';
import { useDeckTracker } from '../../hooks/useDeckTracker';
import { DeckSummaryCard } from '../DeckSummaryCard';
import { buildCharBreakdownEn, getMockPartInstructionEn, tr } from '../../utils/i18n';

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

/** 5.1: Simulated Listening (Q1–10) */
export function SimulatedListeningView({
  page,
  lessonId,
  onSignal,
}: {
  page: SimulatedPracticeListeningPage;
  lessonId: string;
  onSignal: (signal: string) => void;
}) {
  const { snapshot, setExerciseState, logAttempt, setExamTranscript, setExamAnswer, uiLang } = useLearner();
  const listenKey = `${page.page_id}:listen`;
  const persistedListen = (snapshot.exerciseState[listenKey] as
    | { answers: Record<number, string>; submitted: boolean }
    | undefined) ?? { answers: {}, submitted: false };
  const answers = persistedListen.answers || {};
  const submitted = Boolean(persistedListen.submitted);
  const [openMeta, setOpenMeta] = useState<Record<number, boolean>>({});

  const allQs = page.parts.flatMap((p) => p.questions);
  const totalQs = allQs.length;
  const answeredCount = Object.keys(answers).length;
  const getKey = (qNo: number) => `${page.page_id}:q${qNo}`;
  const getAns = (qNo: number, jsonAns?: string) => snapshot.examAnswers[getKey(qNo)] || jsonAns;

  const gradable = allQs.filter((q) => Boolean(getAns(q.q, q.answer)));
  const correctCount = gradable.filter((q) => answers[q.q] === getAns(q.q, q.answer)).length;

  return (
    <div className="stack-lg">
      <AudioTrackPlayer src={page.audio} onPlayed={() => onSignal('sim_listen_audio')} />

      {page.parts.map((part) => (
        <section key={part.part} className="card stack-md">
          <div className="row-between">
            <h3>{tr(uiLang, 'Phần', 'Part')} {part.part}</h3>
            <span className="muted" style={{ fontSize: 13 }}>
              {uiLang === 'en' ? getMockPartInstructionEn(part.instruction_vi) : part.instruction_vi}
            </span>
          </div>

          <div className="stack-xs">
            {part.questions.map((q) => {
              const chosen = answers[q.q];
              const effectiveAns = getAns(q.q, q.answer);
              const transcriptVal = snapshot.examTranscripts[getKey(q.q)] ?? q.transcript ?? '';
              const isRight = submitted && effectiveAns ? chosen === effectiveAns : null;
              const fallbackKeys = part.part === 'III' ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C'];
              const optionKeys =
                q.options && q.options.length > 0 ? q.options.map((o) => o.key) : fallbackKeys;
              const metaOpen = Boolean(openMeta[q.q]);

              return (
                <div
                  key={q.q}
                  className="card-flat stack-xs"
                  style={{
                    background:
                      isRight === true
                        ? 'var(--word-soft)'
                        : isRight === false
                        ? 'var(--rev-soft)'
                        : undefined,
                  }}
                >
                  <div className="row-between">
                    <div className="row" style={{ gap: 8 }}>
                      <strong>{tr(uiLang, 'Câu', 'Q')} {q.q}</strong>
                      {isRight !== null && (
                        <span className={`pill ${isRight ? 'pill-word' : 'pill-rev'}`}>
                          {isRight
                            ? tr(uiLang, '✓ Đúng', '✓ Correct')
                            : `${tr(uiLang, 'Đáp án', 'Answer')}: ${effectiveAns}`}
                        </span>
                      )}
                    </div>
                    <div className="row-wrap" style={{ gap: 7 }}>
                      {q.options && q.options.length > 0
                        ? q.options.map((opt) => (
                            <button
                              key={opt.key}
                              type="button"
                              className={`sm ${chosen === opt.key ? 'primary' : ''}`}
                              onClick={() => {
                                playPop();
                                setExerciseState(listenKey, {
                                  answers: { ...answers, [q.q]: opt.key },
                                  submitted: false,
                                });
                              }}
                            >
                              <strong>{opt.key}</strong>
                              {opt.emoji && <span style={{ fontSize: 18 }}>{opt.emoji}</span>}
                              {opt.zh && <span className="zh" style={{ fontSize: 16 }}>{opt.zh}</span>}
                            </button>
                          ))
                        : fallbackKeys.map((k) => (
                            <button
                              key={k}
                              type="button"
                              className={`sm ${chosen === k ? 'primary' : ''}`}
                              style={{ minWidth: 44 }}
                              onClick={() => {
                                playPop();
                                setExerciseState(listenKey, {
                                  answers: { ...answers, [q.q]: k },
                                  submitted: false,
                                });
                              }}
                            >
                              {k}
                            </button>
                          ))}
                      <button
                        type="button"
                        className="ghost sm"
                        onClick={() => setOpenMeta((p) => ({ ...p, [q.q]: !p[q.q] }))}
                        title="Lời thoại & Đáp án"
                      >
                        <FileText size={13} />
                      </button>
                    </div>
                  </div>

                  {metaOpen && (
                    <div className="listening-meta-box">
                      <div className="stack-xs">
                        <span className="eyebrow">{tr(uiLang, 'Lời thoại nghe (Transcript)', 'Audio Transcript')}</span>
                        <textarea
                          rows={2}
                          className="zh"
                          placeholder={tr(uiLang, 'Nhập lời thoại nghe cho câu này...', 'Enter listening transcript for this question...')}
                          value={transcriptVal}
                          onChange={(e) => setExamTranscript(getKey(q.q), e.target.value)}
                        />
                      </div>
                      <div className="row-between">
                        <span className="eyebrow">{tr(uiLang, 'Đáp án chuẩn', 'Answer Key')}</span>
                        <div className="row-wrap" style={{ gap: 5 }}>
                          {optionKeys.map((k) => (
                            <button
                              key={k}
                              type="button"
                              className={`sm ${effectiveAns === k ? 'jade' : ''}`}
                              style={{ minWidth: 34, padding: '4px 9px' }}
                              onClick={() => {
                                playPop();
                                setExamAnswer(getKey(q.q), effectiveAns === k ? '' : k);
                              }}
                            >
                              {k}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <div className="row-between">
        <button
          type="button"
          className="ghost icon-only"
          onClick={() => {
            setExerciseState(listenKey, { answers: {}, submitted: false });
          }}
          aria-label="Làm lại"
        >
          <RotateCcw size={15} />
        </button>
        <button
          type="button"
          className="primary"
          disabled={answeredCount === 0}
          onClick={() => {
            setExerciseState(listenKey, { answers, submitted: true });
            playCorrect();
            logAttempt({
              skill: 'listening',
              exType: 'simulated_practice_listening',
              lessonId,
              correct:
                gradable.length > 0
                  ? correctCount >= Math.ceil(gradable.length * 0.7)
                  : answeredCount >= Math.ceil(totalQs * 0.7),
            });
            onSignal('sim_listen_done');
          }}
        >
          <CheckCircle2 size={15} />{' '}
          {gradable.length > 0
            ? tr(uiLang, 'Chấm điểm bài nghe', 'Grade Listening')
            : tr(uiLang, 'Lưu bài nghe', 'Save Answers')}
        </button>
      </div>

      {submitted && (
        <div className="feedback-banner ok">
          {gradable.length > 0
            ? tr(
                uiLang,
                `Đúng ${correctCount}/${gradable.length} câu có đáp án.`,
                `Correct ${correctCount}/${gradable.length} graded questions.`
              )
            : tr(uiLang, 'Đã ghi nhận kết quả luyện nghe.', 'Listening answers saved.')}
        </div>
      )}
    </div>
  );
}

/** 5.2: Simulated Reading (Q11–20) */
export function SimulatedReadingView({
  page,
  lessonId,
  onSignal,
}: {
  page: SimulatedPracticeReadingPage;
  lessonId: string;
  onSignal: (signal: string) => void;
}) {
  const { snapshot, setExerciseState, logAttempt, uiLang } = useLearner();
  const mcqKey = `${page.page_id}:mcq`;
  const persistedMcq = (snapshot.exerciseState[mcqKey] as
    | { answers: Record<number, string>; checked: boolean }
    | undefined) ?? { answers: {}, checked: false };
  const answers = persistedMcq.answers || {};
  const checked = Boolean(persistedMcq.checked);

  const bankParts = page.parts.filter((p) => p.bank && p.bank.length > 0);
  const nonBankParts = page.parts.filter((p) => !p.bank || p.bank.length === 0);

  const gradableNonBank = nonBankParts.flatMap((p) => p.questions).filter((q) => Boolean(q.answer));
  const correctCount = gradableNonBank.filter((q) => answers[q.q] === q.answer).length;

  const handleGrade = () => {
    setExerciseState(mcqKey, { answers, checked: true });
    let okCount = 0;
    for (const q of gradableNonBank) {
      const ok = answers[q.q] === q.answer;
      if (ok) okCount++;
      logAttempt({
        skill: 'reading',
        exType: 'simulated_practice_reading',
        lessonId,
        itemId: `${lessonId}_q${q.q}`,
        correct: ok,
      });
    }
    if (okCount === gradableNonBank.length) playCorrect();
    else playWrong();
    onSignal('sim_read_done');
  };

  return (
    <div className="stack-lg">
      {/* Bank-based parts (Điền từ / Ghép câu) -> Clean FreezeDragCloze, no repeated 5 buttons! */}
      {bankParts.map((part) => (
        <FreezeDragCloze
          key={part.part}
          storageKey={`${page.page_id}:part_${part.part}`}
          title={`${tr(uiLang, 'Phần', 'Part')} ${part.part}`}
          subtitle={uiLang === 'en' ? getMockPartInstructionEn(part.instruction_vi) : part.instruction_vi}
          options={(part.bank || []).map((b) => ({ key: b.key, label: b.zh }))}
          items={part.questions.map((q) => ({
            id: String(q.q),
            labelPrefix: `${tr(uiLang, 'Câu', 'Q')} ${q.q}:`,
            prompt: q.zh || q.passage_zh || '',
            answer: q.answer,
          }))}
          onChecked={(results) => {
            for (const r of results) {
              logAttempt({
                skill: 'reading',
                exType: 'simulated_practice_reading',
                lessonId,
                itemId: `${lessonId}_q${r.id}`,
                correct: r.correct,
              });
            }
            onSignal('sim_read_done');
          }}
        />
      ))}

      {/* Standard Reading MCQ parts (no shared bank) */}
      {nonBankParts.map((part) => (
        <section key={part.part} className="card stack-md">
          <div className="row-between">
            <h3>{tr(uiLang, 'Phần', 'Part')} {part.part}</h3>
            <span className="muted" style={{ fontSize: 13 }}>
              {uiLang === 'en' ? getMockPartInstructionEn(part.instruction_vi) : part.instruction_vi}
            </span>
          </div>

          <div className="stack-xs">
            {part.questions.map((q) => {
              const chosen = answers[q.q];
              const isRight = checked && q.answer ? chosen === q.answer : null;
              const choiceList = q.options
                ? q.options
                : ['A', 'B', 'C', 'D'].map((k) => ({ key: k, zh: undefined }));

              return (
                <div
                  key={q.q}
                  className="card-flat stack-xs"
                  style={{
                    background:
                      isRight === true
                        ? 'var(--word-soft)'
                        : isRight === false
                        ? 'var(--rev-soft)'
                        : undefined,
                  }}
                >
                  <div className="row-between">
                    <strong>{tr(uiLang, 'Câu', 'Q')} {q.q}</strong>
                    {checked && q.answer && (
                      <span className={`pill ${isRight ? 'pill-word' : 'pill-rev'}`}>
                        {isRight
                          ? tr(uiLang, 'Đúng', 'Correct')
                          : `${tr(uiLang, 'Đáp án', 'Answer')}: ${q.answer}`}
                      </span>
                    )}
                  </div>
                  {q.passage_zh && <div className="zh" style={{ fontSize: 16.5, fontWeight: 700 }}>{q.passage_zh}</div>}
                  {q.question_zh && <div className="zh muted" style={{ fontSize: 15.5, fontWeight: 700 }}>{q.question_zh}</div>}
                  {q.zh && <div className="zh" style={{ fontSize: 17, fontWeight: 700 }}>{q.zh}</div>}

                  <div className="row-wrap" style={{ gap: 7, marginTop: 3 }}>
                    {choiceList.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        className={`sm ${chosen === opt.key ? 'primary' : ''}`}
                        onClick={() => {
                          playPop();
                          setExerciseState(mcqKey, {
                            answers: { ...answers, [q.q]: opt.key },
                            checked: false,
                          });
                        }}
                      >
                        <strong>{opt.key}</strong>
                        {opt.zh ? <span className="zh" style={{ fontSize: 15 }}> {opt.zh}</span> : null}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {nonBankParts.length > 0 && (
        <>
          <div className="row-between">
            <button
              type="button"
              className="ghost icon-only"
              onClick={() => setExerciseState(mcqKey, { answers: {}, checked: false })}
              aria-label="Làm lại"
            >
              <RotateCcw size={15} />
            </button>
            <button type="button" className="primary" onClick={handleGrade}>
              <Check size={15} /> {tr(uiLang, 'Chấm điểm', 'Check Answers')}
            </button>
          </div>

          {checked && gradableNonBank.length > 0 && (
            <div className={`feedback-banner ${correctCount === gradableNonBank.length ? 'ok' : 'err'}`}>
              <strong>
                {tr(
                  uiLang,
                  `Đúng ${correctCount}/${gradableNonBank.length} câu`,
                  `Correct ${correctCount}/${gradableNonBank.length}`
                )}
              </strong>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** 5.3: Ôn tập tổng hợp — Duolingo Random Mix Deck + List View Option */
type RandomMixStep =
  | { kind: 'c06'; char: CharacterEntry; options: Array<{ id: string; entry: CharacterEntry; correct: boolean }> }
  | { kind: 'listen'; vocab: VocabEntry; options: Array<{ id: string; entry: VocabEntry; correct: boolean }> }
  | { kind: 'build'; item: { zh: string; tokens: string[] } }
  | { kind: 'write'; vocab: VocabEntry; mnemonics: string[] }
  | { kind: 'match'; items: VocabEntry[] };

function InlineListenBuild({
  item,
  onDone,
}: {
  item: { zh: string; tokens: string[] };
  onDone: (ok: boolean) => void;
}) {
  const { uiLang } = useLearner();
  const [tiles, setTiles] = useState<Array<{ uid: string; text: string; used: boolean }>>([]);
  const [picked, setPicked] = useState<Array<{ uid: string; text: string }>>([]);
  const [status, setStatus] = useState<null | 'ok' | 'err'>(null);

  useEffect(() => {
    const raw = (item.tokens || []).filter((t) => !/^[，。！？,.!?、]$/.test(t));
    setTiles(shuffle(raw.map((text, i) => ({ uid: `lb_${i}`, text, used: false }))));
    setPicked([]);
    setStatus(null);
  }, [item]);

  const pickTile = (uid: string) => {
    if (status === 'ok') return;
    const tile = tiles.find((t) => t.uid === uid && !t.used);
    if (!tile) return;
    playPop();
    setTiles((prev) => prev.map((t) => (t.uid === uid ? { ...t, used: true } : t)));
    setPicked((prev) => [...prev, { uid: tile.uid, text: tile.text }]);
    setStatus(null);
  };

  const removePicked = (uid: string) => {
    if (status === 'ok') return;
    playPop();
    setPicked((prev) => prev.filter((p) => p.uid !== uid));
    setTiles((prev) => prev.map((t) => (t.uid === uid ? { ...t, used: false } : t)));
    setStatus(null);
  };

  const handleCheck = () => {
    const ok = normalizeZh(picked.map((p) => p.text).join('')) === normalizeZh(item.zh);
    setStatus(ok ? 'ok' : 'err');
    if (ok) {
      playCorrect();
      speakChinese(item.zh);
    } else {
      playWrong();
    }
    onDone(ok);
  };

  return (
    <div className="stack-md">
      <div className="row-between">
        <span className="pill">{tr(uiLang, 'Nghe & ghép câu', 'Listen & Build')}</span>
        <button type="button" className="primary icon-only" onClick={() => speakChinese(item.zh)} aria-label={tr(uiLang, 'Nghe', 'Listen')}>
          <Volume2 size={16} />
        </button>
      </div>

      <div className="card-flat row-wrap" style={{ minHeight: 58, borderStyle: 'dashed', borderColor: 'var(--ice)' }}>
        {picked.length === 0 ? (
          <span className="muted" style={{ fontSize: 13 }}>
            {tr(uiLang, 'Bấm loa để nghe rồi ghép các từ theo thứ tự...', 'Tap the speaker to listen, then arrange the words in order...')}
          </span>
        ) : (
          picked.map((p) => (
            <button
              key={p.uid}
              type="button"
              className="zh primary sm"
              style={{ fontSize: 18 }}
              onClick={() => removePicked(p.uid)}
            >
              {p.text}
            </button>
          ))
        )}
      </div>

      <div className="row-wrap" style={{ gap: 7, justifyContent: 'center' }}>
        {tiles.map((t) => (
          <button
            key={t.uid}
            type="button"
            className="zh"
            disabled={t.used}
            style={{ fontSize: 18, opacity: t.used ? 0.25 : 1 }}
            onClick={() => pickTile(t.uid)}
          >
            {t.text}
          </button>
        ))}
      </div>

      <div className="row-between">
        <button
          type="button"
          className="ghost icon-only"
          onClick={() => {
            setTiles((p) => p.map((t) => ({ ...t, used: false })));
            setPicked([]);
            setStatus(null);
          }}
          aria-label="Xếp lại"
        >
          <RotateCcw size={14} />
        </button>
        <button type="button" className="primary" disabled={picked.length === 0} onClick={handleCheck}>
          {tr(uiLang, 'Kiểm tra', 'Check')}
        </button>
      </div>

      {status && (
        <div className={`feedback-banner ${status === 'ok' ? 'ok' : 'err'}`}>
          {status === 'ok' ? tr(uiLang, 'Chính xác! ', 'Correct! ') : tr(uiLang, 'Đáp án: ', 'Answer: ')}
          <strong className="zh" style={{ fontSize: 18 }}>{item.zh}</strong>
        </div>
      )}
    </div>
  );
}

export function RandomizedReviewView({
  page,
  lesson,
  onSignal,
}: {
  page: RandomizedReviewPage;
  lesson: LessonData;
  onSignal: (signal: string) => void;
}) {
  const { master, snapshot, setExerciseState, showPinyin, logAttempt, markMastery, uiLang } = useLearner();
  const [viewMode, setViewMode] = useState<'random' | 'list'>('random');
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
  const [listTab, setListTab] = useState<'build' | 'R05' | 'C06' | 'W_LISTEN_MEANING' | 'W_SPEAK_DECK' | 'W_WRITE_BLIND'>(
    page.listen_to_build_hanzi?.length ? 'build' : 'R05'
  );
  const [blindIdx, setBlindIdx] = useState(0);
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

  const lessonVocab = useMemo(
    () =>
      master
        ? lesson.vocab_ids
            .map((id) => lookupVocab(master, id))
            .filter((v): v is VocabEntry => Boolean(v))
        : [],
    [master, lesson.vocab_ids]
  );

  const lessonChars = useMemo(
    () =>
      master
        ? lesson.char_ids
            .map((id) => lookupChar(master, id))
            .filter((c): c is CharacterEntry => Boolean(c))
        : [],
    [master, lesson.char_ids]
  );

  const randomDeck: RandomMixStep[] = useMemo(() => {
    if (!master) return [];
    const allChars = Object.values(master.characters);
    const allVocab = Object.values(master.vocab);
    const steps: RandomMixStep[] = [];

    // 3 random C06 character cards
    for (const ch of shuffle(lessonChars).slice(0, 3)) {
      const dist = shuffle(
        allChars.filter(
          (d) =>
            d.char_id !== ch.char_id &&
            getCharMeaning(d, uiLang).toLowerCase() !== getCharMeaning(ch, uiLang).toLowerCase()
        )
      ).slice(0, 3);
      steps.push({
        kind: 'c06',
        char: ch,
        options: shuffle([
          { id: ch.char_id, entry: ch, correct: true },
          ...dist.map((d) => ({ id: d.char_id, entry: d, correct: false })),
        ]),
      });
    }

    // 3 random listen-meaning cards
    for (const v of shuffle(lessonVocab).slice(0, 3)) {
      const dist = shuffle(
        allVocab.filter(
          (d) =>
            d.word_group_id !== v.word_group_id &&
            d.pinyin.toLowerCase() !== v.pinyin.toLowerCase() &&
            getVocabMeaning(d, uiLang).toLowerCase() !== getVocabMeaning(v, uiLang).toLowerCase()
        )
      ).slice(0, 3);
      steps.push({
        kind: 'listen',
        vocab: v,
        options: shuffle([
          { id: v.word_group_id, entry: v, correct: true },
          ...dist.map((d) => ({ id: d.word_group_id, entry: d, correct: false })),
        ]),
      });
    }

    // 2 random listen-to-build sentences
    for (const item of shuffle(page.listen_to_build_hanzi ?? []).slice(0, 2)) {
      steps.push({ kind: 'build', item });
    }

    // 2 random blind word writing cards
    for (const v of shuffle(lessonVocab).slice(0, 2)) {
      const mns = [...v.word]
        .map((g) => {
          const ce = lookupCharByGlyph(master, g);
          if (!ce) return undefined;
          return uiLang === 'vi' ? ce.mnemonic_vi : buildCharBreakdownEn(ce, master);
        })
        .filter((x): x is string => Boolean(x));
      steps.push({ kind: 'write', vocab: v, mnemonics: mns });
    }

    const mixed = shuffle(steps);
    if (lessonVocab.length >= 4) {
      mixed.push({ kind: 'match', items: shuffle(lessonVocab).slice(0, 5) });
    }
    return mixed;
  }, [master, lessonVocab, lessonChars, page.listen_to_build_hanzi, seed, uiLang]);

  if (!master) return null;

  const advance = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setPickedIdx(null);
    const next = stepIdx + 1;
    setStepIdx(next);
    if (next >= randomDeck.length) {
      tracker.finish();
      onSignal('review_done');
    }
  };

  const scheduleAutoAdvance = (ms = 900) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(advance, ms);
  };

  if (viewMode === 'list') {
    const blindWord = lessonVocab[Math.min(blindIdx, Math.max(0, lessonVocab.length - 1))];
    return (
      <div className="stack-lg">
        <div className="row-between">
          <h2>{tr(uiLang, 'Ôn tập', 'Review')}</h2>
          <div className="segmented">
            <button type="button" onClick={() => setViewMode('random')}>
              {tr(uiLang, 'Thẻ ngẫu nhiên', 'Random Mix')}
            </button>
            <button type="button" className="active" onClick={() => setViewMode('list')}>
              {tr(uiLang, 'Danh sách', 'List')}
            </button>
          </div>
        </div>

        <div className="segmented">
          {page.listen_to_build_hanzi && page.listen_to_build_hanzi.length > 0 && (
            <button type="button" className={listTab === 'build' ? 'active' : ''} onClick={() => setListTab('build')}>
              {tr(uiLang, 'Ghép câu', 'Build')}
            </button>
          )}
          <button type="button" className={listTab === 'R05' ? 'active' : ''} onClick={() => setListTab('R05')}>
            {tr(uiLang, 'Ghép từ', 'Match')}
          </button>
          <button type="button" className={listTab === 'C06' ? 'active' : ''} onClick={() => setListTab('C06')}>
            {tr(uiLang, 'Chữ Hán', 'Characters')}
          </button>
          <button
            type="button"
            className={listTab === 'W_LISTEN_MEANING' ? 'active' : ''}
            onClick={() => setListTab('W_LISTEN_MEANING')}
          >
            {tr(uiLang, 'Nghe từ', 'Listen')}
          </button>
          <button
            type="button"
            className={listTab === 'W_SPEAK_DECK' ? 'active' : ''}
            onClick={() => setListTab('W_SPEAK_DECK')}
          >
            {tr(uiLang, 'Luyện nói', 'Speak')}
          </button>
          <button
            type="button"
            className={listTab === 'W_WRITE_BLIND' ? 'active' : ''}
            onClick={() => setListTab('W_WRITE_BLIND')}
          >
            {tr(uiLang, 'Viết từ', 'Write')}
          </button>
        </div>

        {listTab === 'build' && page.listen_to_build_hanzi && (
          <ListenBuildHanzi
            items={page.listen_to_build_hanzi}
            onResult={(zh, ok) => {
              logAttempt({ skill: 'grammar', exType: 'listen_to_build_hanzi', lessonId: lesson.lesson_id, itemId: zh, correct: ok });
              if (!ok) {
                markMastery({
                  itemId: `build_${lesson.lesson_id}_${zh}`,
                  kind: 'sentence',
                  glyph: zh,
                  meaning: tr(uiLang, 'Ghép câu theo âm thanh', 'Listen and build sentence'),
                  lessonId: lesson.lesson_id,
                  outcome: 'wrong',
                  enrollInReview: true,
                });
              }
              if (ok) onSignal('review_done');
            }}
          />
        )}
        {listTab === 'R05' && (
          <MatchingExercise
            title={tr(uiLang, 'Ghép từ vựng', 'Match Vocabulary')}
            pairs={lessonVocab.slice(0, 8).map((v) => ({
              id: v.word_group_id,
              leftZh: v.word,
              leftSub: showPinyin ? v.pinyin : undefined,
              rightText: getVocabMeaning(v, uiLang),
            }))}
            onAllMatched={() => onSignal('review_done')}
            onPairResult={(id, ok) => {
              logAttempt({ skill: 'reading', exType: 'R05', lessonId: lesson.lesson_id, itemId: id, correct: ok });
              if (!ok) {
                const v = lessonVocab.find((x) => x.word_group_id === id);
                if (v) {
                  markMastery({
                    itemId: v.word_group_id,
                    kind: 'vocab',
                    glyph: v.word,
                    pinyin: v.pinyin,
                    meaning: getVocabMeaning(v, uiLang),
                    lessonId: lesson.lesson_id,
                    outcome: 'wrong',
                    enrollInReview: true,
                  });
                }
              }
            }}
          />
        )}
        {listTab === 'C06' && (
          <CharacterRecognitionC06
            master={master}
            chars={lessonChars.slice(0, 8)}
            showPinyin={showPinyin}
            onResult={(ch, ok) => {
              logAttempt({ skill: 'characters', exType: 'C06', lessonId: lesson.lesson_id, itemId: ch.char_id, correct: ok });
              markMastery({
                itemId: ch.char_id,
                kind: 'character',
                glyph: ch.char,
                pinyin: ch.pinyin,
                meaning: getCharMeaning(ch, uiLang),
                lessonId: lesson.lesson_id,
                outcome: ok ? 'pass' : 'wrong',
                enrollInReview: !ok,
              });
              onSignal('review_done');
            }}
          />
        )}
        {listTab === 'W_LISTEN_MEANING' && (
          <ListenMeaningDeck
            master={master}
            vocabItems={lessonVocab.slice(0, 8)}
            onResult={(v, ok) => {
              logAttempt({ skill: 'listening', exType: 'W_LISTEN_MEANING', lessonId: lesson.lesson_id, itemId: v.word_group_id, correct: ok });
              markMastery({
                itemId: v.word_group_id,
                kind: 'vocab',
                glyph: v.word,
                pinyin: v.pinyin,
                meaning: getVocabMeaning(v, uiLang),
                lessonId: lesson.lesson_id,
                outcome: ok ? 'pass' : 'wrong',
                enrollInReview: !ok,
              });
              onSignal('review_done');
            }}
          />
        )}
        {listTab === 'W_SPEAK_DECK' && (
          <SpeakDeckExercise
            items={lessonVocab.slice(0, 8).map((v) => ({
              zh: v.word,
              pinyin: v.pinyin,
              vi: getVocabMeaning(v, 'vi'),
              en: getVocabMeaning(v, 'en'),
            }))}
            showPinyinGlobal={showPinyin}
            lessonId={lesson.lesson_id}
            onRate={(item, rating) => {
              logAttempt({
                skill: 'speaking',
                exType: 'W_SPEAK_DECK',
                lessonId: lesson.lesson_id,
                itemId: item.zh,
                correct: rating !== 'again',
              });
            }}
            onFinishDeck={() => onSignal('review_done')}
          />
        )}
        {listTab === 'W_WRITE_BLIND' && blindWord && (
          <div className="card stack-md">
            <div className="row-wrap" style={{ gap: 6 }}>
              {lessonVocab.slice(0, 8).map((v, i) => (
                <button
                  key={v.word_group_id}
                  type="button"
                  className={`sm ${i === blindIdx ? 'primary' : ''}`}
                  onClick={() => setBlindIdx(i)}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            <WordBlindWriter
              key={blindWord.word_group_id}
              word={blindWord.word}
              meaning={getVocabMeaning(blindWord, uiLang)}
              pinyin={blindWord.pinyin}
              hanViet={uiLang === 'vi' ? blindWord.han_viet : undefined}
              showPinyin={showPinyin}
              onComplete={(ok) => {
                logAttempt({ skill: 'characters', exType: 'W_WRITE_BLIND', lessonId: lesson.lesson_id, itemId: blindWord.word_group_id, correct: ok });
                markMastery({
                  itemId: blindWord.word_group_id,
                  kind: 'vocab',
                  glyph: blindWord.word,
                  pinyin: blindWord.pinyin,
                  meaning: getVocabMeaning(blindWord, uiLang),
                  lessonId: lesson.lesson_id,
                  outcome: ok ? 'pass' : 'wrong',
                  enrollInReview: !ok,
                });
                if (ok) onSignal('review_done');
              }}
            />
          </div>
        )}
      </div>
    );
  }

  const step = randomDeck[stepIdx];
  const pct = Math.round((Math.min(stepIdx, randomDeck.length) / Math.max(1, randomDeck.length)) * 100);

  return (
    <div className="duo-stage" style={{ maxWidth: 620 }}>
      <div className="row-between">
        <div className="progress-track" style={{ flex: 1 }}>
          <div className="progress-fill jade" style={{ width: `${pct}%` }} />
        </div>
        <div className="row" style={{ gap: 6, flexShrink: 0 }}>
          <button
            type="button"
            className="ghost icon-only"
            title={tr(uiLang, 'Trộn bộ thẻ mới', 'Shuffle new deck')}
            aria-label={tr(uiLang, 'Trộn bộ thẻ mới', 'Shuffle new deck')}
            onClick={() => {
              scoredStepsRef.current.clear();
              tracker.reset();
              setSeed((s) => s + 1);
              setStepIdx(0);
              setPickedIdx(null);
            }}
          >
            <Shuffle size={14} />
          </button>
          <div className="segmented">
            <button type="button" className="active" onClick={() => setViewMode('random')}>
              {tr(uiLang, 'Thẻ ngẫu nhiên', 'Random Mix')}
            </button>
            <button type="button" onClick={() => setViewMode('list')}>
              {tr(uiLang, 'Danh sách', 'List')}
            </button>
          </div>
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
            setStepIdx(0);
            setPickedIdx(null);
          }}
          onShuffle={() => {
            scoredStepsRef.current.clear();
            tracker.reset();
            setSeed((s) => s + 1);
            setStepIdx(0);
            setPickedIdx(null);
          }}
        />
      ) : step.kind === 'c06' ? (
        <div key={`rv-c06-${stepIdx}`} className="duo-card">
          <div className="row-between">
            <span className="pill">{tr(uiLang, 'Nhận diện chữ Hán', 'Character Recognition')}</span>
            <button type="button" className="ghost icon-only" onClick={() => speakChinese(step.char.char)}>
              <Volume2 size={15} />
            </button>
          </div>
          <div className="zh" style={{ fontSize: 72, fontWeight: 800, textAlign: 'center', lineHeight: 1.1 }}>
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
                    logAttempt({ skill: 'characters', exType: 'C06', lessonId: lesson.lesson_id, itemId: step.char.char_id, correct: opt.correct });
                    markMastery({
                      itemId: step.char.char_id,
                      kind: 'character',
                      glyph: step.char.char,
                      pinyin: step.char.pinyin,
                      meaning: getCharMeaning(step.char, uiLang),
                      lessonId: lesson.lesson_id,
                      outcome: opt.correct ? 'pass' : 'wrong',
                    });
                  }}
                >
                  <div style={{ fontWeight: 800 }}>{getCharMeaning(opt.entry, uiLang)}</div>
                  {showPinyin && opt.entry.pinyin && (
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ice-dark)' }}>{opt.entry.pinyin}</div>
                  )}
                  {uiLang === 'vi' && opt.entry.han_viet && (
                    <div className="muted" style={{ fontSize: 12 }}>Hán Việt: {opt.entry.han_viet}</div>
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
      ) : step.kind === 'listen' ? (
        <div key={`rv-ls-${stepIdx}`} className="duo-card">
          <div className="row-between">
            <span className="pill">{tr(uiLang, 'Nghe & chọn nghĩa', 'Listen & Choose Meaning')}</span>
          </div>
          <div style={{ textAlign: 'center', padding: '6px 0' }}>
            <button
              type="button"
              className="primary"
              style={{ width: 64, height: 64, borderRadius: '50%', padding: 0 }}
              onClick={() => speakChinese(step.vocab.word)}
              aria-label={tr(uiLang, 'Nghe từ', 'Listen')}
            >
              <Volume2 size={24} />
            </button>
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
                    logAttempt({ skill: 'listening', exType: 'W_LISTEN_MEANING', lessonId: lesson.lesson_id, itemId: step.vocab.word_group_id, correct: opt.correct });
                    markMastery({
                      itemId: step.vocab.word_group_id,
                      kind: 'vocab',
                      glyph: step.vocab.word,
                      pinyin: step.vocab.pinyin,
                      meaning: getVocabMeaning(step.vocab, uiLang),
                      lessonId: lesson.lesson_id,
                      outcome: opt.correct ? 'pass' : 'wrong',
                    });
                  }}
                >
                  <span>{getVocabMeaning(opt.entry, uiLang)}</span>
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
      ) : step.kind === 'build' ? (
        <div key={`rv-bd-${stepIdx}`} className="duo-card">
          <InlineListenBuild
            item={step.item}
            onDone={(ok) => {
              recordStepOnce(stepIdx, ok);
              logAttempt({ skill: 'grammar', exType: 'listen_to_build_hanzi', lessonId: lesson.lesson_id, itemId: step.item.zh, correct: ok });
              if (!ok) {
                markMastery({
                  itemId: `build_${lesson.lesson_id}_${step.item.zh}`,
                  kind: 'sentence',
                  glyph: step.item.zh,
                  meaning: tr(uiLang, 'Ghép câu theo âm thanh', 'Listen and build sentence'),
                  lessonId: lesson.lesson_id,
                  outcome: 'wrong',
                  enrollInReview: true,
                });
              }
              if (ok) scheduleAutoAdvance(1000);
            }}
          />
        </div>
      ) : step.kind === 'write' ? (
        <div key={`rv-wr-${stepIdx}`} className="duo-card">
          <div className="row-between">
            <span className="pill">{tr(uiLang, 'Viết từ từ trí nhớ', 'Write Word from Memory')}</span>
            <button
              type="button"
              className="ghost sm"
              onClick={() => {
                recordStepOnce(stepIdx, false);
                markMastery({
                  itemId: step.vocab.word_group_id,
                  kind: 'vocab',
                  glyph: step.vocab.word,
                  pinyin: step.vocab.pinyin,
                  meaning: getVocabMeaning(step.vocab, uiLang),
                  lessonId: lesson.lesson_id,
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
            word={step.vocab.word}
            meaning={getVocabMeaning(step.vocab, uiLang)}
            pinyin={step.vocab.pinyin}
            hanViet={uiLang === 'vi' ? step.vocab.han_viet : undefined}
            mnemonics={step.mnemonics}
            showPinyin={showPinyin}
            onComplete={(ok) => {
              recordStepOnce(stepIdx, ok);
              logAttempt({ skill: 'characters', exType: 'W_WRITE_BLIND', lessonId: lesson.lesson_id, itemId: step.vocab.word_group_id, correct: ok });
              markMastery({
                itemId: step.vocab.word_group_id,
                kind: 'vocab',
                glyph: step.vocab.word,
                pinyin: step.vocab.pinyin,
                meaning: getVocabMeaning(step.vocab, uiLang),
                lessonId: lesson.lesson_id,
                outcome: ok ? 'pass' : 'wrong',
              });
              if (ok) scheduleAutoAdvance(950);
            }}
          />
        </div>
      ) : (
        <div key={`rv-mt-${stepIdx}`}>
          <MatchingExercise
            title={tr(uiLang, 'Ghép từ vựng', 'Match Vocabulary')}
            pairs={step.items.map((v) => ({
              id: v.word_group_id,
              leftZh: v.word,
              leftSub: showPinyin ? v.pinyin : undefined,
              rightText: getVocabMeaning(v, uiLang),
            }))}
            onAllMatched={() => scheduleAutoAdvance(900)}
            onPairResult={(id, ok) => {
              tracker.record(ok);
              logAttempt({ skill: 'reading', exType: 'R05', lessonId: lesson.lesson_id, itemId: id, correct: ok });
              if (!ok) {
                const v = step.items.find((x) => x.word_group_id === id);
                if (v) {
                  markMastery({
                    itemId: v.word_group_id,
                    kind: 'vocab',
                    glyph: v.word,
                    pinyin: v.pinyin,
                    meaning: getVocabMeaning(v, uiLang),
                    lessonId: lesson.lesson_id,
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
