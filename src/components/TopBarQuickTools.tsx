import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, NotebookPen, X } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import {
  ERROR_CATEGORIES,
  type ErrorSkill,
} from '../data/learnerDb';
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
  const { upsertNote, upsertErrorLog, uiLang } = useLearner();
  const [openPanel, setOpenPanel] = useState<'note' | 'error' | null>(null);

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

  return (
    <>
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
