import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileCheck2,
  Headphones,
  Languages,
  Menu,
  Mic,
  PenLine,
  RotateCcw,
  Sparkles,
  Volume2,
  type LucideIcon,
} from 'lucide-react';
import type { LessonData, LessonPage } from '../types/hsk';
import { loadLesson } from '../data/hskLoader';
import { useLearner } from '../context/LearnerContext';
import { SidebarFooter } from '../components/SidebarFooter';
import { IceBattery } from '../components/IceBattery';
import { TopBarQuickTools } from '../components/TopBarQuickTools';
import { TokenInspectorDrawer, type InspectorTarget } from '../components/TokenInspectorDrawer';
import { DialogueLessonView, ObjectivesWarmupView } from '../components/lesson/Part1TextbookPages';
import {
  ComprehensiveExercisesView,
  GuideBonusView,
  PronunciationDrillsView,
  PronunciationRulesView,
  SpeakDeckPageView,
} from '../components/lesson/Part2And3Pages';
import {
  CharacterWritingView,
  RadicalPracticeView,
  SentenceWritingView,
  WorkbookCharLessonView,
} from '../components/lesson/Part4WritingPages';
import {
  RandomizedReviewView,
  SimulatedListeningView,
  SimulatedReadingView,
} from '../components/lesson/Part5ReviewPages';
import {
  Hsk23WritingPracticeView,
  NarrativeLessonView,
  WordBankView,
  WordExpansionView,
} from '../components/lesson/Hsk23ExtraPages';
import {
  CheckpointReviewView,
  ErrorCorrectionView,
  ListeningReadingStoryView,
} from '../components/lesson/ExtraPracticePages';
import { stopChineseTts } from '../utils/audioEngine';
import type { ErrorSkill } from '../data/learnerDb';
import { pickText, tr } from '../utils/i18n';

interface LessonWorkspaceProps {
  lessonId: string;
  initialPartId?: string;
  initialPageId?: string;
  onExit: () => void;
}

const PART_ZH_LABELS: Record<number, { zh: string; vi: string; en: string }> = {
  1: { zh: '课文', vi: 'Bài khóa', en: 'Text' },
  2: { zh: '练习', vi: 'Luyện tập', en: 'Practice' },
  3: { zh: '语音', vi: 'Ngữ âm', en: 'Phonetics' },
  4: { zh: '汉字', vi: 'Chữ Hán', en: 'Characters' },
  5: { zh: '复习', vi: 'Ôn tập', en: 'Review' },
};

const PART_DEFAULT_SKILL: Record<number, ErrorSkill> = {
  1: 'reading',
  2: 'speaking',
  3: 'listening',
  4: 'writing',
  5: 'reading',
};

