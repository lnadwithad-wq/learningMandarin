import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Menu } from 'lucide-react';
import { LearnerProvider, useLearner } from './context/LearnerContext';
import { Sidebar, type NavTab } from './components/Sidebar';
import { TodayPage } from './pages/TodayPage';
import { ProgressPage } from './pages/ProgressPage';
import { CoursePage } from './pages/CoursePage';
import { InventoryPage } from './pages/InventoryPage';
import { MockTestsPage } from './pages/MockTestsPage';
import { ReviewPage } from './pages/ReviewPage';
import { CollectionPage, NotebookPage } from './pages/PersonalSpacePages';
import { ErrorLogPage } from './pages/ErrorLogPage';
import { AskQuestionPage } from './pages/AskQuestionPage';
import { SettingsPage } from './pages/SettingsPage';
import { LessonWorkspace } from './pages/LessonWorkspace';
import { getDueReviewSummary } from './data/learnerDb';
import { playPop } from './utils/soundEngine';
import { stopChineseTts } from './utils/audioEngine';
import { tr } from './utils/i18n';

function AppInner() {
  const { ready, loadError, snapshot, toastMessage, setActiveNavTab, uiLang } = useLearner();
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [restoredNav, setRestoredNav] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeLessonView, setActiveLessonView] = useState<{
    lessonId: string;
    partId?: string;
    pageId?: string;
  } | null>(null);
  const [initialMockTestId, setInitialMockTestId] = useState<string | null>(null);
  const [mockTestActive, setMockTestActive] = useState(false);
  const [pendingMockExitTab, setPendingMockExitTab] = useState<NavTab | null>(null);

  const mainAreaRef = useRef<HTMLDivElement | null>(null);
  const scrollByTabRef = useRef<Partial<Record<NavTab, number>>>({});
  const returnTabRef = useRef<NavTab>('hsk1');

  // Restore sticky tab or open lesson on page reload
  useEffect(() => {
    if (!ready || restoredNav) return;
    setRestoredNav(true);
    try {
      const savedLesson = sessionStorage.getItem('mandy_open_lesson');
      if (savedLesson) {
        const parsed = JSON.parse(savedLesson) as { lessonId: string; partId?: string; pageId?: string };
        if (parsed?.lessonId) {
          const savedLoc = snapshot.lessonLocations[parsed.lessonId];
          setActiveLessonView({
            lessonId: parsed.lessonId,
            partId: savedLoc?.partId || parsed.partId,
            pageId: savedLoc?.pageId || parsed.pageId,
          });
          const lvlTab = parsed.lessonId.startsWith('hsk3')
            ? 'hsk3'
            : parsed.lessonId.startsWith('hsk2')
            ? 'hsk2'
            : 'hsk1';
          returnTabRef.current = lvlTab;
          return;
        }
      }
    } catch {
      // ignore
    }
    if (snapshot.activeNavTab) {
      setActiveTab(snapshot.activeNavTab as NavTab);
    }
  }, [ready, restoredNav, snapshot.activeNavTab, snapshot.lessonLocations]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const btn = target.closest('button') as HTMLButtonElement | null;
      if (!btn || btn.disabled) return;
      if (btn.classList.contains('token-btn')) return;
      playPop();
    };
    document.addEventListener('click', handleClick, true);
    return () => document.removeEventListener('click', handleClick, true);
  }, []);

  useEffect(() => {
    if (activeLessonView) return;
    const saved = scrollByTabRef.current[activeTab] ?? 0;
    const el = mainAreaRef.current;
    if (el) el.scrollTop = saved;
  }, [activeTab, activeLessonView]);

  const dueCount = useMemo(() => getDueReviewSummary(snapshot).totalDue, [snapshot]);

  const performNavigateTab = (tab: NavTab) => {
    stopChineseTts();
    if (mainAreaRef.current) {
      scrollByTabRef.current[activeTab] = mainAreaRef.current.scrollTop;
    }
    if (tab !== 'mock_tests') setInitialMockTestId(null);
    setActiveTab(tab);
    setActiveNavTab(tab);
    try {
      sessionStorage.removeItem('mandy_open_lesson');
    } catch {
      // ignore
    }
  };

  const navigateTab = (tab: NavTab) => {
    if (activeTab === 'mock_tests' && mockTestActive) {
      setPendingMockExitTab(tab);
      return;
    }
    performNavigateTab(tab);
  };

  const openLesson = (lessonId: string, partId?: string, pageId?: string) => {
    stopChineseTts();
    if (mainAreaRef.current) {
      scrollByTabRef.current[activeTab] = mainAreaRef.current.scrollTop;
    }
    returnTabRef.current = activeTab;
    const savedLoc = snapshot.lessonLocations[lessonId];
    const target = {
      lessonId,
      partId: partId || savedLoc?.partId,
      pageId: pageId || savedLoc?.pageId,
    };
    setActiveLessonView(target);
    try {
      sessionStorage.setItem('mandy_open_lesson', JSON.stringify(target));
    } catch {
      // ignore
    }
  };

  const openMockTest = (testId: string) => {
    stopChineseTts();
    setInitialMockTestId(testId);
    setActiveTab('mock_tests');
  };

  if (loadError) {
    return (
      <div className="workspace" style={{ display: 'block', padding: 40 }}>
        <h2>{tr(uiLang, 'Không thể tải dữ liệu', 'Unable to load data')}</h2>
        <p className="muted" style={{ marginTop: 8 }}>{loadError}</p>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="workspace" style={{ display: 'grid', placeItems: 'center', padding: 40 }}>
        <p className="muted">{tr(uiLang, 'Đang tải...', 'Loading...')}</p>
      </div>
    );
  }

  if (activeLessonView) {
    return (
      <>
        <div className="workspace unit-mode">
          <LessonWorkspace
            lessonId={activeLessonView.lessonId}
            initialPartId={activeLessonView.partId}
            initialPageId={activeLessonView.pageId}
            onExit={() => {
              stopChineseTts();
              setActiveLessonView(null);
              try {
                sessionStorage.removeItem('mandy_open_lesson');
              } catch {
                // ignore
              }
              const ret = returnTabRef.current || 'hsk1';
              setActiveTab(ret);
              setActiveNavTab(ret);
            }}
          />
        </div>
        {toastMessage && <div className="toast">{toastMessage}</div>}
      </>
    );
  }

  return (
    <>
      <div className="workspace">
        <Sidebar
          active={activeTab}
          onNavigate={navigateTab}
          reviewDueCount={dueCount}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="main-area" ref={mainAreaRef}>
          {/* Mobile-only menu button; desktop stays 100% clean with NO top bar */}
          <div className="mobile-menu-fab" style={{ padding: '12px 16px 0' }}>
            <button
              type="button"
              className="sm"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu"
            >
              <Menu size={16} /> Menu
            </button>
          </div>

          {activeTab === 'today' && (
            <TodayPage onNavigate={navigateTab} onOpenLesson={openLesson} />
          )}
          {activeTab === 'progress' && <ProgressPage />}
          {activeTab === 'ask' && <AskQuestionPage />}
          {activeTab === 'hsk1' && (
            <CoursePage
              courseId="hsk1"
              onOpenLesson={(id) => openLesson(id)}
              onOpenMockTest={openMockTest}
            />
          )}
          {activeTab === 'hsk2' && (
            <CoursePage
              courseId="hsk2"
              onOpenLesson={(id) => openLesson(id)}
              onOpenMockTest={openMockTest}
            />
          )}
          {activeTab === 'hsk3' && (
            <CoursePage
              courseId="hsk3"
              onOpenLesson={(id) => openLesson(id)}
              onOpenMockTest={openMockTest}
            />
          )}
          {activeTab === 'mock_tests' && (
            <MockTestsPage
              initialTestId={initialMockTestId}
              pendingExitTab={pendingMockExitTab}
              onActiveTestChange={setMockTestActive}
              onConfirmExitToTab={(tab) => {
                setPendingMockExitTab(null);
                setMockTestActive(false);
                performNavigateTab(tab as NavTab);
              }}
              onCancelExitToTab={() => setPendingMockExitTab(null)}
            />
          )}
          {activeTab === 'inventory' && <InventoryPage onOpenLesson={openLesson} />}
          {activeTab === 'review' && <ReviewPage />}
          {activeTab === 'collection' && <CollectionPage />}
          {activeTab === 'notebook' && <NotebookPage />}
          {activeTab === 'error_log' && <ErrorLogPage />}
          {activeTab === 'settings' && <SettingsPage />}
        </div>
      </div>

      {toastMessage && <div className="toast">{toastMessage}</div>}
    </>
  );
}

export default function App() {
  return (
    <LearnerProvider>
      <AppInner />
    </LearnerProvider>
  );
}
