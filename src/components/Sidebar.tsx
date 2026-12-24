import React from 'react';
import {
  AlertCircle,
  BarChart3,
  BookMarked,
  BookOpen,
  FileCheck2,
  Fish,
  Home,
  Layers,
  Lock,
  NotebookPen,
  RotateCcw,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { SidebarFooter, formatDuration } from './SidebarFooter';
import { useLearner } from '../context/LearnerContext';
import { tr } from '../utils/i18n';

export { formatDuration };

export type NavTab =
  | 'today'
  | 'progress'
  | 'ask'
  | 'hsk1'
  | 'hsk2'
  | 'hsk3'
  | 'mock_tests'
  | 'inventory'
  | 'review'
  | 'collection'
  | 'notebook'
  | 'error_log'
  | 'settings';

interface SidebarProps {
  active: NavTab;
  onNavigate: (tab: NavTab) => void;
  reviewDueCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  active,
  onNavigate,
  reviewDueCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { manifest, uiLang } = useLearner();
  const hsk2Avail = manifest?.courses.find((c) => c.course_id === 'hsk2')?.available ?? false;
  const hsk3Avail = manifest?.courses.find((c) => c.course_id === 'hsk3')?.available ?? false;

  const renderBtn = (
    tab: NavTab,
    label: string,
    Icon: LucideIcon,
    badge?: number | string
  ) => (
    <button
      type="button"
      className={`nav-item ${active === tab ? 'active' : ''}`}
      onClick={() => {
        onNavigate(tab);
        onCloseMobile();
      }}
    >
      <Icon size={16} />
      <span>{label}</span>
      {badge !== undefined && badge !== 0 && <span className="nav-count">{badge}</span>}
    </button>
  );

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 170,
            background: 'rgba(21, 34, 50, 0.28)',
            backdropFilter: 'blur(3px)',
          }}
        />
      )}
      <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`} aria-label="Primary navigation">
        <div className="brand-header">
          <div className="brand-title">Mandy</div>
          <div className="brand-sub zh">每天进步一点点</div>
        </div>

        <div className="sidebar-scroll">
          <div className="nav-section-label">{tr(uiLang, 'Bắt đầu', 'Start')}</div>
          {renderBtn('today', tr(uiLang, 'Hôm nay', 'Today'), Home)}
          {renderBtn('progress', tr(uiLang, 'Tiến độ', 'Progress'), BarChart3)}
          {renderBtn('ask', tr(uiLang, 'Đặt câu hỏi', 'Ask a Question'), Fish)}

          <div className="nav-section-label">{tr(uiLang, 'Khóa học', 'Courses')}</div>
          {renderBtn('hsk1', 'HSK 1', BookOpen)}
          {renderBtn('hsk2', 'HSK 2', hsk2Avail ? BookOpen : Lock)}
          {renderBtn('hsk3', 'HSK 3', hsk3Avail ? BookOpen : Lock)}
          {renderBtn('mock_tests', tr(uiLang, 'Đề thi thử', 'Mock Tests'), FileCheck2)}
          {renderBtn('inventory', tr(uiLang, 'Lưu trữ', 'Inventory'), Layers)}

          <div className="nav-section-label">{tr(uiLang, 'Cá nhân', 'Personal Space')}</div>
          {renderBtn('review', tr(uiLang, 'Ôn tập', 'Review'), RotateCcw, reviewDueCount)}
          {renderBtn('collection', tr(uiLang, 'Bộ sưu tập', 'Collection'), BookMarked)}
          {renderBtn('notebook', tr(uiLang, 'Sổ tay', 'Notebook'), NotebookPen)}
          {renderBtn('error_log', tr(uiLang, 'Danh sách lỗi', 'Error Log'), AlertCircle)}
          {renderBtn('settings', tr(uiLang, 'Cài đặt', 'Settings'), Settings)}
        </div>

        <SidebarFooter />
      </aside>
    </>
  );
}