function getPageLabels(page: LessonPage, indexInPart: number): { zh: string; vi: string; en: string } {
  switch (page.type) {
    case 'objectives_warmup':
      return { zh: '目标', vi: 'Mục tiêu', en: 'Goals' };
    case 'dialogue_lesson': {
      const m = page.page_id.match(/text(\d+)/i);
      const num = m ? m[1] : String(indexInPart);
      return { zh: `课文 ${num}`, vi: `Bài khóa ${num}`, en: `Dialogue ${num}` };
    }
    case 'narrative_lesson': {
      const m = page.page_id.match(/text(\d+)/i);
      const num = m ? m[1] : '';
      return {
        zh: num ? `短文 ${num}` : '短文',
        vi: num ? `Đoạn văn ${num}` : 'Đoạn văn',
        en: num ? `Passage ${num}` : 'Passage',
      };
    }
    case 'word_expansion':
      return { zh: '字词拓展', vi: 'Mở rộng từ', en: 'Word Building' };
    case 'word_bank':
      return { zh: '词语汇聚', vi: 'Kho từ vựng', en: 'Word Bank' };
    case 'hsk2_writing_practice':
    case 'hsk3_writing_practice':
      return { zh: '书写练习', vi: 'Luyện viết', en: 'Writing Drill' };
    case 'comprehensive_exercises':
      return { zh: '综合练习', vi: 'Tổng hợp', en: 'Exercises' };
    case 'extra_error_correction':
      return { zh: '语法改错', vi: 'Sửa lỗi', en: 'Error Fix' };
    case 'extra_listening_reading':
      return { zh: '听力短文', vi: 'Nghe đoạn văn', en: 'Audio Story' };
    case 'extra_checkpoint_review':
      return { zh: '阶段测试', vi: 'Kiểm tra', en: 'Checkpoint' };
    case 'speak_deck_page':
      return { zh: '口语卡片', vi: 'Luyện nói', en: 'Speaking' };
    case 'guide_bonus':
      return { zh: '拓展', vi: 'Mở rộng', en: 'Culture & More' };
    case 'pronunciation_rules':
      return { zh: '语音规则', vi: 'Quy tắc âm', en: 'Sound Rules' };
    case 'pronunciation_drills':
      return { zh: '听力辨音', vi: 'Phân biệt âm', en: 'Sound Drills' };
    case 'workbook_char_lesson':
      return page.similar_chars || page.polyphonic_char
        ? { zh: '辨字多音', vi: 'Phân biệt & đa âm', en: 'Confusables' }
        : { zh: '笔画笔顺', vi: 'Bút thuận', en: 'Stroke Order' };
    case 'radical_practice':
      return { zh: '部首', vi: 'Bộ thủ', en: 'Radicals' };
    case 'character_writing':
      return { zh: '汉字书写', vi: 'Viết chữ', en: 'Hanzi Writing' };
    case 'sentence_writing':
      return { zh: '造句', vi: 'Đặt câu', en: 'Sentences' };
    case 'simulated_practice_listening':
      return { zh: '模拟听力', vi: 'Đề nghe', en: 'Mock Listening' };
    case 'simulated_practice_reading':
      return { zh: '模拟阅读', vi: 'Đề đọc', en: 'Mock Reading' };
    case 'randomized_review':
      return { zh: '综合复习', vi: 'Ôn tổng hợp', en: 'Mixed Review' };
    default:
      return { zh: (page as { label_vi?: string }).label_vi ?? '', vi: '', en: '' };
  }
}

function getPageZhLabel(page: LessonPage, indexInPart: number): string {
  return getPageLabels(page, indexInPart).zh;
}

function getPageIcon(page: LessonPage): LucideIcon {
  switch (page.type) {
    case 'objectives_warmup':
      return Compass;
    case 'dialogue_lesson':
    case 'narrative_lesson':
    case 'word_expansion':
    case 'word_bank':
      return BookOpen;
    case 'comprehensive_exercises':
    case 'extra_error_correction':
    case 'hsk2_writing_practice':
    case 'hsk3_writing_practice':
      return PenLine;
    case 'speak_deck_page':
      return Mic;
    case 'guide_bonus':
      return Sparkles;
    case 'pronunciation_rules':
      return Volume2;
    case 'pronunciation_drills':
    case 'simulated_practice_listening':
    case 'extra_listening_reading':
      return Headphones;
    case 'simulated_practice_reading':
    case 'extra_checkpoint_review':
      return FileCheck2;
    case 'randomized_review':
      return RotateCcw;
    default:
      return PenLine;
  }
}

