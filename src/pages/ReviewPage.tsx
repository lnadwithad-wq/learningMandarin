import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Eye, RotateCcw, Volume2 } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import { getDueReviewSummary, type MasteryRecord } from '../data/learnerDb';
import { useDeckTracker } from '../hooks/useDeckTracker';
import {
  formatPosVi,
  getCharMeaning,
  getComponentMeaning,
  getVocabMeaning,
  lookupChar,
  lookupCharByGlyph,
  lookupComponent,
  lookupVocab,
} from '../data/hskLoader';
import { formatPosEn, getErrorCategoryLabel, tr } from '../utils/i18n';
import { speakChinese } from '../utils/audioEngine';
import { playCorrect, playPop, playWrong } from '../utils/soundEngine';
import { DeckSummaryCard } from '../components/DeckSummaryCard';

const PASS_HOLD_MS = 1150;

export function ReviewPage() {
  const {
    master,
    snapshot,
    uiLang,
    markMastery,
    reviewNote,
    reviewQuickNote,
    reviewErrorLog,
    reviewQaItem,
    resolveConfusable,
  } = useLearner();

  const due = useMemo(() => getDueReviewSummary(snapshot), [snapshot]);
  const [revealed, setRevealed] = useState(false);
  const [holdingCardId, setHoldingCardId] = useState<string | null>(null);
  const [holdingRows, setHoldingRows] = useState<Record<string, boolean>>({});
  const [revealedErrors, setRevealedErrors] = useState<Record<string, boolean>>({});
  const [revealedQa, setRevealedQa] = useState<Record<string, boolean>>({});
  const timersRef = useRef<number[]>([]);
  const tracker = useDeckTracker();

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const dueCards: MasteryRecord[] = [
    ...due.dueSpeaking,
    ...due.dueRadicals,
    ...due.dueChars,
    ...due.dueVocab,
    ...due.dueGrammar,
    ...due.dueSentences,
  ];
  const currentCard = dueCards[0];

  const handleRateCard = async (outcome: 'wrong' | 'close' | 'pass') => {
    if (!currentCard || holdingCardId) return;

    if (outcome === 'wrong') {
      playWrong();
      tracker.record(false);
      setRevealed(false);
      await markMastery({
        itemId: currentCard.itemId,
        kind: currentCard.kind,
        glyph: currentCard.glyph,
        pinyin: currentCard.pinyin,
        meaning: currentCard.meaning,
        lessonId: currentCard.lessonId,
        outcome: 'wrong',
      });
      return;
    }

    // 1.15s sage-green confirmation hold before gliding out of Due Today
    playCorrect();
    tracker.record(true);
    const targetCard = currentCard;
    const isLast = dueCards.length === 1;
    setHoldingCardId(targetCard.itemId);

    const tid = window.setTimeout(async () => {
      await markMastery({
        itemId: targetCard.itemId,
        kind: targetCard.kind,
        glyph: targetCard.glyph,
        pinyin: targetCard.pinyin,
        meaning: targetCard.meaning,
        lessonId: targetCard.lessonId,
        outcome,
        allowSameDayAdvance: false,
      });
      setHoldingCardId(null);
      setRevealed(false);
      if (isLast) {
        tracker.finish();
      }
    }, PASS_HOLD_MS);
    timersRef.current.push(tid);
  };

  const holdThenRun = (rowKey: string, outcome: 'pass' | 'wrong' | 'snooze', fn: () => Promise<void>) => {
    if (holdingRows[rowKey]) return;
    if (outcome === 'pass') {
      playCorrect();
      setHoldingRows((p) => ({ ...p, [rowKey]: true }));
      const tid = window.setTimeout(async () => {
        await fn();
        setHoldingRows((p) => {
          const next = { ...p };
          delete next[rowKey];
          return next;
        });
      }, PASS_HOLD_MS);
      timersRef.current.push(tid);
    } else {
      if (outcome === 'wrong') playWrong();
      else playPop();
      void fn();
    }
  };

  const kindLabel = (kind: MasteryRecord['kind']) => {
    switch (kind) {
      case 'radical':
        return tr(uiLang, 'Bộ thủ', 'Radical');
      case 'character':
        return tr(uiLang, 'Chữ Hán', 'Character');
      case 'grammar':
        return tr(uiLang, 'Ngữ pháp', 'Grammar');
      case 'speaking':
        return tr(uiLang, 'Luyện nói', 'Speaking');
      case 'sentence':
        return tr(uiLang, 'Viết câu', 'Sentence');
      default:
        return tr(uiLang, 'Từ vựng', 'Vocabulary');
    }
  };

  const resolveCardMeaning = (card: MasteryRecord): string => {
    if (master) {
      if (card.kind === 'vocab') {
        const v = lookupVocab(master, card.itemId);
        if (v) return getVocabMeaning(v, uiLang);
      } else if (card.kind === 'character') {
        const c = lookupChar(master, card.itemId) || lookupCharByGlyph(master, card.glyph);
        if (c) return getCharMeaning(c, uiLang);
      } else if (card.kind === 'radical') {
        const r = lookupComponent(master, card.itemId);
        if (r) return getComponentMeaning(r, uiLang);
      }
    }
    const localized = uiLang === 'en' ? card.meaningEn || card.meaning : card.meaningVi || card.meaning;
    if (!localized) return '';
    return uiLang === 'en' ? formatPosEn(localized) : formatPosVi(localized);
  };

  return (
    <div className="page-content stack-lg">
      <div className="row-between">
        <h1>{tr(uiLang, 'Ôn tập', 'Review')}</h1>
        <div className="row-wrap" style={{ gap: 6 }}>
          <span className="pill pill-comp">
            {due.dueRadicals.length} {tr(uiLang, 'bộ thủ', 'radicals')}
          </span>
          <span className="pill pill-char">
            {due.dueChars.length} {tr(uiLang, 'chữ Hán', 'chars')}
          </span>
          <span className="pill pill-word">
            {due.dueVocab.length} {tr(uiLang, 'từ vựng', 'vocab')}
          </span>
          {due.dueGrammar.length > 0 && (
            <span className="pill pill-comp">
              {due.dueGrammar.length} {tr(uiLang, 'ngữ pháp', 'grammar')}
            </span>
          )}
          {due.dueSpeaking.length > 0 && (
            <span className="pill pill-rev">
              {due.dueSpeaking.length} {tr(uiLang, 'luyện nói', 'speaking')}
            </span>
          )}
          {due.dueSentences.length > 0 && (
            <span className="pill">
              {due.dueSentences.length} {tr(uiLang, 'câu', 'sentences')}
            </span>
          )}
          <span className="pill">
            {due.dueNotes.length + due.dueQuick.length} {tr(uiLang, 'ghi chú', 'notes')}
          </span>
          {due.dueErrors.length > 0 && (
            <span className="pill pill-rev">
              {due.dueErrors.length} {tr(uiLang, 'lỗi', 'errors')}
            </span>
          )}
        </div>
      </div>

      {/* Main Mixed Card Review */}
      {currentCard ? (
        <section
          className={`card surface-char stack-md ${
            holdingCardId === currentCard.itemId ? 'review-hold-pass' : ''
          }`}
          style={{ textAlign: 'center', padding: 28 }}
        >
          <div className="row-between">
            <span
              className={`pill ${
                currentCard.kind === 'radical' || currentCard.kind === 'grammar'
                  ? 'pill-comp'
                  : currentCard.kind === 'character'
                  ? 'pill-char'
                  : currentCard.kind === 'speaking'
                  ? 'pill-rev'
                  : 'pill-word'
              }`}
            >
              {kindLabel(currentCard.kind)}
            </span>
            <span className="muted" style={{ fontSize: 13, fontWeight: 700 }}>
              {tr(uiLang, `Còn ${dueCards.length} thẻ cần ôn`, `${dueCards.length} cards left`)}
            </span>
          </div>

          <div style={{ padding: '16px 0' }}>
            <div
              className="zh"
              style={{
                fontSize: currentCard.glyph.length > 6 ? 34 : 66,
                fontWeight: 800,
                lineHeight: 1.25,
              }}
            >
              {currentCard.glyph}
            </div>
            {currentCard.kind !== 'radical' && (
              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="sm"
                  onClick={() => speakChinese(currentCard.glyph)}
                >
                  <Volume2 size={15} /> {tr(uiLang, 'Nghe phát âm', 'Listen')}
                </button>
              </div>
            )}
          </div>

          {!revealed ? (
            <div>
              <button type="button" className="primary" onClick={() => setRevealed(true)}>
                <Eye size={16} /> {tr(uiLang, 'Hiện đáp án', 'Show answer')}
              </button>
            </div>
          ) : (
            <div className="stack-md">
              <div className="card-flat stack-xs" style={{ background: 'rgba(255,255,255,0.92)' }}>
                {currentCard.pinyin && (
                  <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--ice-dark)' }}>
                    {currentCard.pinyin}
                  </div>
                )}
                <div style={{ fontSize: 17, fontWeight: 800 }}>
                  {resolveCardMeaning(currentCard)}
                </div>
              </div>

              <div className="three-col">
                <button
                  type="button"
                  className="pink"
                  disabled={Boolean(holdingCardId)}
                  onClick={() => handleRateCard('wrong')}
                >
                  {tr(uiLang, 'Quên', 'Forgot')}
                </button>
                <button
                  type="button"
                  className="amber"
                  disabled={Boolean(holdingCardId)}
                  onClick={() => handleRateCard('close')}
                >
                  {tr(uiLang, 'Hơi phân vân', 'Unsure')}
                </button>
                <button
                  type="button"
                  className="jade"
                  disabled={Boolean(holdingCardId)}
                  onClick={() => handleRateCard('pass')}
                >
                  {tr(uiLang, 'Nhớ rõ', 'Know well')}
                </button>
              </div>
            </div>
          )}
        </section>
      ) : tracker.total > 0 ? (
        <DeckSummaryCard
          correct={tracker.correct}
          total={tracker.total}
          elapsedSeconds={tracker.getElapsedSeconds()}
          maxStreak={tracker.maxStreak}
          onRetry={() => tracker.reset()}
        />
      ) : (
        <section className="card surface-word stack-sm" style={{ textAlign: 'center', padding: 34 }}>
          <div style={{ margin: '0 auto', color: 'var(--word)' }}>
            <CheckCircle2 size={40} />
          </div>
          <h2>{tr(uiLang, 'Không còn thẻ nào cần ôn hôm nay!', 'All caught up for today!')}</h2>
        </section>
      )}

      {/* Due Quick Notes & Notebook Notes */}
      {(due.dueQuick.length > 0 || due.dueNotes.length > 0) && (
        <section className="card stack-md">
          <div className="eyebrow">{tr(uiLang, 'Ghi chú đến hạn ôn hôm nay', 'Notes due today')}</div>
          <div className="stack-sm">
            {due.dueQuick.map((q) => {
              const rKey = `q_${q.id}`;
              return (
                <div
                  key={q.id}
                  className={`card-flat row-between ${holdingRows[rKey] ? 'review-hold-pass' : ''}`}
                >
                  <div>
                    {q.title && <div style={{ fontWeight: 800, fontSize: 14 }}>{q.title}</div>}
                    <span style={{ fontWeight: 600 }}>{q.text}</span>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="sm"
                      disabled={Boolean(holdingRows[rKey])}
                      onClick={() => holdThenRun(rKey, 'wrong', () => reviewQuickNote(q.id, 'wrong'))}
                    >
                      {tr(uiLang, 'Đặt lại', 'Reset')}
                    </button>
                    <button
                      type="button"
                      className="sm"
                      disabled={Boolean(holdingRows[rKey])}
                      onClick={() => holdThenRun(rKey, 'snooze', () => reviewQuickNote(q.id, 'snooze'))}
                    >
                      {tr(uiLang, 'Mai ôn', 'Tomorrow')}
                    </button>
                    <button
                      type="button"
                      className="jade sm"
                      disabled={Boolean(holdingRows[rKey])}
                      onClick={() => holdThenRun(rKey, 'pass', () => reviewQuickNote(q.id, 'pass'))}
                    >
                      {tr(uiLang, 'Đã ôn', 'Reviewed')}
                    </button>
                  </div>
                </div>
              );
            })}
            {due.dueNotes.map((n) => {
              const rKey = `n_${n.id}`;
              return (
                <div
                  key={n.id}
                  className={`card-flat row-between ${holdingRows[rKey] ? 'review-hold-pass' : ''}`}
                >
                  <div>
                    <strong>{n.title}</strong>
                    <div className="muted" style={{ fontSize: 13 }}>{n.content}</div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="sm"
                      disabled={Boolean(holdingRows[rKey])}
                      onClick={() => holdThenRun(rKey, 'wrong', () => reviewNote(n.id, 'wrong'))}
                    >
                      {tr(uiLang, 'Đặt lại', 'Reset')}
                    </button>
                    <button
                      type="button"
                      className="sm"
                      disabled={Boolean(holdingRows[rKey])}
                      onClick={() => holdThenRun(rKey, 'snooze', () => reviewNote(n.id, 'snooze'))}
                    >
                      {tr(uiLang, 'Mai ôn', 'Tomorrow')}
                    </button>
                    <button
                      type="button"
                      className="jade sm"
                      disabled={Boolean(holdingRows[rKey])}
                      onClick={() => holdThenRun(rKey, 'pass', () => reviewNote(n.id, 'pass'))}
                    >
                      {tr(uiLang, 'Đã ôn', 'Reviewed')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Due Error Logs — Recall Flip Cards (Problem on front -> Reveal Fix & Takeaway) */}
      {due.dueErrors.length > 0 && (
        <section className="card stack-md">
          <div className="eyebrow">{tr(uiLang, 'Danh sách lỗi cần ôn hôm nay', 'Errors due today')}</div>
          <div className="stack-sm">
            {due.dueErrors.map((e) => {
              const rKey = `e_${e.id}`;
              const isRev = Boolean(revealedErrors[e.id]);
              return (
                <div
                  key={e.id}
                  className={`card-flat stack-sm ${holdingRows[rKey] ? 'review-hold-pass' : ''}`}
                >
                  <div className="row-between">
                    <span className="pill pill-rev">{getErrorCategoryLabel(e.category, uiLang)}</span>
                    {e.contextLabel && (
                      <span className="muted" style={{ fontSize: 12 }}>
                        {e.contextLabel}
                      </span>
                    )}
                  </div>
                  <div style={{ color: 'var(--rev-ink)', fontWeight: 800, fontSize: 15.5 }}>
                    {e.problem}
                  </div>
                  {!isRev ? (
                    <div>
                      <button
                        type="button"
                        className="sm primary"
                        onClick={() => setRevealedErrors((p) => ({ ...p, [e.id]: true }))}
                      >
                        <Eye size={14} /> {tr(uiLang, 'Hiện cách sửa', 'Show fix')}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div style={{ color: 'var(--word-ink)', fontWeight: 700, fontSize: 14.5 }}>
                        → {e.fix}
                      </div>
                      {e.takeaway && (
                        <div className="muted" style={{ fontSize: 13 }}>
                          {tr(uiLang, 'Ghi nhớ:', 'Takeaway:')} {e.takeaway}
                        </div>
                      )}
                      <div className="row" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="pink sm"
                          disabled={Boolean(holdingRows[rKey])}
                          onClick={() => {
                            setRevealedErrors((p) => ({ ...p, [e.id]: false }));
                            holdThenRun(rKey, 'wrong', () => reviewErrorLog(e.id, 'wrong'));
                          }}
                        >
                          {tr(uiLang, 'Vẫn khó', 'Still tricky')}
                        </button>
                        <button
                          type="button"
                          className="sm"
                          disabled={Boolean(holdingRows[rKey])}
                          onClick={() => holdThenRun(rKey, 'snooze', () => reviewErrorLog(e.id, 'snooze'))}
                        >
                          {tr(uiLang, 'Mai ôn', 'Tomorrow')}
                        </button>
                        <button
                          type="button"
                          className="jade sm"
                          disabled={Boolean(holdingRows[rKey])}
                          onClick={() => holdThenRun(rKey, 'pass', () => reviewErrorLog(e.id, 'pass'))}
                        >
                          {tr(uiLang, 'Đã nhớ', 'Got it')}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Due Q&A Notes */}
      {due.dueQa.length > 0 && (
        <section className="card stack-md">
          <div className="eyebrow">{tr(uiLang, 'Câu hỏi cần ôn', 'Questions to review')}</div>
          <div className="stack-sm">
            {due.dueQa.map((q) => {
              const rKey = `qa_${q.id}`;
              const isRev = Boolean(revealedQa[q.id]);
              return (
                <div
                  key={q.id}
                  className={`card-flat stack-sm ${holdingRows[rKey] ? 'review-hold-pass' : ''}`}
                >
                  <div style={{ fontWeight: 800, fontSize: 15.5 }}>{q.title || q.question}</div>
                  {q.title && q.question !== q.title && (
                    <div className="muted" style={{ fontSize: 13 }}>
                      {q.question}
                    </div>
                  )}
                  {!isRev ? (
                    <div>
                      <button
                        type="button"
                        className="sm primary"
                        onClick={() => setRevealedQa((p) => ({ ...p, [q.id]: true }))}
                      >
                        <Eye size={14} /> {tr(uiLang, 'Hiện ghi chú', 'Show note')}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div
                        style={{
                          whiteSpace: 'pre-line',
                          fontSize: 14,
                          lineHeight: 1.6,
                        }}
                      >
                        {q.note}
                      </div>
                      <div className="row" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="pink sm"
                          disabled={Boolean(holdingRows[rKey])}
                          onClick={() => {
                            setRevealedQa((p) => ({ ...p, [q.id]: false }));
                            holdThenRun(rKey, 'wrong', () => reviewQaItem(q.id, 'wrong'));
                          }}
                        >
                          {tr(uiLang, 'Quên', 'Forgot')}
                        </button>
                        <button
                          type="button"
                          className="sm"
                          disabled={Boolean(holdingRows[rKey])}
                          onClick={() => holdThenRun(rKey, 'snooze', () => reviewQaItem(q.id, 'snooze'))}
                        >
                          {tr(uiLang, 'Mai ôn', 'Tomorrow')}
                        </button>
                        <button
                          type="button"
                          className="jade sm"
                          disabled={Boolean(holdingRows[rKey])}
                          onClick={() => holdThenRun(rKey, 'pass', () => reviewQaItem(q.id, 'pass'))}
                        >
                          {tr(uiLang, 'Đã nhớ', 'Got it')}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Weakest Confusables Clearing List */}
      {Object.keys(snapshot.confusableMisses).length > 0 && (
        <section className="card surface-rev stack-md">
          <div className="eyebrow">
            {tr(uiLang, 'Chữ dễ nhầm cần phân biệt lại', 'Confusable characters to review')}
          </div>
          <div className="two-col">
            {Object.values(snapshot.confusableMisses).map((c) => {
              const chA = master ? lookupCharByGlyph(master, c.itemA) : null;
              const chB = master ? lookupCharByGlyph(master, c.itemB) : null;
              const enNote =
                chA && chB
                  ? `${chA.char} (${chA.pinyin}: ${getCharMeaning(chA, 'en')}) vs ${chB.char} (${chB.pinyin}: ${getCharMeaning(chB, 'en')})`
                  : '';
              return (
                <div key={c.pairKey} className="card-flat stack-xs">
                  <div className="row-between">
                    <strong className="zh" style={{ fontSize: 22 }}>
                      {c.itemA} ↔ {c.itemB}
                    </strong>
                    <button
                      type="button"
                      className="sm jade"
                      onClick={() => {
                        playCorrect();
                        resolveConfusable(c.pairKey);
                      }}
                    >
                      <RotateCcw size={13} /> {tr(uiLang, 'Đã phân biệt rõ', 'Resolved')}
                    </button>
                  </div>
                  {uiLang === 'vi' && c.noteVi && (
                    <div className="muted" style={{ fontSize: 13 }}>{c.noteVi}</div>
                  )}
                  {uiLang === 'en' && enNote && (
                    <div className="muted" style={{ fontSize: 13 }}>{enNote}</div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
