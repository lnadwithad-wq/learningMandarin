import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, Eye, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import type {
  ComprehensiveExercisesPage,
  GuideBonusPage,
  PronunciationDrillsPage,
  PronunciationRulesPage,
  SpeakDeckPage,
} from '../../types/hsk';
import { useLearner } from '../../context/LearnerContext';
import { getCharMeaning, lookupChar } from '../../data/hskLoader';
import { AudioTrackPlayer } from '../AudioTrackPlayer';
import { MatchingExercise } from '../exercises/MatchingExercise';
import { ToneDrillC11 } from '../exercises/MultipleChoiceExercises';
import { SpeakDeckExercise } from '../exercises/SpeakDeckExercise';
import { FreezeDragCloze } from '../exercises/FreezeDragCloze';
import { BearLoadingBar } from '../BearLoadingBar';
import { ExtraWordsExBSection, SoundsWarmupSection } from './ExtraPracticePages';
import { speakChinese } from '../../utils/audioEngine';
import { playCorrect, playPop, playWrong } from '../../utils/soundEngine';
import type { SentenceGradeResult } from '../../utils/aiGrader';
import { pickText, tr } from '../../utils/i18n';

interface PersistedPicBatch {
  drafts: Record<string, string>;
  grades?: Record<string, SentenceGradeResult>;
  selfOverride?: Record<string, 'pass' | 'review'>;
  frozen?: boolean;
}

