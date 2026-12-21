import React, { useMemo, useState } from 'react';
import { AlertCircle, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import {
  ALL_ERROR_CATEGORIES,
  ERROR_CATEGORIES,
  type ErrorLogEntry,
  type ErrorSkill,
} from '../data/learnerDb';
import { playCorrect } from '../utils/soundEngine';
import { getErrorCategoryLabel, getErrorSkillText, tr } from '../utils/i18n';
import { CleanSelect } from '../components/CleanSelect';

const SKILLS: ErrorSkill[] = ['listening', 'speaking', 'reading', 'writing'];

export function ErrorLogPage() {
  const { snapshot, uiLang, upsertErrorLog, removeErrorLog } = useLearner();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [skill, setSkill] = useState<ErrorSkill>('speaking');
  const [category, setCategory] = useState<string>(ERROR_CATEGORIES.speaking[0]);
  const [problem, setProblem] = useState('');
  const [fix, setFix] = useState('');
  const [takeaway, setTakeaway] = useState('');

  const [filterSkill, setFilterSkill] = useState<'all' | ErrorSkill>('all');
  const [filterCat, setFilterCat] = useState<string>('all');
  const [query, setQuery] = useState('');

  const handleSelectSkill = (s: ErrorSkill) => {
    setSkill(s);
    const cats = ERROR_CATEGORIES[s];
    if (!cats.includes(category)) setCategory(cats[0]);
  };

  const handleFilterSkillChange = (val: string) => {
    const nextSkill = val as 'all' | ErrorSkill;
    setFilterSkill(nextSkill);
    if (nextSkill !== 'all' && filterCat !== 'all' && !ERROR_CATEGORIES[nextSkill].includes(filterCat)) {
      setFilterCat('all');
    }
  };

  const handleSave = async () => {
    if (!problem.trim() && !fix.trim()) return;
    await upsertErrorLog({
      id: editingId ?? `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      skill,
      category,
      problem: problem.trim(),
      fix: fix.trim(),
      takeaway: takeaway.trim(),
    });
    playCorrect();
    setEditingId(null);
    setProblem('');
    setFix('');
    setTakeaway('');
  };

  const startEdit = (e: ErrorLogEntry) => {
    setEditingId(e.id);
    setSkill(e.skill);
    setCategory(e.category);
    setProblem(e.problem);
    setFix(e.fix);
    setTakeaway(e.takeaway);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const availableFilterCats = useMemo(() => {
    if (filterSkill === 'all') return ALL_ERROR_CATEGORIES;
    return ERROR_CATEGORIES[filterSkill];
  }, [filterSkill]);

  const skillFilterOptions = useMemo(
    () => [
      { value: 'all', label: tr(uiLang, 'Tất cả kỹ năng', 'All skills') },
      ...SKILLS.map((s) => ({ value: s, label: getErrorSkillText(s, uiLang) })),
    ],
    [uiLang]
  );

  const categoryFilterOptions = useMemo(
    () => [
      { value: 'all', label: tr(uiLang, 'Tất cả phân loại', 'All categories') },
      ...availableFilterCats.map((cat) => ({
        value: cat,
        label: getErrorCategoryLabel(cat, uiLang),
      })),
    ],
    [uiLang, availableFilterCats]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.errorLogs.filter((e) => {
      if (filterSkill !== 'all' && e.skill !== filterSkill) return false;
      if (filterCat !== 'all' && e.category !== filterCat) return false;
      if (!q) return true;
      return (
        e.problem.toLowerCase().includes(q) ||
        e.fix.toLowerCase().includes(q) ||
        e.takeaway.toLowerCase().includes(q) ||
        (e.contextLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [snapshot.errorLogs, filterSkill, filterCat, query]);

  return (
    <div className="page-content wide stack-lg">
      <div className="row" style={{ gap: 10 }}>
        <AlertCircle size={24} style={{ color: 'var(--ice-deep)' }} />
        <h1>{tr(uiLang, 'Danh sách lỗi', 'Error Log')}</h1>
      </div>

      {/* Log a new error form */}
      <section className="card stack-md">
        <div className="row-between">
          <div className="eyebrow">
            {editingId ? tr(uiLang, 'Chỉnh sửa lỗi', 'Edit error') : tr(uiLang, 'Ghi lỗi mới', 'Log a new error')}
          </div>
          <div className="segmented">
            {SKILLS.map((s) => (
              <button
                key={s}
                type="button"
                className={skill === s ? 'active' : ''}
                onClick={() => handleSelectSkill(s)}
              >
                {getErrorSkillText(s, uiLang)}
              </button>
            ))}
          </div>
        </div>

        <div className="row-wrap" style={{ gap: 6 }}>
          {ERROR_CATEGORIES[skill].map((cat) => (
            <button
              key={cat}
              type="button"
              className={`sm ${category === cat ? 'primary' : ''}`}
              style={{ borderRadius: 999 }}
              onClick={() => setCategory(cat)}
            >
              {getErrorCategoryLabel(cat, uiLang)}
            </button>
          ))}
        </div>

        <div className="two-col">
          <div className="stack-xs">
            <div className="eyebrow">{tr(uiLang, 'Lỗi gặp phải', 'The Problem')}</div>
            <textarea
              rows={2}
              value={problem}
              onChange={(e) => setProblem(e.target.value)}
            />
          </div>
          <div className="stack-xs">
            <div className="eyebrow">{tr(uiLang, 'Cách sửa đúng', 'The Fix')}</div>
            <textarea
              rows={2}
              value={fix}
              onChange={(e) => setFix(e.target.value)}
            />
          </div>
        </div>

        <div className="stack-xs">
          <div className="eyebrow">{tr(uiLang, 'Ghi nhớ cho lần sau', 'The Takeaway')}</div>
          <input
            type="text"
            value={takeaway}
            onChange={(e) => setTakeaway(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          {editingId && (
            <button
              type="button"
              className="ghost"
              onClick={() => {
                setEditingId(null);
                setProblem('');
                setFix('');
                setTakeaway('');
              }}
            >
              {tr(uiLang, 'Hủy', 'Cancel')}
            </button>
          )}
          <button
            type="button"
            className="primary"
            disabled={!problem.trim() && !fix.trim()}
            onClick={handleSave}
          >
            <Plus size={15} />{' '}
            {editingId ? tr(uiLang, 'Lưu chỉnh sửa', 'Save changes') : tr(uiLang, 'Ghi lỗi', 'Log error')}
          </button>
        </div>
      </section>

      {/* Clean Search + Dropdown Filters (matching Inventory toolbar) */}
      <div className="row-wrap" style={{ gap: 10 }}>
        <div style={{ position: 'relative', flex: '1 1 260px' }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--muted)',
            }}
          />
          <input
            type="text"
            style={{ width: '100%', paddingLeft: 36 }}
            placeholder={tr(uiLang, 'Tìm kiếm...', 'Search...')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <CleanSelect
          value={filterSkill}
          options={skillFilterOptions}
          onChange={handleFilterSkillChange}
          minWidth={185}
        />

        <CleanSelect
          value={filterCat}
          options={categoryFilterOptions}
          onChange={setFilterCat}
          minWidth={205}
        />
      </div>

      {/* Error Table */}
      <section className="card" style={{ padding: 0, overflowX: 'auto' }}>
        {filtered.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center' }} className="muted">
            {tr(uiLang, 'Chưa có lỗi nào được ghi lại.', 'No errors logged yet.')}
          </div>
        ) : (
          <table className="error-table">
            <thead>
              <tr>
                <th>{tr(uiLang, 'Ngày', 'Date')}</th>
                <th>{tr(uiLang, 'Phân loại', 'Category')}</th>
                <th>{tr(uiLang, 'Lỗi gặp phải', 'Problem')}</th>
                <th>{tr(uiLang, 'Cách sửa', 'Fix')}</th>
                <th>{tr(uiLang, 'Ghi nhớ', 'Takeaway')}</th>
                <th style={{ width: 84 }}>{tr(uiLang, 'Thao tác', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => (
                <tr key={e.id}>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 12.5 }} className="muted">
                    <div>{new Date(e.createdAt).toLocaleDateString(uiLang === 'en' ? 'en-US' : 'vi-VN')}</div>
                    {e.contextLabel && (
                      <div style={{ fontSize: 11.5, marginTop: 2 }}>{e.contextLabel}</div>
                    )}
                  </td>
                  <td>
                    <div className="stack-xs" style={{ gap: 4 }}>
                      <span className="pill">{getErrorSkillText(e.skill, uiLang)}</span>
                      <span className="pill pill-rev">{getErrorCategoryLabel(e.category, uiLang)}</span>
                    </div>
                  </td>
                  <td style={{ color: 'var(--rev-ink)', fontWeight: 700 }}>{e.problem || '—'}</td>
                  <td style={{ color: 'var(--word-ink)', fontWeight: 700 }}>{e.fix || '—'}</td>
                  <td>{e.takeaway || '—'}</td>
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      <button
                        type="button"
                        className="ghost icon-only"
                        onClick={() => startEdit(e)}
                        aria-label={tr(uiLang, 'Sửa', 'Edit')}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="ghost icon-only"
                        onClick={() => removeErrorLog(e.id)}
                        aria-label={tr(uiLang, 'Xóa', 'Delete')}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
