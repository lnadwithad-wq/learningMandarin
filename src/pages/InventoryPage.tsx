import React, { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, ChevronDown, ChevronUp, Play, Search, Volume2 } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import {
  getCharMeaning,
  getComponentMeaning,
  getVocabMeaning,
  lookupChar,
  lookupVocab,
} from '../data/hskLoader';
import { pickText, tr } from '../utils/i18n';
import { speakChinese } from '../utils/audioEngine';
import { TokenInspectorDrawer, type InspectorTarget } from '../components/TokenInspectorDrawer';
import { HanziWriterBox } from '../components/exercises/HanziWriterBox';
import { CleanSelect } from '../components/CleanSelect';

type InvTab = 'radicals' | 'characters' | 'vocab' | 'grammar';
type StatusFilter = 'all' | 'mastered' | 'learning' | 'new';

export function InventoryPage({
  onOpenLesson,
}: {
  onOpenLesson: (lessonId: string, partId?: string, pageId?: string) => void;
}) {
  const { master, manifest, snapshot, uiLang } = useLearner();
  const [tab, setTab] = useState<InvTab>('vocab');
  const [query, setQuery] = useState('');
  const [lessonFilter, setLessonFilter] = useState<string>('all_hsk');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [inspector, setInspector] = useState<InspectorTarget | null>(null);
  const [practiceChar, setPracticeChar] = useState<string | null>(null);
  const [openPracticeIds, setOpenPracticeIds] = useState<Record<string, boolean>>({});

  const allLessons = useMemo(
    () => manifest?.courses.flatMap((c) => c.lessons) ?? [],
    [manifest]
  );

  const activeLessons = useMemo(() => {
    if (lessonFilter === 'all_hsk' || lessonFilter === 'all_db') return allLessons;
    if (lessonFilter === 'hsk1_all') return allLessons.filter((l) => l.hsk_level === 1);
    if (lessonFilter === 'hsk2_all') return allLessons.filter((l) => l.hsk_level === 2);
    if (lessonFilter === 'hsk3_all') return allLessons.filter((l) => l.hsk_level === 3);
    return allLessons.filter((l) => l.lesson_id === lessonFilter);
  }, [allLessons, lessonFilter]);

  const activeVocabIdSet = useMemo(() => {
    const s = new Set<string>();
    for (const l of activeLessons) {
      l.vocab_ids.forEach((id) => s.add(id));
    }
    return s;
  }, [activeLessons]);

  const activeCharIdSet = useMemo(() => {
    const s = new Set<string>();
    for (const l of activeLessons) {
      l.char_ids.forEach((id) => s.add(id));
    }
    return s;
  }, [activeLessons]);

  const totalCounts = useMemo(() => {
    if (!master || !manifest) return { radicals: 0, chars: 0, vocab: 0, grammar: 0 };
    const allV = new Set<string>();
    allLessons.forEach((l) => l.vocab_ids.forEach((id) => allV.add(id)));
    return {
      radicals: Object.keys(master.components).length,
      chars: Object.keys(master.characters).length,
      vocab: allV.size,
      grammar: manifest.grammar_points.length,
    };
  }, [master, manifest, allLessons]);

  const getStatus = (id: string): 'new' | 'learning' | 'mastered' => {
    const m = snapshot.mastery[id];
    if (!m) return 'new';
    if (m.stage >= 4) return 'mastered';
    return 'learning';
  };

  const statusMatch = (id: string) => {
    if (statusFilter === 'all') return true;
    return getStatus(id) === statusFilter;
  };

  const q = query.trim().toLowerCase();

  const filteredVocab = useMemo(() => {
    if (!master) return [];
    const pool =
      lessonFilter === 'all_db'
        ? [...Object.values(master.vocab), ...Object.values(master.supplementalVocab)]
        : [...activeVocabIdSet]
            .map((id) => lookupVocab(master, id))
            .filter((v): v is NonNullable<typeof v> => Boolean(v));
    return pool
      .filter((v) => statusMatch(v.word_group_id))
      .filter((v) => {
        if (!q) return true;
        return (
          v.word.includes(q) ||
          v.pinyin.toLowerCase().includes(q) ||
          (v.pinyin_ascii ?? '').toLowerCase().includes(q) ||
          (uiLang === 'vi' && (v.han_viet ?? '').toLowerCase().includes(q)) ||
          getVocabMeaning(v, uiLang).toLowerCase().includes(q)
        );
      })
      .slice(0, 150);
  }, [master, lessonFilter, activeVocabIdSet, q, statusFilter, snapshot.mastery, uiLang]);

  const filteredChars = useMemo(() => {
    if (!master) return [];
    const pool =
      lessonFilter === 'all_db' || lessonFilter === 'all_hsk'
        ? Object.values(master.characters)
        : [...activeCharIdSet]
            .map((id) => lookupChar(master, id) || Object.values(master.characters).find((c) => c.char === id) || null)
            .filter((c): c is NonNullable<typeof c> => Boolean(c));
    return pool
      .filter((c) => statusMatch(c.char_id))
      .filter((c) => {
        if (!q) return true;
        return (
          c.char.includes(q) ||
          c.pinyin.toLowerCase().includes(q) ||
          (c.pinyin_ascii ?? '').toLowerCase().includes(q) ||
          (uiLang === 'vi' && c.han_viet.toLowerCase().includes(q)) ||
          getCharMeaning(c, uiLang).toLowerCase().includes(q)
        );
      })
      .slice(0, 150);
  }, [master, lessonFilter, activeCharIdSet, q, statusFilter, snapshot.mastery, uiLang]);

  const filteredRadicals = useMemo(() => {
    if (!master) return [];
    return Object.values(master.components)
      .filter((c) => statusMatch(c.component_id))
      .filter((c) => {
        if (!q) return true;
        return (
          c.glyph.includes(q) ||
          (c.variants ?? '').includes(q) ||
          (uiLang === 'vi' && c.han_viet.toLowerCase().includes(q)) ||
          (c.pinyin ?? '').toLowerCase().includes(q) ||
          getComponentMeaning(c, uiLang).toLowerCase().includes(q)
        );
      })
      .slice(0, 150);
  }, [master, q, statusFilter, snapshot.mastery, uiLang]);

  const filteredGrammar = useMemo(() => {
    const list = manifest?.grammar_points ?? [];
    return list
      .filter((g) => {
        if (lessonFilter === 'all_hsk' || lessonFilter === 'all_db') return true;
        if (lessonFilter === 'hsk1_all') return g.hsk_level === 1;
        if (lessonFilter === 'hsk2_all') return g.hsk_level === 2;
        if (lessonFilter === 'hsk3_all') return g.hsk_level === 3;
        return g.lesson_id === lessonFilter;
      })
      .filter((g) => statusMatch(g.grammar_id))
      .filter((g) => {
        if (!q) return true;
        return (
          g.title_zh.includes(q) ||
          pickText(uiLang, g.title_vi, g.title_en).toLowerCase().includes(q) ||
          pickText(uiLang, g.explanation_vi, g.explanation_en).toLowerCase().includes(q)
        );
      });
  }, [manifest, lessonFilter, q, statusFilter, snapshot.mastery, uiLang]);

  if (!master || !manifest) return null;

  const lessonOptions = [
    { value: 'all_hsk', label: tr(uiLang, 'Tất cả HSK 1–3', 'All HSK 1–3') },
    { value: 'hsk1_all', label: tr(uiLang, 'Toàn bộ HSK 1 (Bài 1–15)', 'All HSK 1 (Lessons 1–15)') },
    { value: 'hsk2_all', label: tr(uiLang, 'Toàn bộ HSK 2 (Bài 1–15)', 'All HSK 2 (Lessons 1–15)') },
    { value: 'hsk3_all', label: tr(uiLang, 'Toàn bộ HSK 3 (Bài 1–18)', 'All HSK 3 (Lessons 1–18)') },
    ...(tab !== 'grammar'
      ? [{ value: 'all_db', label: tr(uiLang, 'Toàn bộ kho dữ liệu gốc', 'Full master database') }]
      : []),
    ...allLessons.map((l) => ({
      value: l.lesson_id,
      label: `HSK ${l.hsk_level} — ${tr(uiLang, 'Bài', 'Lesson')} ${String(l.lesson_no).padStart(2, '0')}: ${l.title.zh}`,
    })),
  ];

  const statusOptions = [
    { value: 'all', label: tr(uiLang, 'Tất cả trạng thái', 'All statuses') },
    { value: 'mastered', label: tr(uiLang, 'Thành thạo', 'Mastered') },
    { value: 'learning', label: tr(uiLang, 'Đang học', 'Learning') },
    { value: 'new', label: tr(uiLang, 'Chưa học', 'New') },
  ];

  const badgeFor = (id: string) => {
    const st = getStatus(id);
    if (st === 'mastered') return <span className="pill pill-word">{tr(uiLang, 'Thành thạo', 'Mastered')}</span>;
    if (st === 'learning') return <span className="pill">{tr(uiLang, 'Đang học', 'Learning')}</span>;
    return null;
  };

  return (
    <div className="page-content wide stack-lg">
      <div className="row-between">
        <h1>{tr(uiLang, 'Lưu trữ', 'Inventory')}</h1>
        <div className="segmented">
          <button type="button" className={tab === 'radicals' ? 'active' : ''} onClick={() => setTab('radicals')}>
            {tr(uiLang, 'Bộ thủ', 'Radicals')} ({totalCounts.radicals})
          </button>
          <button type="button" className={tab === 'characters' ? 'active' : ''} onClick={() => setTab('characters')}>
            {tr(uiLang, 'Chữ Hán', 'Characters')} ({totalCounts.chars})
          </button>
          <button type="button" className={tab === 'vocab' ? 'active' : ''} onClick={() => setTab('vocab')}>
            {tr(uiLang, 'Từ vựng', 'Vocabulary')} ({totalCounts.vocab})
          </button>
          <button type="button" className={tab === 'grammar' ? 'active' : ''} onClick={() => setTab('grammar')}>
            {tr(uiLang, 'Ngữ pháp', 'Grammar')} ({totalCounts.grammar})
          </button>
        </div>
      </div>

      {/* Sleek Search & Custom CleanSelect Dropdowns */}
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
            placeholder={tr(
              uiLang,
              'Tìm chữ Hán, Pinyin, Hán Việt hoặc nghĩa...',
              'Search Hanzi, Pinyin, or English meaning...'
            )}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {tab !== 'radicals' && (
          <CleanSelect value={lessonFilter} options={lessonOptions} onChange={setLessonFilter} minWidth={210} />
        )}

        <CleanSelect
          value={statusFilter}
          options={statusOptions}
          onChange={(v) => setStatusFilter(v as StatusFilter)}
          minWidth={170}
        />
      </div>

      {practiceChar && (
        <div className="card stack-sm" style={{ alignItems: 'center' }}>
          <div className="row-between" style={{ width: '100%' }}>
            <strong>{tr(uiLang, `Tập viết chữ ${practiceChar}`, `Write ${practiceChar}`)}</strong>
            <button type="button" className="ghost sm" onClick={() => setPracticeChar(null)}>
              {tr(uiLang, 'Đóng', 'Close')}
            </button>
          </div>
          <HanziWriterBox key={practiceChar} character={practiceChar} mode="trace" size={196} />
        </div>
      )}

      {/* TAB 1: RADICALS */}
      {tab === 'radicals' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
          {filteredRadicals.map((r) => (
            <div
              key={r.component_id}
              className="card stack-xs"
              style={{ cursor: 'pointer' }}
              onClick={() => setInspector({ type: 'component', id: r.component_id })}
            >
              <div className="row-between">
                <span className="zh" style={{ fontSize: 34, fontWeight: 800, color: 'var(--ink-deep)' }}>
                  {r.glyph}
                </span>
                {badgeFor(r.component_id)}
              </div>
              <div style={{ fontWeight: 800, fontSize: 14.5 }}>{getComponentMeaning(r, uiLang)}</div>
              {uiLang === 'vi' && r.han_viet && (
                <div className="muted" style={{ fontSize: 12.5 }}>
                  Hán Việt: {r.han_viet}
                </div>
              )}
              {r.variants && (
                <div className="pill pill-comp" style={{ width: 'fit-content' }}>
                  {tr(uiLang, 'Biến thể:', 'Variants:')} <span className="zh">{r.variants}</span>
                </div>
              )}
              {r.stroke_count != null && (
                <div className="muted" style={{ fontSize: 12 }}>
                  {r.stroke_count} {tr(uiLang, 'nét', 'strokes')}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: CHARACTERS */}
      {tab === 'characters' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
          {filteredChars.map((ch) => (
            <div key={ch.char_id} className="card stack-xs">
              <div className="row-between">
                <div className="row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="zh"
                    style={{ fontSize: 34, fontWeight: 800, padding: '0 10px' }}
                    onClick={() => setInspector({ type: 'char', id: ch.char_id })}
                  >
                    {ch.char}
                  </button>
                  <button
                    type="button"
                    className="ghost icon-only"
                    onClick={() => speakChinese(ch.char)}
                    aria-label={tr(uiLang, 'Nghe', 'Listen')}
                  >
                    <Volume2 size={15} />
                  </button>
                </div>
                {badgeFor(ch.char_id)}
              </div>
              <div style={{ fontWeight: 800, fontSize: 14.5 }}>{getCharMeaning(ch, uiLang)}</div>
              {ch.pinyin && (
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ice-dark)' }}>{ch.pinyin}</div>
              )}
              {uiLang === 'vi' && ch.han_viet && (
                <div className="muted" style={{ fontSize: 12.5 }}>Hán Việt: {ch.han_viet}</div>
              )}
              <div className="row" style={{ gap: 6, marginTop: 4 }}>
                <button type="button" className="sm" onClick={() => setPracticeChar(ch.char)}>
                  <Play size={12} /> {tr(uiLang, 'Tập viết', 'Write')}
                </button>
                <button
                  type="button"
                  className="sm ghost"
                  onClick={() => setInspector({ type: 'char', id: ch.char_id })}
                >
                  {tr(uiLang, 'Chi tiết', 'Details')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: VOCABULARY */}
      {tab === 'vocab' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(265px, 1fr))', gap: 12 }}>
          {filteredVocab.map((v) => (
            <div key={v.word_group_id} className="card stack-xs">
              <div className="row-between">
                <div className="row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="zh"
                    style={{ fontSize: 23, fontWeight: 800, padding: '2px 10px' }}
                    onClick={() => setInspector({ type: 'vocab', id: v.word_group_id })}
                  >
                    {v.word}
                  </button>
                  <button
                    type="button"
                    className="ghost icon-only"
                    onClick={() => speakChinese(v.word)}
                    aria-label={tr(uiLang, 'Nghe', 'Listen')}
                  >
                    <Volume2 size={15} />
                  </button>
                </div>
                {badgeFor(v.word_group_id)}
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ice-dark)' }}>
                {v.pinyin}
                {v.pinyin_spoken && (
                  <span className="pill pill-rev" style={{ marginLeft: 6, fontSize: 11 }}>
                    → {v.pinyin_spoken}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>{getVocabMeaning(v, uiLang)}</div>
              {uiLang === 'vi' && v.han_viet && (
                <div className="muted" style={{ fontSize: 12 }}>Hán Việt: {v.han_viet}</div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: REDESIGNED EDITORIAL GRAMMAR VIEW (COHESIVE ACROSS HSK 1, 2 & 3) */}
      {tab === 'grammar' && (
        <div className="stack-md">
          {filteredGrammar.map((gp) => {
            const subTitle = pickText(uiLang, gp.title_vi, gp.title_en);
            const explanationText = pickText(uiLang, gp.explanation_vi, gp.explanation_en);
            const lvlPillCls =
              gp.hsk_level === 3 ? 'pill-comp' : gp.hsk_level === 2 ? 'pill-word' : 'pill-char';
            const hasPractice = Array.isArray(gp.practice) && gp.practice.length > 0;
            const practiceOpen = Boolean(openPracticeIds[gp.grammar_id]);

            return (
              <article key={gp.grammar_id} className="grammar-editorial-card">
                <div className="row-between" style={{ alignItems: 'flex-start', gap: 12 }}>
                  <div className="stack-xs" style={{ gap: 5, minWidth: 0 }}>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      <span className={`pill ${lvlPillCls}`} style={{ width: 'fit-content' }}>
                        HSK {gp.hsk_level} — {tr(uiLang, 'Bài', 'Lesson')} {String(gp.lesson_no).padStart(2, '0')}
                      </span>
                    </div>
                    <h3 style={{ fontSize: 19, lineHeight: 1.35, marginTop: 2 }}>
                      <span className="zh" style={{ color: 'var(--ink-deep)' }}>
                        {gp.title_zh}
                      </span>
                    </h3>
                    {subTitle && (
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ice-dark)' }}>
                        {subTitle}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="sm"
                    style={{ flexShrink: 0 }}
                    title={tr(uiLang, 'Mở bài học chứa ngữ pháp này', 'Open the lesson with this grammar point')}
                    onClick={() => onOpenLesson(gp.lesson_id, gp.part_id, gp.page_id)}
                  >
                    {tr(uiLang, 'Mở bài', 'Open lesson')} <ArrowRight size={14} />
                  </button>
                </div>

                {explanationText && (
                  <div className="grammar-explain-box">
                    <div className="eyebrow" style={{ marginBottom: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
                      <BookOpen size={12} /> {tr(uiLang, 'Cách dùng', 'Usage')}
                    </div>
                    <p style={{ fontSize: 14.2, lineHeight: 1.68, color: 'var(--ink)', margin: 0 }}>
                      {explanationText}
                    </p>
                  </div>
                )}

                {gp.read_aloud && gp.read_aloud.length > 0 && (
                  <div className="stack-xs">
                    <div className="eyebrow">{tr(uiLang, 'Ví dụ minh họa', 'Examples')}</div>
                    {gp.read_aloud.slice(0, 4).map((ex, i) => {
                      const exGloss = pickText(uiLang, ex.vi, ex.en);
                      return (
                        <div key={i} className="grammar-example-row">
                          <div className="row" style={{ gap: 10, alignItems: 'flex-start', flex: 1, minWidth: 0 }}>
                            <span className="grammar-ex-index">{String(i + 1).padStart(2, '0')}</span>
                            <div style={{ minWidth: 0 }}>
                              <div className="zh" style={{ fontSize: 16.5, fontWeight: 700, lineHeight: 1.55 }}>
                                {ex.zh}
                              </div>
                              {ex.pinyin && (
                                <div style={{ fontSize: 12.5, color: 'var(--ice-dark)', fontWeight: 700 }}>
                                  {ex.pinyin}
                                </div>
                              )}
                              {exGloss && (
                                <div className="muted" style={{ fontSize: 13 }}>{exGloss}</div>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="ghost icon-only"
                            onClick={() => speakChinese(ex.zh)}
                            aria-label={tr(uiLang, 'Nghe ví dụ', 'Listen to example')}
                          >
                            <Volume2 size={15} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {hasPractice && gp.practice && (
                  <div className="stack-xs">
                    <button
                      type="button"
                      className="ghost sm"
                      style={{ width: 'fit-content', padding: '4px 10px' }}
                      onClick={() =>
                        setOpenPracticeIds((prev) => ({
                          ...prev,
                          [gp.grammar_id]: !prev[gp.grammar_id],
                        }))
                      }
                    >
                      {practiceOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      {tr(uiLang, 'Mẫu hội thoại ứng dụng', 'Practice dialogues')} ({gp.practice.length})
                    </button>

                    {practiceOpen && (
                      <div className="stack-xs">
                        {gp.practice.map((pr, pIdx) => (
                          <div key={pIdx} className="grammar-practice-preview">
                            <div style={{ flex: 1 }}>
                              {pr.a && (
                                <div className="zh" style={{ fontSize: 14.5, fontWeight: 700 }}>
                                  A：{pr.a}
                                </div>
                              )}
                              {pr.b && (
                                <div className="zh" style={{ fontSize: 14.5, fontWeight: 700, marginTop: 2 }}>
                                  B：{pr.b}
                                </div>
                              )}
                              {pr.sample && (
                                <div style={{ fontSize: 13, marginTop: 4, color: 'var(--word-ink)', fontWeight: 700 }}>
                                  {tr(uiLang, 'Gợi ý:', 'Model:')}{' '}
                                  <span className="zh" style={{ fontSize: 14.5 }}>{pr.sample}</span>
                                </div>
                              )}
                            </div>
                            {pr.sample && (
                              <button
                                type="button"
                                className="ghost icon-only"
                                onClick={() => speakChinese(pr.sample!)}
                                aria-label={tr(uiLang, 'Nghe mẫu', 'Listen to model')}
                              >
                                <Volume2 size={14} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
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
