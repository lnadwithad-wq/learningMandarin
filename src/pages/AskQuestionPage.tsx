import React, { useState } from 'react';
import { Check, Fish, RotateCcw, Send, Trash2 } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import type { QaExerciseItem, QaItemRecord } from '../data/learnerDb';
import { BearLoadingBar } from '../components/BearLoadingBar';
import { playCorrect, playWrong } from '../utils/soundEngine';
import { tr } from '../utils/i18n';

function parseOpt(raw: string, idx: number): { key: string; text: string } {
  const m = String(raw).trim().match(/^([A-D])[.、\s:]+(.+)$/i);
  if (m) return { key: m[1].toUpperCase(), text: m[2].trim() };
  const fallbackKey = ['A', 'B', 'C', 'D'][idx] || String(idx + 1);
  return { key: fallbackKey, text: String(raw).trim() };
}

export function QaExerciseBlock({
  qaId,
  exercises,
}: {
  qaId: string;
  exercises: QaExerciseItem[];
}) {
  const { snapshot, setExerciseState, uiLang } = useLearner();
  const stateKey = `qa_ex:${qaId}`;
  const persisted = (snapshot.exerciseState[stateKey] as
    | { answers: Record<number, string>; checked: boolean }
    | undefined) ?? { answers: {}, checked: false };

  const answers = persisted.answers || {};
  const checked = Boolean(persisted.checked);

  if (!exercises || exercises.length === 0) return null;

  const answeredCount = Object.keys(answers).length;
  const correctCount = exercises.filter(
    (ex, idx) => answers[idx] === ex.answer.toUpperCase()
  ).length;

  return (
    <div className="stack-sm" style={{ paddingTop: 6, borderTop: '1px solid var(--divider)' }}>
      {exercises.map((ex, idx) => {
        const picked = answers[idx];
        const isRight = checked && picked === ex.answer.toUpperCase();
        return (
          <div
            key={idx}
            className="card-flat stack-xs"
            style={{
              background: !checked
                ? undefined
                : isRight
                ? 'var(--word-soft)'
                : 'var(--rev-soft)',
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.55 }}>
              {idx + 1}. {ex.question}
            </div>
            <div className="stack-xs" style={{ gap: 6 }}>
              {ex.options.map((rawOpt, oIdx) => {
                const opt = parseOpt(rawOpt, oIdx);
                const isAnswer = opt.key === ex.answer.toUpperCase();
                const isPicked = picked === opt.key;
                const cls = !checked
                  ? isPicked
                    ? 'primary'
                    : ''
                  : isAnswer
                  ? 'jade'
                  : isPicked
                  ? 'pink'
                  : '';
                return (
                  <button
                    key={opt.key}
                    type="button"
                    className={`sm ${cls}`}
                    style={{ justifyContent: 'flex-start', textAlign: 'left', padding: '7px 12px' }}
                    disabled={checked}
                    onClick={() =>
                      setExerciseState(stateKey, {
                        answers: { ...answers, [idx]: opt.key },
                        checked: false,
                      })
                    }
                  >
                    <strong>{opt.key}.</strong>
                    <span className="zh" style={{ fontSize: 14.5 }}>
                      {opt.text}
                    </span>
                  </button>
                );
              })}
            </div>
            {checked && ex.explanation && (
              <div className="muted" style={{ fontSize: 12.8, paddingTop: 2 }}>
                {ex.explanation}
              </div>
            )}
          </div>
        );
      })}

      <div className="row-between">
        <button
          type="button"
          className="ghost icon-only"
          onClick={() => setExerciseState(stateKey, { answers: {}, checked: false })}
          aria-label={tr(uiLang, 'Làm lại', 'Reset')}
        >
          <RotateCcw size={14} />
        </button>

        {checked ? (
          <span className={`pill ${correctCount === exercises.length ? 'pill-word' : 'pill-rev'}`}>
            {correctCount}/{exercises.length}
          </span>
        ) : (
          <button
            type="button"
            className="primary sm"
            disabled={answeredCount < exercises.length}
            onClick={() => {
              setExerciseState(stateKey, { answers, checked: true });
              if (correctCount === exercises.length) playCorrect();
              else playWrong();
            }}
          >
            <Check size={14} /> {tr(uiLang, 'Kiểm tra', 'Check')}
          </button>
        )}
      </div>
    </div>
  );
}

export function AskQuestionPage() {
  const { snapshot, askAndSaveQuestion, removeQaItem, uiLang } = useLearner();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const items: QaItemRecord[] = snapshot.qaItems ?? [];

  const handleAsk = async () => {
    const q = question.trim();
    if (!q || loading) return;
    setLoading(true);
    setError(null);
    try {
      await askAndSaveQuestion({ question: q });
      playCorrect();
      setQuestion('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-content stack-lg">
      <div className="row" style={{ gap: 10 }}>
        <Fish size={24} style={{ color: 'var(--ice-dark)' }} />
        <h1>{tr(uiLang, 'Đặt câu hỏi', 'Ask a Question')}</h1>
      </div>

      <section className="card stack-sm">
        <textarea
          rows={3}
          placeholder={tr(
            uiLang,
            'Bạn muốn hỏi gì? (VD: Phân biệt 不 và 没, hoặc giải thích một câu tiếng Trung...)',
            'What would you like to ask? (e.g. Difference between 不 and 没, or explain a sentence...)'
          )}
          value={question}
          disabled={loading}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              void handleAsk();
            }
          }}
        />

        {loading && (
          <BearLoadingBar
            label={tr(uiLang, 'Đang tạo ghi chú & 3 bài tập...', 'Generating note & 3 exercises...')}
          />
        )}

        {error && (
          <div className="feedback-banner err" style={{ fontSize: 13.5 }}>
            {error}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="primary"
            disabled={!question.trim() || loading}
            onClick={handleAsk}
          >
            <Send size={14} /> {tr(uiLang, 'Gửi câu hỏi', 'Ask')}
          </button>
        </div>
      </section>

      {items.length > 0 && (
        <div className="stack-md">
          {items.map((item) => (
            <article key={item.id} className="card stack-md">
              <div className="row-between" style={{ alignItems: 'flex-start', gap: 10 }}>
                <div className="stack-xs" style={{ gap: 2 }}>
                  <h3 style={{ fontSize: 16.5 }}>{item.title || item.question}</h3>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {item.question}
                  </div>
                </div>
                <button
                  type="button"
                  className="ghost icon-only"
                  onClick={() => removeQaItem(item.id)}
                  aria-label={tr(uiLang, 'Xóa', 'Delete')}
                >
                  <Trash2 size={14} />
                </button>
              </div>

              <div
                className="card-flat"
                style={{
                  whiteSpace: 'pre-line',
                  fontSize: 14.2,
                  lineHeight: 1.65,
                  background: 'var(--ice-mist)',
                }}
              >
                {item.note}
              </div>

              <QaExerciseBlock qaId={item.id} exercises={item.exercises} />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