function getRequiredSignals(page: LessonPage): number {
  if (page.type === 'dialogue_lesson') {
    let n = 0;
    if (page.audio_dialogue) n++;
    if (page.audio_vocab || page.new_vocab_ids?.length) n++;
    if (page.pre_listening?.length) n++;
    if (page.sentence_match?.pairs?.length) n++;
    if (
      page.grammar_points?.some(
        (gp) => (gp.practice && gp.practice.length > 0) || (gp.mini_practice && gp.mini_practice.length > 0)
      )
    ) {
      n++;
    }
    return Math.max(1, n);
  }
  if (page.type === 'narrative_lesson') {
    let n = 0;
    if (page.audio_dialogue) n++;
    if (page.audio_vocab || page.new_vocab_ids?.length) n++;
    if (page.pre_listening?.length || page.pre_listening_tf?.length || page.post_reading_mcq?.length) n++;
    if (
      page.grammar_points?.some(
        (gp) => (gp.practice && gp.practice.length > 0) || (gp.mini_practice && gp.mini_practice.length > 0)
      )
    ) {
      n++;
    }
    return Math.max(1, n);
  }
  if (page.type === 'comprehensive_exercises') {
    let n = 0;
    const hasCloze =
      (page.cloze_banks && page.cloze_banks.length > 0) || Boolean(page.cloze_bank?.items?.length);
    if (hasCloze) n++;
    if (page.extra_words_ex_b && page.extra_words_ex_b.length > 0) n++;
    if (page.describe_pictures && page.describe_pictures.length > 0) n++;
    return Math.max(1, n);
  }
  if (page.type === 'objectives_warmup') {
    return page.warm_up?.pairs?.length ? 1 : 1;
  }
  return 1;
}

