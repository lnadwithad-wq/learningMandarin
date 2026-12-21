import React, { useState } from 'react';
import { Bookmark, Plus, Trash2, Volume2 } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import { speakChinese } from '../utils/audioEngine';
import {
  getCharMeaning,
  getComponentMeaning,
  getVocabMeaning,
  lookupChar,
  lookupComponent,
  lookupVocab,
} from '../data/hskLoader';
import { tr } from '../utils/i18n';
import { TokenInspectorDrawer, type InspectorTarget } from '../components/TokenInspectorDrawer';

export function CollectionPage() {
  const { master, snapshot, uiLang, toggleSaved } = useLearner();
  const [inspector, setInspector] = useState<InspectorTarget | null>(null);
  const items = Object.values(snapshot.bookmarks).sort((a, b) => b.createdAt - a.createdAt);

  const kindLabel = (kind: string) => {
    if (kind === 'vocab') return tr(uiLang, 'Từ vựng', 'Vocabulary');
    if (kind === 'character') return tr(uiLang, 'Chữ Hán', 'Character');
    if (kind === 'radical') return tr(uiLang, 'Bộ thủ', 'Radical');
    if (kind === 'grammar') return tr(uiLang, 'Ngữ pháp', 'Grammar');
    return kind;
  };

  const resolveSubtitle = (bm: (typeof items)[number]) => {
    if (master) {
      if (bm.kind === 'vocab') {
        const v = lookupVocab(master, bm.id);
        if (v) return getVocabMeaning(v, uiLang);
      } else if (bm.kind === 'character') {
        const c = lookupChar(master, bm.id);
        if (c) return getCharMeaning(c, uiLang);
      } else if (bm.kind === 'radical') {
        const r = lookupComponent(master, bm.id);
        if (r) return getComponentMeaning(r, uiLang);
      }
    }
    return bm.subtitle;
  };

  return (
    <div className="page-content stack-lg">
      <h1>
        {tr(uiLang, 'Bộ sưu tập', 'Collection')} ({items.length})
      </h1>

      {items.length === 0 ? (
        <div className="card stack-xs" style={{ textAlign: 'center', padding: 36 }}>
          <div style={{ margin: '0 auto', color: 'var(--ice)' }}>
            <Bookmark size={36} />
          </div>
          <h3>{tr(uiLang, 'Bộ sưu tập đang trống', 'Your collection is empty')}</h3>
          <p className="muted">
            {tr(
              uiLang,
              'Bấm vào bất kỳ từ vựng hoặc chữ Hán nào trong bài học rồi chọn "Lưu vào Bộ sưu tập" để gom lại ở đây.',
              'Click any vocabulary word or character in a lesson and save it to build your collection here.'
            )}
          </p>
        </div>
      ) : (
        <div className="two-col">
          {items.map((bm) => (
            <div key={bm.key} className="card surface-char row-between">
              <div
                style={{ cursor: 'pointer', flex: 1 }}
                onClick={() => {
                  if (bm.kind === 'vocab') setInspector({ type: 'vocab', id: bm.id });
                  else if (bm.kind === 'character') setInspector({ type: 'char', id: bm.id });
                  else if (bm.kind === 'radical') setInspector({ type: 'component', id: bm.id });
                }}
              >
                <span className="pill pill-char" style={{ fontSize: 11, marginBottom: 4 }}>
                  {kindLabel(bm.kind)}
                </span>
                <div className="zh" style={{ fontSize: 18, fontWeight: 800 }}>
                  {bm.title}
                </div>
                <div className="muted" style={{ fontSize: 13 }}>{resolveSubtitle(bm)}</div>
              </div>
              <div className="row" style={{ gap: 4 }}>
                <button
                  type="button"
                  className="ghost sm"
                  onClick={() => speakChinese(bm.title.split(' ')[0])}
                >
                  <Volume2 size={14} />
                </button>
                <button
                  type="button"
                  className="ghost sm"
                  onClick={() =>
                    toggleSaved({
                      kind: bm.kind,
                      id: bm.id,
                      title: bm.title,
                      subtitle: bm.subtitle,
                      lessonId: bm.lessonId,
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <TokenInspectorDrawer
        target={inspector}
        onClose={() => setInspector(null)}
        onSelectTarget={setInspector}
      />
    </div>
  );
}

export function NotebookPage() {
  const { snapshot, uiLang, upsertNote, removeNote } = useLearner();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');

  const handleSave = async () => {
    if (!title.trim() && !content.trim()) return;
    await upsertNote({
      id: `note_${Date.now()}`,
      title: title.trim() || tr(uiLang, 'Ghi chú tiếng Trung', 'Mandarin note'),
      content: content.trim(),
    });
    setTitle('');
    setContent('');
  };

  return (
    <div className="page-content stack-lg">
      <h1>
        {tr(uiLang, 'Sổ tay', 'Notebook')} ({snapshot.notes.length})
      </h1>

      <section className="card surface-word stack-sm">
        <div className="eyebrow">{tr(uiLang, 'Tạo ghi chú mới', 'New note')}</div>
        <input
          type="text"
          placeholder={tr(
            uiLang,
            'Tiêu đề (vd: Phân biệt 了 trợ từ động thái vs trợ từ ngữ khí)...',
            'Title (e.g., Aspect vs. sentence-final 了)...'
          )}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <textarea
          rows={3}
          placeholder={tr(
            uiLang,
            'Nội dung ghi chú, ví dụ tiếng Trung...',
            'Write your note, grammar cue, or Chinese examples...'
          )}
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="primary"
            disabled={!title.trim() && !content.trim()}
            onClick={handleSave}
          >
            <Plus size={15} /> {tr(uiLang, 'Lưu ghi chú', 'Save note')}
          </button>
        </div>
      </section>

      <div className="stack-sm">
        {snapshot.notes.map((n) => (
          <div key={n.id} className="card stack-xs">
            <div className="row-between">
              <h3>{n.title}</h3>
              <button
                type="button"
                className="ghost sm"
                onClick={() => removeNote(n.id)}
                aria-label={tr(uiLang, 'Xóa ghi chú', 'Delete note')}
              >
                <Trash2 size={14} />
              </button>
            </div>
            <p style={{ whiteSpace: 'pre-wrap', fontSize: 14.5 }}>{n.content}</p>
            <div className="muted" style={{ fontSize: 12 }}>
              {tr(uiLang, 'Cập nhật:', 'Updated:')}{' '}
              {new Date(n.updatedAt).toLocaleString(uiLang === 'en' ? 'en-US' : 'vi-VN')}
              {n.nextReviewDate
                ? ` — ${tr(uiLang, 'Ôn lại:', 'Next review:')} ${n.nextReviewDate}`
                : ` — ${tr(uiLang, 'Đã thuộc', 'Mastered')}`}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
