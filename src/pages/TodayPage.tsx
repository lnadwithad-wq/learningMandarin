import React, { useMemo, useState } from 'react';
import { ArrowRight, Pause, Play, Plus } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import { getDueReviewSummary } from '../data/learnerDb';
import { formatPosVi, getCharMeaning, getComponentMeaning, getVocabMeaning, lookupChar, lookupComponent, lookupVocab } from '../data/hskLoader';
import { formatDuration, type NavTab } from '../components/Sidebar';
import { formatPosEn, pickText, tr } from '../utils/i18n';

const QUICK_EMOJIS = [
  '🇨🇳', '🇻🇳', '🏮', '🐉', '🐼', '🥟', '🍵', '🎋', '🧧', '🪭',
  '🏯', '🥢', '🥮', '🀄', '🪷', '🌸', '✨', '💡', '📌', '🎧', '🎯', '⭐',
];

interface TodayPageProps {
  onNavigate: (tab: NavTab) => void;
  onOpenLesson: (lessonId: string, partId?: string, pageId?: string) => void;
}

export function TodayPage({ onNavigate, onOpenLesson }: TodayPageProps) {
  const {
    manifest,
    master,
    snapshot,
    timerRunning,
    todayTotalSeconds,
    toggleTimer,
    addQuickNote,
    uiLang,
  } = useLearner();

  const [quickTitle, setQuickTitle] = useState('');
  const [quickBody, setQuickBody] = useState('');

  const hsk1 = manifest?.courses.find((c) => c.course_id === 'hsk1');
  const lastLoc = snapshot.lastLocation;

  const continueLesson = useMemo(() => {
    if (!manifest) return null;
    if (lastLoc) {
      for (const c of manifest.courses) {
        const found = c.lessons.find((l) => l.lesson_id === lastLoc.lessonId);
        if (found) return found;
      }
    }
    return hsk1?.lessons[0] ?? null;
  }, [manifest, hsk1, lastLoc]);

  const continuePct = useMemo(() => {
    if (!continueLesson) return 0;
    const done = Object.values(snapshot.pageProgress).filter(
      (p) => p.lessonId === continueLesson.lesson_id && p.completed
    ).length;
    return Math.min(100, Math.round((done / Math.max(1, continueLesson.page_count)) * 100));
  }, [continueLesson, snapshot.pageProgress]);

  const due = useMemo(() => getDueReviewSummary(snapshot), [snapshot]);

  const recentMastery = useMemo(
    () =>
      Object.values(snapshot.mastery)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 6),
    [snapshot.mastery]
  );

  const handleAddQuick = async () => {
    const cleanBody = quickBody.trim();
    if (!cleanBody) return;
    await addQuickNote(cleanBody, quickTitle.trim());
    setQuickTitle('');
    setQuickBody('');
  };

  return (
    <div className="page-content stack-lg">
      {/* Greeting + Timer (matches advanced-english-v4 Today exactly) */}
      <div className="row-between">
        <h1 className="zh">欢迎回来！</h1>
        <div className="row">
          <div className="pill" style={{ padding: '7px 14px', fontSize: 13 }}>
            {tr(uiLang, 'Hôm nay', 'Today')}: {formatDuration(todayTotalSeconds)}
          </div>
          <button
            type="button"
            className={timerRunning ? '' : 'primary'}
            onClick={toggleTimer}
          >
            {timerRunning ? <Pause size={15} /> : <Play size={15} />}
            {timerRunning
              ? tr(uiLang, 'Tạm dừng', 'Pause')
              : tr(uiLang, 'Bắt đầu đếm giờ', 'Start study timer')}
          </button>
        </div>
      </div>

      {/* Single clean Continue Studying card */}
      {continueLesson && (
        <section
          className="card surface-char"
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <div className="stack-xs">
            <div className="eyebrow">{tr(uiLang, 'Tiếp tục học', 'Continue Studying')}</div>
            <h2 className="zh" style={{ fontSize: 20 }}>
              {tr(uiLang, 'Bài', 'Lesson')} {String(continueLesson.lesson_no).padStart(2, '0')}: {continueLesson.title.zh}
            </h2>
            <p className="muted" style={{ fontSize: 14 }}>
              {pickText(uiLang, continueLesson.title.vi, continueLesson.title.en)}
              {lastLoc && lastLoc.lessonId === continueLesson.lesson_id
                ? ` — ${lastLoc.pageLabel}`
                : ''}
            </p>
            <div style={{ marginTop: 4 }}>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${continuePct}%` }} />
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="primary"
              onClick={() =>
                onOpenLesson(
                  continueLesson.lesson_id,
                  lastLoc?.lessonId === continueLesson.lesson_id ? lastLoc.partId : undefined,
                  lastLoc?.lessonId === continueLesson.lesson_id ? lastLoc.pageId : undefined
                )
              }
            >
              {tr(uiLang, 'Tiếp tục học', 'Continue')} <ArrowRight size={15} />
            </button>
          </div>
        </section>
      )}

      {/* "What else I learned today" note card with soft emoji bar */}
      <section className="card stack-sm">
        <div className="eyebrow">{tr(uiLang, 'Hôm nay mình học thêm gì', 'What Else I Learned Today')}</div>
        <input
          type="text"
          placeholder={tr(uiLang, 'Tiêu đề (tùy chọn)...', 'Title (optional)...')}
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
        />
        <div className="emoji-toolbar">
          {QUICK_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              className="emoji-chip"
              onClick={() => setQuickBody((prev) => `${prev}${prev ? ' ' : ''}${em} `)}
            >
              {em}
            </button>
          ))}
        </div>
        <textarea
          rows={3}
          placeholder={tr(
            uiLang,
            'Ghi chú nhanh, mẹo nhớ chữ Hán, câu ví dụ hoặc cách phát âm...',
            'Write a quick note, character tip, pronunciation cue, or example sentence...'
          )}
          value={quickBody}
          onChange={(e) => setQuickBody(e.target.value)}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="primary"
            disabled={!quickBody.trim()}
            onClick={handleAddQuick}
          >
            <Plus size={15} /> {tr(uiLang, 'Thêm ghi chú', 'Add note')}
          </button>
        </div>
      </section>

      {/* Unified Review Card */}
      <section className="card stack-sm">
        <div className="eyebrow">{tr(uiLang, 'Ôn tập hôm nay', 'Your Review')}</div>
        {due.totalDue === 0 ? (
          <p style={{ fontSize: 15, fontWeight: 700 }}>
            {tr(uiLang, 'Hôm nay bạn không có mục nào cần ôn.', 'You have no items due for review today.')}
          </p>
        ) : (
          <div className="row-between" style={{ alignItems: 'center', gap: 14 }}>
            <div className="stack-xs">
              <p style={{ fontSize: 16, fontWeight: 800 }}>
                {tr(
                  uiLang,
                  `Bạn có ${due.totalDue} mục cần ôn hôm nay.`,
                  `You have ${due.totalDue} item${due.totalDue === 1 ? '' : 's'} to review today.`
                )}
              </p>
              <div className="row-wrap" style={{ gap: 6 }}>
                {due.dueRadicals.length > 0 && (
                  <span className="pill pill-comp">
                    {due.dueRadicals.length} {tr(uiLang, 'bộ thủ', 'radicals')}
                  </span>
                )}
                {due.dueChars.length > 0 && (
                  <span className="pill pill-char">
                    {due.dueChars.length} {tr(uiLang, 'chữ Hán', 'characters')}
                  </span>
                )}
                {due.dueVocab.length > 0 && (
                  <span className="pill pill-word">
                    {due.dueVocab.length} {tr(uiLang, 'từ vựng', 'vocabulary')}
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
                {due.dueNotes.length + due.dueQuick.length > 0 && (
                  <span className="pill">
                    {due.dueNotes.length + due.dueQuick.length} {tr(uiLang, 'ghi chú', 'notes')}
                  </span>
                )}
                {due.dueErrors.length > 0 && (
                  <span className="pill pill-rev">
                    {due.dueErrors.length} {tr(uiLang, 'lỗi', 'errors')}
                  </span>
                )}
              </div>
            </div>
            <button type="button" className="primary" onClick={() => onNavigate('review')}>
              {tr(uiLang, 'Bắt đầu ôn', "Let's review")} <ArrowRight size={15} />
            </button>
          </div>
        )}
      </section>

      {/* Recent Learning */}
      <section className="card stack-md">
        <div className="row-between">
          <div className="eyebrow">{tr(uiLang, 'Học gần đây', 'Recent Learning')}</div>
          <button type="button" className="ghost sm" onClick={() => onNavigate('inventory')}>
            {tr(uiLang, 'Xem lưu trữ', 'Browse inventory')}
          </button>
        </div>
        {recentMastery.length === 0 ? (
          <p className="muted" style={{ fontSize: 14 }}>
            {tr(
              uiLang,
              'Những chữ Hán, bộ thủ và từ vựng bạn học sẽ tự động hiện ở đây.',
              'Characters, radicals, and vocabulary you study will automatically appear here.'
            )}
          </p>
        ) : (
          <div className="stack-xs">
            {recentMastery.map((m) => {
              let resolvedMeaning = m.meaning ? (uiLang === 'en' ? formatPosEn(m.meaning) : formatPosVi(m.meaning)) : '';
              if (master) {
                if (m.kind === 'vocab') {
                  const v = lookupVocab(master, m.itemId);
                  if (v) resolvedMeaning = getVocabMeaning(v, uiLang);
                } else if (m.kind === 'character') {
                  const c = lookupChar(master, m.itemId);
                  if (c) resolvedMeaning = getCharMeaning(c, uiLang);
                } else if (m.kind === 'radical') {
                  const r = lookupComponent(master, m.itemId);
                  if (r) resolvedMeaning = getComponentMeaning(r, uiLang);
                }
              }
              return (
                <div
                  key={m.itemId}
                  className="card-flat row-between"
                  style={{ cursor: m.lessonId ? 'pointer' : 'default' }}
                  onClick={() => m.lessonId && onOpenLesson(m.lessonId)}
                >
                  <div>
                    <strong className="zh" style={{ fontSize: 17 }}>
                      {m.glyph}
                    </strong>
                    {resolvedMeaning && (
                      <div className="muted" style={{ fontSize: 13 }}>
                        {resolvedMeaning}
                      </div>
                    )}
                  </div>
                  <span className={`mastery-dot stage-${m.stage}`}>0{m.stage}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