export function LessonWorkspace({
  lessonId,
  initialPartId,
  initialPageId,
  onExit,
}: LessonWorkspaceProps) {
  const {
    snapshot,
    showPinyin,
    togglePinyin,
    recordPageSignal,
    markPageComplete,
    updateLastLocation,
    setLessonLocation,
    uiLang,
  } = useLearner();
  const [lesson, setLesson] = useState<LessonData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activePartIdx, setActivePartIdx] = useState(0);
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [inspector, setInspector] = useState<InspectorTarget | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLesson(null);
    setError(null);
    loadLesson(lessonId)
      .then((data) => {
        if (cancelled) return;
        setLesson(data);
        let pIdx = 0;
        let pgIdx = 0;
        if (initialPartId) {
          const foundPart = data.parts.findIndex((p) => p.part_id === initialPartId);
          if (foundPart >= 0) {
            pIdx = foundPart;
            if (initialPageId) {
              const foundPage = data.parts[foundPart].pages.findIndex(
                (pg) => pg.page_id === initialPageId
              );
              if (foundPage >= 0) pgIdx = foundPage;
            }
          }
        }
        setActivePartIdx(pIdx);
        setActivePageIdx(pgIdx);
      })
      .catch((err) => {
        if (!cancelled) setError(String(err));
      });
    return () => {
      cancelled = true;
      stopChineseTts();
    };
  }, [lessonId, initialPartId, initialPageId]);

  const flatPages = useMemo(() => {
    if (!lesson) return [];
    const list: Array<{ partIdx: number; pageIdx: number; partId: string; page: LessonPage }> = [];
    lesson.parts.forEach((part, partIdx) => {
      part.pages.forEach((page, pageIdx) => {
        list.push({ partIdx, pageIdx, partId: part.part_id, page });
      });
    });
    return list;
  }, [lesson]);

  const lessonStats = useMemo(() => {
    if (!lesson) return undefined;
    let grammarCount = 0;
    for (const pt of lesson.parts) {
      for (const pg of pt.pages) {
        if ('grammar_points' in pg && Array.isArray(pg.grammar_points)) {
          grammarCount += pg.grammar_points.length;
        }
      }
    }
    return {
      vocabCount: lesson.vocab_ids?.length ?? 0,
      charCount: lesson.char_ids?.length ?? 0,
      grammarCount,
    };
  }, [lesson]);

  const activePart = lesson?.parts[activePartIdx];
  const activePage = activePart?.pages[activePageIdx];

  useEffect(() => {
    if (!lesson || !activePart || !activePage) return;
    const label = getPageZhLabel(activePage, activePageIdx + 1);
    setLessonLocation(lesson.lesson_id, activePart.part_id, activePage.page_id);
    try {
      sessionStorage.setItem(
        'mandy_open_lesson',
        JSON.stringify({
          lessonId: lesson.lesson_id,
          partId: activePart.part_id,
          pageId: activePage.page_id,
        })
      );
    } catch {
      // ignore
    }
    updateLastLocation({
      lessonId: lesson.lesson_id,
      lessonNo: lesson.lesson_no,
      lessonTitleZh: lesson.title.zh,
      lessonTitleVi: lesson.title.vi,
      lessonTitleEn: lesson.title.en,
      partId: activePart.part_id,
      pageId: activePage.page_id,
      pageLabel: label,
      updatedAt: Date.now(),
    });

    // Pure reading/objectives pages with no warm-up auto-complete on visit
    if (activePage.type === 'objectives_warmup' && !activePage.warm_up) {
      markPageComplete(lesson.lesson_id, activePart.part_id, activePage.page_id, true);
    }
  }, [lesson, activePart, activePage, activePageIdx, updateLastLocation, markPageComplete]);

  const flatIndex = flatPages.findIndex(
    (fp) => fp.partIdx === activePartIdx && fp.pageIdx === activePageIdx
  );

  const goToFlat = (nextFlatIdx: number) => {
    const target = flatPages[nextFlatIdx];
    if (!target) return;
    stopChineseTts();
    setActivePartIdx(target.partIdx);
    setActivePageIdx(target.pageIdx);
    setMobileNavOpen(false);
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (error) {
    return (
      <div className="page-content stack-md">
        <button type="button" onClick={onExit}>
          <ArrowLeft size={15} /> HSK 1
        </button>
        <p className="muted">{error}</p>
      </div>
    );
  }

  if (!lesson || !activePart || !activePage) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}>
        <p className="muted">{tr(uiLang, 'Đang tải bài học...', 'Loading lesson...')}</p>
      </div>
    );
  }

  const requiredForActive = getRequiredSignals(activePage);
  const hitSignal = (signal: string) =>
    recordPageSignal(lesson.lesson_id, activePart.part_id, activePage.page_id, signal, requiredForActive);

  const getPageRatio = (partId: string, page: LessonPage): number => {
    const key = `${lesson.lesson_id}:${partId}:${page.page_id}`;
    const rec = snapshot.pageProgress[key];
    if (!rec) return 0;
    if (rec.completed) return 1;
    const req = getRequiredSignals(page);
    return Math.min(0.95, (rec.signals?.length ?? 0) / Math.max(1, req));
  };

  const renderPageContent = () => {
    switch (activePage.type) {
      case 'objectives_warmup':
        return (
          <ObjectivesWarmupView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            lessonStats={lessonStats}
            onSignal={hitSignal}
          />
        );
      case 'dialogue_lesson':
        return (
          <DialogueLessonView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            pageTitle={getPageZhLabel(activePage, activePageIdx + 1)}
            onInspect={setInspector}
            onSignal={hitSignal}
          />
        );
      case 'narrative_lesson':
        return (
          <NarrativeLessonView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onInspect={setInspector}
            onSignal={hitSignal}
          />
        );
      case 'word_expansion':
        return (
          <WordExpansionView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onSignal={hitSignal}
          />
        );
      case 'word_bank':
        return (
          <WordBankView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onSignal={hitSignal}
          />
        );
      case 'hsk2_writing_practice':
      case 'hsk3_writing_practice':
        return (
          <Hsk23WritingPracticeView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onSignal={hitSignal}
          />
        );
      case 'comprehensive_exercises':
        return (
          <ComprehensiveExercisesView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onSignal={hitSignal}
          />
        );
      case 'extra_error_correction':
        return (
          <ErrorCorrectionView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onSignal={hitSignal}
          />
        );
      case 'extra_listening_reading':
        return (
          <ListeningReadingStoryView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onInspect={setInspector}
            onSignal={hitSignal}
          />
        );
      case 'extra_checkpoint_review':
        return (
          <CheckpointReviewView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onSignal={hitSignal}
          />
        );
      case 'speak_deck_page':
        return (
          <SpeakDeckPageView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onSignal={hitSignal}
          />
        );
      case 'guide_bonus':
        return (
          <GuideBonusView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onSignal={hitSignal}
          />
        );
      case 'pronunciation_rules':
        return (
          <PronunciationRulesView
            key={activePage.page_id}
            page={activePage}
            onSignal={hitSignal}
          />
        );
      case 'pronunciation_drills':
        return (
          <PronunciationDrillsView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onSignal={hitSignal}
          />
        );
      case 'workbook_char_lesson':
        return (
          <WorkbookCharLessonView
            key={activePage.page_id}
            page={activePage}
            onInspect={setInspector}
            onSignal={hitSignal}
          />
        );
      case 'radical_practice':
        return (
          <RadicalPracticeView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onInspect={setInspector}
            onSignal={hitSignal}
          />
        );
      case 'character_writing':
        return (
          <CharacterWritingView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onInspect={setInspector}
            onSignal={hitSignal}
          />
        );
      case 'sentence_writing':
        return (
          <SentenceWritingView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onSignal={hitSignal}
          />
        );
      case 'simulated_practice_listening':
        return (
          <SimulatedListeningView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onSignal={hitSignal}
          />
        );
      case 'simulated_practice_reading':
        return (
          <SimulatedReadingView
            key={activePage.page_id}
            page={activePage}
            lessonId={lesson.lesson_id}
            onSignal={hitSignal}
          />
        );
      case 'randomized_review':
        return (
          <RandomizedReviewView
            key={activePage.page_id}
            page={activePage}
            lesson={lesson}
            onSignal={hitSignal}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="unit-frame">
      {/* Roomier Cloud Skin Glass Top Header Bar */}
      <header className="unit-header-bar">
        <div className="row" style={{ gap: 12, minWidth: 0 }}>
          <button
            type="button"
            className="mobile-menu-fab topbar-tool-btn"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Mục lục"
          >
            <Menu size={17} />
          </button>
          <button
            type="button"
            className="unit-header-back"
            onClick={() => {
              stopChineseTts();
              onExit();
            }}
          >
            <ArrowLeft size={15} /> HSK {lesson.hsk_level}
          </button>
          <span style={{ opacity: 0.4, fontSize: 16 }}>/</span>
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.2 }}>
            <span
              className="zh"
              style={{
                fontWeight: 800,
                fontSize: 16.5,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {tr(uiLang, 'Bài', 'Lesson')} {String(lesson.lesson_no).padStart(2, '0')}: {lesson.title.zh}
            </span>
            {pickText(uiLang, lesson.title.vi, lesson.title.en) && (
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: 'var(--ice-dark)',
                  opacity: 0.85,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {pickText(uiLang, lesson.title.vi, lesson.title.en)}
              </span>
            )}
          </div>
        </div>

        <div className="row" style={{ gap: 10, flexShrink: 0 }}>
          <button
            type="button"
            className={`topbar-tool-pill ${showPinyin ? 'active' : ''}`}
            onClick={togglePinyin}
            title={tr(uiLang, 'Bật/tắt Pinyin', 'Toggle Pinyin')}
          >
            <Languages size={16} /> 拼音
          </button>

          <TopBarQuickTools
            lessonId={lesson.lesson_id}
            contextLabel={`${tr(uiLang, 'Bài', 'Lesson')} ${String(lesson.lesson_no).padStart(2, '0')}: ${lesson.title.zh}`}
            defaultSkill={PART_DEFAULT_SKILL[activePart.part_no] ?? 'reading'}
          />
        </div>
      </header>

      <div className="unit-shell">
        {mobileNavOpen && (
          <div
            onClick={() => setMobileNavOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 170,
              background: 'rgba(21, 34, 50, 0.28)',
              backdropFilter: 'blur(3px)',
            }}
          />
        )}

        {/* Khan Academy Style Left Switcher Sidebar (Screenshots 5 & 7) */}
        <aside className={`unit-sidebar ${mobileNavOpen ? 'mobile-open' : ''}`}>
          <div className="khan-switcher">
            <button
              type="button"
              disabled={activePartIdx <= 0}
              onClick={() => {
                stopChineseTts();
                setActivePartIdx((p) => Math.max(0, p - 1));
                setActivePageIdx(0);
                scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              aria-label={tr(uiLang, 'Phần trước', 'Previous part')}
            >
              <ChevronLeft size={16} />
            </button>
            <span style={{ fontSize: 13.5, fontWeight: 800 }}>
              {tr(uiLang, 'Phần', 'Part')} {activePartIdx + 1}
            </span>
            <button
              type="button"
              disabled={activePartIdx >= lesson.parts.length - 1}
              onClick={() => {
                stopChineseTts();
                setActivePartIdx((p) => Math.min(lesson.parts.length - 1, p + 1));
                setActivePageIdx(0);
                scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              aria-label={tr(uiLang, 'Phần tiếp', 'Next part')}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="khan-part-pill">
            {(() => {
              const info = activePart.pages.some(
                (p) => p.type === 'word_expansion' || p.type === 'word_bank'
              )
                ? { zh: '词汇', vi: 'Từ vựng', en: 'Vocabulary' }
                : PART_ZH_LABELS[activePart.part_no] || { zh: activePart.label_vi, vi: '', en: '' };
              const sub = pickText(uiLang, info.vi, info.en);
              return (
                <>
                  <span className="zh" style={{ fontSize: 15, fontWeight: 800, lineHeight: 1.2 }}>
                    {info.zh}
                  </span>
                  {sub && <span className="mini-vi-sub">{sub}</span>}
                </>
              );
            })()}
          </div>

          <div className="unit-sidebar-scroll">
            {activePart.pages.map((pg, idx) => {
              const Icon = getPageIcon(pg);
              const isActive = idx === activePageIdx;
              const ratio = getPageRatio(activePart.part_id, pg);
              const lbl = getPageLabels(pg, idx + 1);
              return (
                <button
                  key={pg.page_id}
                  type="button"
                  className={`unit-step-btn ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    stopChineseTts();
                    setActivePageIdx(idx);
                    setMobileNavOpen(false);
                    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  <Icon size={15} style={{ flexShrink: 0, opacity: isActive ? 1 : 0.72 }} />
                  <span className="unit-step-text">
                    <span className="zh" style={{ fontSize: 13.5, fontWeight: 800, lineHeight: 1.2 }}>
                      {lbl.zh}
                    </span>
                    {pickText(uiLang, lbl.vi, lbl.en) && (
                      <span className="mini-vi-sub">{pickText(uiLang, lbl.vi, lbl.en)}</span>
                    )}
                  </span>
                  <IceBattery ratio={ratio} />
                </button>
              );
            })}
          </div>

          <SidebarFooter />
        </aside>

        {/* Main Content Canvas */}
        <div className="unit-scroll" ref={scrollRef}>
          <div className="unit-body-inner stack-lg">
            {renderPageContent()}

            {/* Minimal Icon-Only Prev / Next Navigation */}
            <div className="row-between" style={{ paddingTop: 6 }}>
              <button
                type="button"
                className="icon-only"
                disabled={flatIndex <= 0}
                onClick={() => goToFlat(flatIndex - 1)}
                aria-label={tr(uiLang, 'Trang trước', 'Previous page')}
                title={tr(uiLang, 'Trang trước', 'Previous page')}
              >
                <ArrowLeft size={16} />
              </button>

              <button
                type="button"
                className="primary icon-only"
                disabled={flatIndex + 1 >= flatPages.length}
                onClick={() => goToFlat(flatIndex + 1)}
                aria-label={tr(uiLang, 'Trang tiếp theo', 'Next page')}
                title={tr(uiLang, 'Trang tiếp theo', 'Next page')}
              >
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>

      <TokenInspectorDrawer
        target={inspector}
        lessonId={lesson.lesson_id}
        onClose={() => setInspector(null)}
        onSelectTarget={setInspector}
      />
    </div>
  );
}