/** Part 2.1: Comprehensive Exercises */
export function ComprehensiveExercisesView({
  page,
  lessonId,
  onSignal,
}: {
  page: ComprehensiveExercisesPage;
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

  const picKey = `${page.page_id}:pics`;
  const picState = (snapshot.exerciseState[picKey] as PersistedPicBatch | undefined) ?? {
    drafts: {},
  };
  const [picRevealed, setPicRevealed] = useState<Record<string, boolean>>({});
  const [showFeedback, setShowFeedback] = useState(true);

  const banks =
    page.cloze_banks && page.cloze_banks.length > 0
      ? page.cloze_banks
      : page.cloze_bank
      ? [page.cloze_bank]
      : [];
  const pics = page.describe_pictures ?? [];
  const isGradingBatch = gradingJobs[picKey]?.status === 'running';
  const isFrozen = Boolean(picState.frozen && picState.grades);

  const updateDraft = (id: string, val: string) => {
    if (isFrozen) return;
    setExerciseState(picKey, {
      ...picState,
      drafts: { ...picState.drafts, [id]: val },
    });
  };

  const handleBatchGrade = async () => {
    if (pics.length === 0 || isGradingBatch || isFrozen) return;
    await runBatchSentenceGrading({
      jobKey: picKey,
      label: tr(uiLang, 'Chấm mô tả tình huống', 'Grading situation descriptions'),
      lessonId,
      items: pics.map((dp) => ({
        item_id: dp.id,
        prompt: dp.template_zh || dp.sample_answer_zh,
        sampleAnswer: dp.sample_answer_zh,
        userSentence: picState.drafts[dp.id] || '',
      })),
      onResultsReady: () => {
        onSignal('describe_done');
      },
    });
  };

  const handleSelfMark = (dp: { id: string; template_zh?: string; sample_answer_zh: string }, verdict: 'pass' | 'review') => {
    playPop();
    setExerciseState(picKey, {
      ...picState,
      selfOverride: { ...(picState.selfOverride || {}), [dp.id]: verdict },
    });
    markMastery({
      itemId: `sent_${picKey}_${dp.id}`,
      kind: 'sentence',
      glyph: dp.sample_answer_zh,
      meaning: dp.template_zh || dp.sample_answer_zh,
      lessonId,
      outcome: verdict === 'pass' ? 'pass' : 'wrong',
      enrollInReview: verdict === 'review',
    });
  };

  const anyWritten = pics.some((dp) => Boolean((picState.drafts[dp.id] || '').trim()));

  return (
    <div className="stack-lg">
      {banks.map((bank, bankIdx) => (
        <FreezeDragCloze
          key={`cloze_${bankIdx}`}
          storageKey={`${page.page_id}:cloze_${bankIdx}`}
          title={
            bank.title
              ? uiLang === 'en'
                ? bank.title
                    .replace('Điền từ vào chỗ trống (Phần 1)', 'Fill in the Blanks (Part 1)')
                    .replace('Điền từ vào chỗ trống (Phần 2)', 'Fill in the Blanks (Part 2)')
                : bank.title
              : tr(uiLang, 'Điền từ vào chỗ trống', 'Fill in the Blanks')
          }
          subtitle={tr(
            uiLang,
            'Kéo thả từ bên trên vào ô trống (từ đã thả sẽ khóa lại; bấm ô đã điền để tháo)',
            'Drag or click words above into each blank (placed words lock; click a filled blank to remove)'
          )}
          options={bank.options.map((o) => ({ key: o.key, label: o.zh, speakText: o.zh }))}
          items={bank.items.map((it, idx) => ({
            id: it.id,
            labelPrefix: `${idx + 1}.`,
            prompt: it.prompt_zh,
            answer: it.answer,
          }))}
          onChecked={(results) => {
            let allRight = true;
            for (const r of results) {
              if (!r.correct) allRight = false;
              logAttempt({
                skill: 'reading',
                exType: 'comprehensive_exercises',
                lessonId,
                itemId: `${page.page_id}_b${bankIdx}_${r.id}`,
                correct: r.correct,
              });
            }
            if (allRight) onSignal('cloze_done');
          }}
        />
      ))}

      {page.extra_words_ex_b && page.extra_words_ex_b.length > 0 && (
        <ExtraWordsExBSection
          blocks={page.extra_words_ex_b}
          storagePrefix={page.page_id}
          lessonId={lessonId}
          onDone={() => onSignal('words_ex_b_done')}
        />
      )}

      {pics.length > 0 && (
        <section className="card stack-md">
          <div className="row-between">
            <div>
              <h3>{tr(uiLang, 'Mô tả tình huống', 'Describe the Situation')}</h3>
              <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
                {tr(
                  uiLang,
                  'Viết trọn vẹn câu tiếng Trung (đúng ngữ pháp & ngữ nghĩa, có thể dùng lại câu đã học)',
                  'Write a complete Chinese sentence (grammatical and natural; learned dialogue sentences are welcome)'
                )}
              </div>
            </div>
            {isFrozen && (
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
            {pics.map((dp, i) => {
              const grade = picState.grades?.[dp.id];
              const selfMark = picState.selfOverride?.[dp.id];
              const effectivePass = selfMark ? selfMark === 'pass' : grade?.status === 'pass';

              return (
                <div
                  key={dp.id}
                  className="card-flat stack-sm"
                  style={{
                    background: !isFrozen
                      ? undefined
                      : effectivePass
                      ? 'var(--word-soft)'
                      : 'var(--rev-soft)',
                  }}
                >
                  <div className="row-between">
                    <span className="pill">
                      {tr(uiLang, 'Tình huống', 'Situation')} {i + 1}
                    </span>
                    {isFrozen && (
                      <div className="row" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className={`sm ${selfMark === 'pass' ? 'jade' : ''}`}
                          onClick={() => handleSelfMark(dp, 'pass')}
                        >
                          {tr(uiLang, 'Tự chấm: Đạt', 'Self-mark: Pass')}
                        </button>
                        <button
                          type="button"
                          className={`sm ${selfMark === 'review' ? 'pink' : ''}`}
                          onClick={() => handleSelfMark(dp, 'review')}
                        >
                          {tr(uiLang, 'Đưa vào Ôn tập', 'Add to Review')}
                        </button>
                      </div>
                    )}
                  </div>

                  {dp.template_zh && (
                    <div className="zh" style={{ fontSize: 17.5, fontWeight: 700 }}>
                      {dp.template_zh}
                    </div>
                  )}

                  <textarea
                    rows={2}
                    className="zh"
                    disabled={isFrozen || isGradingBatch}
                    style={{ fontSize: 16.5, width: '100%' }}
                    placeholder={tr(
                      uiLang,
                      'Viết trọn vẹn cả câu tiếng Trung của bạn...',
                      'Write your complete Chinese sentence...'
                    )}
                    value={picState.drafts[dp.id] || ''}
                    onChange={(e) => updateDraft(dp.id, e.target.value)}
                  />

                  {isFrozen && showFeedback && grade && (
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
                            aria-label={tr(uiLang, 'Nghe mẹo tiếng Trung', 'Listen to tip')}
                          >
                            <Volume2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Model answer ONLY unlocked after grading! */}
                  {isFrozen && (
                    <div>
                      <button
                        type="button"
                        className="sm"
                        onClick={() => setPicRevealed((p) => ({ ...p, [dp.id]: !p[dp.id] }))}
                      >
                        <Eye size={14} />{' '}
                        {picRevealed[dp.id]
                          ? tr(uiLang, 'Ẩn câu mẫu', 'Hide model answer')
                          : tr(uiLang, 'Xem câu mẫu', 'Show model answer')}
                      </button>
                      {picRevealed[dp.id] && (
                        <div className="mnemonic-yellow row-between" style={{ marginTop: 8 }}>
                          <span className="zh" style={{ fontSize: 16.5, fontWeight: 700 }}>
                            {tr(uiLang, 'Mẫu', 'Model')}: {dp.sample_answer_zh}
                          </span>
                          <button
                            type="button"
                            className="ghost icon-only"
                            onClick={() => speakChinese(dp.sample_answer_zh)}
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
              label={tr(uiLang, 'Đang chấm toàn bộ câu tình huống...', 'Grading all situations...')}
            />
          ) : !isFrozen ? (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="primary"
                disabled={!anyWritten}
                onClick={handleBatchGrade}
              >
                <Check size={15} /> {tr(uiLang, 'Chấm câu', 'Grade Sentences')}
              </button>
            </div>
          ) : (
            <div className="muted" style={{ fontSize: 12.5 }}>
              {tr(
                uiLang,
                'Đã chấm xong và khóa đáp án. Bạn có thể xem lại nhận xét, xem câu mẫu hoặc tự đánh dấu ở từng câu.',
                'Graded and locked. You can review feedback, check model answers, or self-mark each item.'
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/** Part 2.2: Speak Deck */
export function SpeakDeckPageView({
  page,
  lessonId,
  onSignal,
}: {
  page: SpeakDeckPage;
  lessonId: string;
  onSignal: (signal: string) => void;
}) {
  const { showPinyin, logAttempt } = useLearner();

  return (
    <SpeakDeckExercise
      items={page.deck_items}
      showPinyinGlobal={showPinyin}
      lessonId={lessonId}
      onRate={(item, rating) => {
        logAttempt({
          skill: 'speaking',
          exType: 'W_SPEAK_DECK',
          lessonId,
          itemId: item.zh,
          correct: rating !== 'again',
        });
      }}
      onFinishDeck={() => onSignal('speak_deck')}
    />
  );
}

/** Part 2.3: Guide, Tongue Twister, Cultural Bonus & Summary */
export function GuideBonusView({
  page,
  lessonId,
  onSignal,
}: {
  page: GuideBonusPage;
  lessonId: string;
  onSignal: (signal: string) => void;
}) {
  const { snapshot, setExerciseState, showPinyin, logAttempt, showToast, uiLang } = useLearner();
  const stateKey = `${page.page_id}:guide`;
  const persisted = (snapshot.exerciseState[stateKey] as
    | { checkedSummary?: Record<number, boolean>; bonusDone?: boolean }
    | undefined) ?? {};
  const checkedSummary = persisted.checkedSummary ?? {};
  const bonusDone = Boolean(persisted.bonusDone);

  const checklist =
    uiLang === 'en' && page.learning_summary?.checklist_en?.length
      ? page.learning_summary.checklist_en
      : page.learning_summary?.checklist_vi ?? [];

  const needsManualComplete = !page.tongue_twister && checklist.length === 0;

  return (
    <div className="stack-lg">
      {page.tongue_twister && (
        <section className="card stack-md">
          <h3>{tr(uiLang, 'Vè luyện âm', 'Tongue Twister')}</h3>
          <AudioTrackPlayer
            src={page.tongue_twister.audio}
            fallbackText={page.tongue_twister.lines.map((l) => l.zh).join(' ')}
            onPlayed={() => onSignal('tongue_twister')}
          />
          <div className="stack-xs">
            {page.tongue_twister.lines.map((line, i) => (
              <div key={i} className="card-flat row-between">
                <div className="stack-xs" style={{ gap: 2 }}>
                  <div className="zh" style={{ fontSize: 19, fontWeight: 800 }}>
                    {line.zh}
                  </div>
                  {showPinyin && (
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ice-dark)' }}>
                      {line.pinyin}
                    </div>
                  )}
                  <div className="muted" style={{ fontSize: 13.5 }}>
                    {pickText(uiLang, line.vi, line.en)}
                  </div>
                </div>
                <button
                  type="button"
                  className="ghost icon-only"
                  onClick={() => {
                    speakChinese(line.zh);
                    logAttempt({
                      skill: 'speaking',
                      exType: 'tongue_twister',
                      lessonId,
                      correct: true,
                    });
                    onSignal('tongue_twister');
                  }}
                  aria-label={tr(uiLang, 'Nghe câu', 'Listen')}
                >
                  <Volume2 size={15} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {page.bonus_content && (
        <section className="card stack-xs">
          <div className="eyebrow">{tr(uiLang, 'Góc văn hóa', 'Cultural Note')}</div>
          <h3>
            <span className="zh">{page.bonus_content.title_zh}</span>:{' '}
            {pickText(uiLang, page.bonus_content.title_vi, page.bonus_content.title_en)}
          </h3>
          <p style={{ fontSize: 14.5, lineHeight: 1.65, marginTop: 4 }}>
            {pickText(uiLang, page.bonus_content.note_vi, page.bonus_content.note_en)}
          </p>
        </section>
      )}

      {page.classroom_activity_guide && (
        <section className="card stack-sm">
          <div className="row" style={{ gap: 7 }}>
            <Sparkles size={15} style={{ color: 'var(--ice-dark)' }} />
            <h3>{tr(uiLang, 'Thực hành giao tiếp', 'Conversation Practice')}</h3>
          </div>
          <p style={{ fontSize: 14.5 }}>
            {pickText(uiLang, page.classroom_activity_guide.vi, page.classroom_activity_guide.en)}
          </p>
          {page.classroom_activity_guide.ai_roleplay_prompt && (
            <div className="card-flat row-between" style={{ gap: 10 }}>
              <span className="muted" style={{ fontSize: 13 }}>
                {page.classroom_activity_guide.ai_roleplay_prompt}
              </span>
              <button
                type="button"
                className="sm"
                style={{ flexShrink: 0 }}
                onClick={() => {
                  navigator.clipboard
                    ?.writeText(page.classroom_activity_guide!.ai_roleplay_prompt!)
                    .then(() => showToast(tr(uiLang, 'Đã sao chép prompt', 'Prompt copied')));
                }}
              >
                <Copy size={13} /> {tr(uiLang, 'Sao chép', 'Copy')}
              </button>
            </div>
          )}
        </section>
      )}

      {page.learning_summary && checklist.length > 0 && (
        <section className="card stack-md">
          <h3>{tr(uiLang, 'Tổng kết tự kiểm tra', 'Self-Check Summary')}</h3>
          <div className="stack-xs">
            {checklist.map((item, idx) => {
              const checked = Boolean(checkedSummary[idx]);
              return (
                <button
                  key={idx}
                  type="button"
                  className="card-flat row"
                  style={{
                    justifyContent: 'flex-start',
                    textAlign: 'left',
                    background: checked ? 'var(--word-soft)' : undefined,
                    borderColor: checked ? 'var(--word)' : undefined,
                  }}
                  onClick={() => {
                    playPop();
                    const next = { ...checkedSummary, [idx]: !checkedSummary[idx] };
                    setExerciseState(stateKey, { ...persisted, checkedSummary: next });
                    if (Object.values(next).filter(Boolean).length >= checklist.length) {
                      onSignal('summary_done');
                    }
                  }}
                >
                  <CheckCircle2
                    size={17}
                    style={{ color: checked ? 'var(--word)' : 'var(--muted)', flexShrink: 0 }}
                  />
                  <span style={{ fontSize: 14, fontWeight: 700 }}>{item}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {needsManualComplete && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className={bonusDone ? 'jade' : 'primary'}
            onClick={() => {
              playCorrect();
              setExerciseState(stateKey, { ...persisted, bonusDone: true });
              onSignal('bonus_viewed');
            }}
          >
            <CheckCircle2 size={15} />{' '}
            {bonusDone
              ? tr(uiLang, 'Đã hoàn thành', 'Completed')
              : tr(uiLang, 'Đánh dấu đã đọc xong', 'Mark as Read')}
          </button>
        </div>
      )}
    </div>
  );
}

/** Part 3.1: Pronunciation Rules */
export function PronunciationRulesView({
  page,
  onSignal,
}: {
  page: PronunciationRulesPage;
  onSignal: (signal: string) => void;
}) {
  const { uiLang } = useLearner();
  return (
    <div className="stack-lg">
      {page.audio && (
        <AudioTrackPlayer src={page.audio} onPlayed={() => onSignal('pron_rules')} />
      )}

      {page.sections.map((sec, idx) => (
        <section key={idx} className="card stack-md">
          <h3>{pickText(uiLang, sec.title, sec.title_en)}</h3>
          <p style={{ fontSize: 14.5, lineHeight: 1.65 }}>
            {pickText(uiLang, sec.explanation_vi, sec.explanation_en)}
          </p>

          {sec.initials && sec.initials.length > 0 && (
            <div className="stack-xs">
              <div className="eyebrow">{tr(uiLang, 'Thanh mẫu', 'Initials')}</div>
              <div className="row-wrap" style={{ gap: 6 }}>
                {sec.initials.map((ini) => (
                  <span key={ini} className="pill" style={{ fontSize: 14, padding: '4px 11px' }}>
                    {ini}
                  </span>
                ))}
              </div>
            </div>
          )}

          {sec.finals && sec.finals.length > 0 && (
            <div className="stack-xs">
              <div className="eyebrow">{tr(uiLang, 'Vận mẫu', 'Finals')}</div>
              <div className="row-wrap" style={{ gap: 6 }}>
                {sec.finals.map((fin) => (
                  <span key={fin} className="pill pill-comp" style={{ fontSize: 13.5, padding: '4px 10px' }}>
                    {fin}
                  </span>
                ))}
              </div>
            </div>
          )}

          {sec.examples && sec.examples.length > 0 && (
            <div className="row-wrap" style={{ gap: 8 }}>
              {sec.examples.map((ex, eIdx) => {
                const textToSpeak = ex.char || ex.zh || ex.syllable || '';
                return (
                  <button
                    key={eIdx}
                    type="button"
                    className="card-flat"
                    style={{ padding: '9px 14px', minWidth: 80, flexDirection: 'column' }}
                    onClick={() => speakChinese(textToSpeak)}
                  >
                    {(ex.char || ex.zh) && (
                      <span className="zh" style={{ fontSize: 21, fontWeight: 800 }}>
                        {ex.char || ex.zh}
                      </span>
                    )}
                    <span style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--ice-dark)' }}>
                      {ex.syllable || ex.pinyin}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {sec.tone_drill_syllables && sec.tone_drill_syllables.length > 0 && (
            <div className="stack-xs">
              <div className="eyebrow">{tr(uiLang, 'Thanh điệu', 'Tones')}</div>
              <div className="row-wrap" style={{ gap: 7 }}>
                {sec.tone_drill_syllables.map((syl, sIdx) => (
                  <span
                    key={sIdx}
                    className="card-flat"
                    style={{ padding: '6px 12px', fontWeight: 800, fontSize: 14.5 }}
                  >
                    {syl}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

/** Part 3.2: Pronunciation Drills (Nghe & Phân biệt + Luyện nói) */
export function PronunciationDrillsView({
  page,
  lessonId,
  onSignal,
}: {
  page: PronunciationDrillsPage;
  lessonId: string;
  onSignal: (signal: string) => void;
}) {
  const { master, showPinyin, logAttempt, uiLang } = useLearner();
  if (!master) return null;

  const speakItems: Array<{ zh: string; pinyin?: string; vi: string; en?: string }> = [];
  const seenZh = new Set<string>();
  const addSpeak = (item: { zh: string; pinyin?: string; vi: string; en?: string }) => {
    const clean = item.zh.trim();
    if (!clean || seenZh.has(clean)) return;
    seenZh.add(clean);
    speakItems.push(item);
  };

  for (const ex of page.exercises) {
    if (ex.exType === 'C11' && ex.target_char_ids) {
      for (const id of ex.target_char_ids) {
        const ch = lookupChar(master, id);
        if (ch) {
          addSpeak({
            zh: ch.char,
            pinyin: ch.pinyin,
            vi: getCharMeaning(ch, 'vi'),
            en: getCharMeaning(ch, 'en'),
          });
        }
      }
    }
  }
  if (page.sounds_warmup) {
    for (const it of page.sounds_warmup.tone_marks ?? []) {
      addSpeak({ zh: it.zh, pinyin: it.answer, vi: it.vi || it.en || it.zh, en: it.en || it.vi || it.zh });
    }
    for (const it of page.sounds_warmup.similar_syllables ?? []) {
      addSpeak({ zh: it.zh, vi: it.vi || it.en || it.zh, en: it.en || it.vi || it.zh });
    }
    for (const it of page.sounds_warmup.tone_sandhi ?? []) {
      addSpeak({ zh: it.zh, vi: it.vi || it.en || it.zh, en: it.en || it.vi || it.zh });
    }
  }

  return (
    <div className="stack-lg">
      {page.audio && (
        <AudioTrackPlayer src={page.audio} onPlayed={() => onSignal('pron_drills')} />
      )}

      {page.sounds_warmup && (
        <SoundsWarmupSection
          warmup={page.sounds_warmup}
          storageKey={`${page.page_id}:sounds_warmup`}
          lessonId={lessonId}
          onDone={() => onSignal('sounds_warmup')}
        />
      )}

      {page.exercises.map((ex, idx) => {
        if (ex.exType === 'C11' && ex.target_char_ids) {
          const chars = ex.target_char_ids
            .map((id) => lookupChar(master, id))
            .filter((c): c is NonNullable<typeof c> => Boolean(c));
          return (
            <ToneDrillC11
              key={idx}
              chars={chars}
              onAnswer={(ch, correct) => {
                logAttempt({
                  skill: 'listening',
                  exType: 'C11',
                  lessonId,
                  itemId: ch.char_id,
                  correct,
                });
                onSignal('c11');
              }}
            />
          );
        }

        if (ex.exType === 'WB_DIALOGUE_MATCH' && ex.items) {
          return (
            <MatchingExercise
              key={idx}
              title={tr(uiLang, 'Nghe & Phân biệt', 'Listen & Match')}
              subtitle={tr(uiLang, 'Chọn hội thoại phù hợp với tình huống', 'Match each dialogue to its situation')}
              pairs={ex.items.map((it, i) => ({
                id: `wbd_${i}`,
                leftZh: it.answer,
                rightText: pickText(uiLang, it.prompt_vi, it.prompt_en),
              }))}
              onAllMatched={(hadMistake) => {
                logAttempt({
                  skill: 'listening',
                  exType: 'WB_DIALOGUE_MATCH',
                  lessonId,
                  correct: !hadMistake,
                });
                onSignal('wb_match');
              }}
            />
          );
        }

        return null;
      })}

      {speakItems.length > 0 && (
        <section className="card stack-md">
          <h3>{tr(uiLang, 'Luyện nói các từ vừa học', 'Speak These Words')}</h3>
          <SpeakDeckExercise
            items={speakItems}
            showPinyinGlobal={showPinyin}
            lessonId={lessonId}
            onRate={(item, rating) => {
              logAttempt({
                skill: 'speaking',
                exType: 'W_SPEAK_PHONETICS',
                lessonId,
                itemId: item.zh,
                correct: rating !== 'again',
              });
            }}
            onFinishDeck={() => onSignal('pron_speak_done')}
          />
        </section>
      )}
    </div>
  );
}
