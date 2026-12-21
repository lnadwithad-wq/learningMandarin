import React from 'react';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import { BearLoadingBar } from './BearLoadingBar';
import { tr } from '../utils/i18n';

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

export function SidebarFooter() {
  const {
    timerRunning,
    timerActive,
    todayTotalSeconds,
    toggleTimer,
    soundEnabled,
    toggleSound,
    gradingJobs,
    uiLang,
  } = useLearner();

  const activeJobs = Object.values(gradingJobs).filter((j) => j.status === 'running');

  return (
    <div className="sidebar-footer">
      {activeJobs.length > 0 && (
        <div style={{ marginBottom: 10 }}>
          <BearLoadingBar compact label={activeJobs[0].label} />
        </div>
      )}

      <div
        className={`timer-pill ${timerActive ? 'running' : ''}`}
        title={
          timerActive
            ? tr(uiLang, 'Đang tự động đếm giờ học', 'Automatically tracking study time')
            : timerRunning
            ? tr(uiLang, 'Tự động tạm dừng khi rời tab hoặc nghỉ tay', 'Auto-paused when tab is inactive or idle')
            : tr(uiLang, 'Đã tạm dừng thủ công', 'Manually paused')
        }
      >
        <div>
          <div
            style={{
              fontSize: 10,
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              opacity: 0.72,
            }}
          >
            {tr(uiLang, 'Đã học hôm nay', "Today's Study")}
          </div>
          <strong style={{ fontSize: 14 }}>{formatDuration(todayTotalSeconds)}</strong>
        </div>
        <div className="row" style={{ gap: 5 }}>
          <button
            type="button"
            className="ghost"
            onClick={toggleSound}
            style={{
              padding: '6px 7px',
              borderRadius: 11,
              color: soundEnabled ? 'var(--ice-deep)' : 'var(--muted)',
              background: soundEnabled ? 'rgba(34, 59, 84, 0.06)' : 'transparent',
            }}
            title={soundEnabled ? tr(uiLang, 'Tắt âm thanh', 'Mute sound') : tr(uiLang, 'Bật âm thanh', 'Enable sound')}
            aria-label={soundEnabled ? tr(uiLang, 'Tắt âm thanh', 'Mute sound') : tr(uiLang, 'Bật âm thanh', 'Enable sound')}
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
          <button
            type="button"
            className={timerRunning ? 'jade' : 'primary'}
            onClick={toggleTimer}
            style={{ padding: '6px 9px', borderRadius: 11 }}
            title={timerRunning ? tr(uiLang, 'Tạm dừng', 'Pause') : tr(uiLang, 'Bắt đầu đếm giờ', 'Start timer')}
            aria-label={timerRunning ? tr(uiLang, 'Tạm dừng', 'Pause') : tr(uiLang, 'Bắt đầu đếm giờ', 'Start timer')}
          >
            {timerRunning ? <Pause size={13} /> : <Play size={13} />}
          </button>
        </div>
      </div>
    </div>
  );
}
