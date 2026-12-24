import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Fish, NotebookPen, Send, X } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import {
  ERROR_CATEGORIES,
  type ErrorSkill,
  type QaItemRecord,
} from '../data/learnerDb';
import { BearLoadingBar } from './BearLoadingBar';
import { QaExerciseBlock } from '../pages/AskQuestionPage';
import { playCorrect } from '../utils/soundEngine';
import { getErrorCategoryLabel, getErrorSkillText, tr } from '../utils/i18n';

const EMOJIS = [
  '🇨🇳', '🇻🇳', '🏮', '🐉', '🐼', '🥟', '🍵', '🎋', '🧧', '🪭',
  '🏯', '🥢', '🥮', '🀄', '🪷', '🌸', '✨', '💡', '📌', '🎧', '🎯', '⭐',
];

const SKILLS: ErrorSkill[] = ['listening', 'speaking', 'reading', 'writing'];

export function TopBarQuickTools({
  lessonId,
  contextLabel,
  defaultSkill = 'reading',
}: {
  lessonId?: string;
  contextLabel?: string;
  defaultSkill?: ErrorSkill;
}) {
  const { upsertNote, upsertErrorLog, askAndSaveQuestion, uiLang } = useLearner();
  const [openPanel, setOpenPanel] = useState<'note' | 'error' | 'ask' | null>(null);

  const [qaInput, setQaInput] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);
  const [latestQa, setLatestQa] = useState<QaItemRecord | null>(null);

  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');

  const [errSkill, setErrSkill] = useState<ErrorSkill>(defaultSkill);
  const [errCategory, setErrCategory] = useState<string>(ERROR_CATEGORIES[defaultSkill][0]);
  const [problem, setProblem] = useState('');
  const [fix, setFix] = useState('');
  const [takeaway, setTakeaway] = useState('');

  useEffect(() => {
    setErrSkill(defaultSkill);
    const cats = ERROR_CATEGORIES[defaultSkill];
    setErrCategory((prev) => (cats.includes(prev) ? prev : cats[0]));
  }, [defaultSkill]);

  useEffect(() => {
    if (!openPanel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPanel(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openPanel]);

  const handleSaveNote = async () => {
    if (!noteBody.trim()) return;
    await upsertNote({
      id: `note_${Date.now()}`,
      title: noteTitle.trim() || contextLabel || tr(uiLang, 'Ghi chú nhanh', 'Quick Note'),
      content: noteBody.trim(),
      lessonId,
      contextLabel,
    });
    playCorrect();
    setNoteTitle('');
    setNoteBody('');
    setOpenPanel(null);
  };

  const handleSaveError = async () => {
    if (!problem.trim() && !fix.trim()) return;
    await upsertErrorLog({
      id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      skill: errSkill,
      category: errCategory,
      problem: problem.trim(),
      fix: fix.trim(),
      takeaway: takeaway.trim(),
      lessonId,
      contextLabel,
    });
    playCorrect();
    setProblem('');
    setFix('');
    setTakeaway('');
    setOpenPanel(null);
  };

  const handleAskQuestion = async () => {
    const q = qaInput.trim();
    if (!q || qaLoading) return;
    setQaLoading(true);
    setQaError(null);
    try {
      const created = await askAndSaveQuestion({ question: q, lessonId, contextLabel });
      playCorrect();
      setLatestQa(created);
      setQaInput('');
    } catch (e) {
      setQaError(e instanceof Error ? e.message : String(e));
    } finally {
      setQaLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className={`topbar-tool-btn ${openPanel === 'ask' ? 'active' : ''}`}
        onClick={() => setOpenPanel((p) => (p === 'ask' ? null : 'ask'))}
        title={tr(uiLang, 'Đặt câu hỏi', 'Ask a Question')}
        aria-label={tr(uiLang, 'Đặt câu hỏi', 'Ask a Question')}
      >
        <Fish size={17} />
      </button>

      <button
        type="button"
        className={`topbar-tool-btn ${openPanel === 'note' ? 'active' : ''}`}
        onClick={() => setOpenPanel((p) => (p === 'note' ? null : 'note'))}
        title={tr(uiLang, 'Ghi chú nhanh', 'Quick note')}
        aria-label={tr(uiLang, 'Ghi chú nhanh', 'Quick note')}
      >
        <NotebookPen size={17} />
      </button>

      <button
        type="button"
        className={`topbar-tool-btn ${openPanel === 'error' ? 'active' : ''}`}
        onClick={() => setOpenPanel((p) => (p === 'error' ? null : 'error'))}
        title={tr(uiLang, 'Ghi lỗi', 'Log error')}
        aria-label={tr(uiLang, 'Ghi lỗi', 'Log error')}
      >
        <AlertCircle size={17} />
      </button>

      {openPanel === 'ask' &&
        createPortal(
          <div
            className="topbar-popover"
            role="dialog"
            style={{ maxHeight: '82vh', overflowY: 'auto' }}
            aria-label={tr(uiLang, 'Đặt câu hỏi', 'Ask a Question')}
          >
            <div className="row-between">
              <div className="row" style={{ gap: 7 }}>
                <Fish size={16} />
                <strong>{tr(uiLang, 'Đặt câu hỏi', 'Ask a Question')}</strong>
              </div>
              <button
                type="button"
                className="ghost icon-only"
                onClick={() => setOpenPanel(null)}
                aria-label={tr(uiLang, 'Đóng', 'Close')}
              >
                <X size={16} />
              </button>
            </div>

            <textarea
              rows={3}
              placeholder={tr(uiLang, 'Bạn muốn hỏi gì?', 'What would you like to ask?')}
              value={qaInput}
              disabled={qaLoading}
              onChange={(e) => setQaInput(e.target.value)}
            />

            {qaLoading && (
              <BearLoadingBar
                compact
                label={tr(uiLang, 'Đang tạo ghi chú & 3 bài tập...', 'Generating note & 3 exercises...')}
              />
            )}

            {qaError && (
              <div className="feedback-banner err" style={{ fontSize: 13 }}>
                {qaError}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="primary sm"
                disabled={!qaInput.trim() || qaLoading}
                onClick={handleAskQuestion}
              >
                <Send size={14} /> {tr(uiLang, 'Gửi', 'Ask')}
              </button>
            </div>

            {latestQa && (
              <div className="stack-sm" style={{ paddingTop: 6, borderTop: '1px solid var(--divider)' }}>
                <strong style={{ fontSize: 14.5 }}>{latestQa.title}</strong>
                <div
                  className="card-flat"
                  style={{
                    whiteSpace: 'pre-line',
                    fontSize: 13.5,
                    lineHeight: 1.6,
                    background: 'var(--ice-mist)',
                  }}
                >
                  {latestQa.note}
                </div>
                <QaExerciseBlock qaId={latestQa.id} exercises={latestQa.exercises} />
              </div>
            )}
          </div>,
          document.body
        )}

      {openPanel === 'note' &&
        createPortal(
          <div className="topbar-popover" role="dialog" aria-label={tr(uiLang, 'Ghi chú nhanh', 'Quick note')}>
            <div className="row-between">
              <div className="row" style={{ gap: 7 }}>
                <NotebookPen size={16} />
                <strong>{tr(uiLang, 'Ghi chú nhanh', 'Quick note')}</strong>
              </div>
              <button
                type="button"
                className="ghost icon-only"
                onClick={() => setOpenPanel(null)}
                aria-label={tr(uiLang, 'Đóng', 'Close')}
              >
                <X size={16} />
              </button>
            </div>

            {contextLabel && (
              <div className="muted" style={{ fontSize: 13 }}>
                {contextLabel}
              </div>
            )}

            <input
              type="text"
              placeholder={tr(uiLang, 'Tiêu đề (tùy chọn)...', 'Title (optional)...')}
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
            />

            <div className="emoji-toolbar">
              {EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  className="emoji-chip"
                  onClick={() => setNoteBody((prev) => `${prev}${prev ? ' ' : ''}${em} `)}
                >
                  {em}
                </button>
              ))}
            </div>

            <textarea
              rows={4}
              placeholder={tr(uiLang, 'Viết ghi chú, cách đọc hoặc ví dụ...', 'Write a quick note, pronunciation cue, or example...')}
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="ghost" onClick={() => setOpenPanel(null)}>
                {tr(uiLang, 'Hủy', 'Cancel')}
              </button>
              <button
                type="button"
                className="primary"
                disabled={!noteBody.trim()}
                onClick={handleSaveNote}
              >
                {tr(uiLang, 'Lưu ghi chú', 'Save note')}
              </button>
            </div>
          </div>,
          document.body
        )}

      {openPanel === 'error' &&
        createPortal(
          <div className="topbar-popover" role="dialog" aria-label={tr(uiLang, 'Danh sách lỗi', 'Error Log')}>
            <div className="row-between">
              <div className="row" style={{ gap: 7 }}>
                <AlertCircle size={16} />
                <strong>{tr(uiLang, 'Danh sách lỗi', 'Error Log')}</strong>
              </div>
              <button
                type="button"
                className="ghost icon-only"
                onClick={() => setOpenPanel(null)}
                aria-label={tr(uiLang, 'Đóng', 'Close')}
              >
                <X size={16} />
              </button>
            </div>

            {contextLabel && (
              <div className="muted" style={{ fontSize: 13 }}>
                {contextLabel}
              </div>
            )}

            <div className="stack-xs">
              <div className="eyebrow">{tr(uiLang, 'Kỹ năng', 'Skill')}</div>
              <div className="segmented">
                {SKILLS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={errSkill === s ? 'active' : ''}
                    onClick={() => {
                      setErrSkill(s);
                      setErrCategory(ERROR_CATEGORIES[s][0]);
                    }}
                  >
                    {getErrorSkillText(s, uiLang)}
                  </button>
                ))}
              </div>
            </div>

            <div className="stack-xs">
              <div className="eyebrow">{tr(uiLang, 'Phân loại', 'Category')}</div>
              <div className="row-wrap" style={{ gap: 6 }}>
                {ERROR_CATEGORIES[errSkill].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`sm ${errCategory === cat ? 'primary' : ''}`}
                    style={{ borderRadius: 999 }}
                    onClick={() => setErrCategory(cat)}
                  >
                    {getErrorCategoryLabel(cat, uiLang)}
                  </button>
                ))}
              </div>
            </div>

            <div className="stack-xs">
              <div className="eyebrow">{tr(uiLang, 'Lỗi gặp phải', 'The Problem')}</div>
              <textarea
                rows={2}
                value={problem}
                onChange={(e) => setProblem(e.target.value)}
              />
            </div>

            <div className="stack-xs">
              <div className="eyebrow">{tr(uiLang, 'Cách sửa', 'The Fix')}</div>
              <textarea
                rows={2}
                value={fix}
                onChange={(e) => setFix(e.target.value)}
              />
            </div>

            <div className="stack-xs">
              <div className="eyebrow">{tr(uiLang, 'Ghi nhớ', 'The Takeaway')}</div>
              <input
                type="text"
                value={takeaway}
                onChange={(e) => setTakeaway(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="ghost" onClick={() => setOpenPanel(null)}>
                {tr(uiLang, 'Hủy', 'Cancel')}
              </button>
              <button
                type="button"
                className="primary"
                disabled={!problem.trim() && !fix.trim()}
                onClick={handleSaveError}
              >
                {tr(uiLang, 'Lưu lỗi', 'Save error')}
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
