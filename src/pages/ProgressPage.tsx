import React, { useMemo, useRef, useState } from 'react';
import { Check, Download, Flame, Pause, Play, Plus, Upload } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import {
  computeStreak,
  getLocalDateKey,
  type MasteryStage,
} from '../data/learnerDb';
import { formatDuration } from '../components/Sidebar';
import { computeChineseSkillAxes, HexagonRadar } from '../components/HexagonRadar';
import { getMasteryStageInfo, tr, type UiLang } from '../utils/i18n';

function getCurrentWeekDates(lang: UiLang) {
  const today = new Date();
  const todayKey = getLocalDateKey(today);
  const day = today.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const monday = new Date(today);
  monday.setDate(today.getDate() + diffToMon);

  const labels =
    lang === 'en'
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  return labels.map((label, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const dk = getLocalDateKey(d);
    return { dateKey: dk, weekday: d.getDay(), label, isToday: dk === todayKey };
  });
}

export function ProgressPage() {
  const {
    snapshot,
    timerRunning,
    todayTotalSeconds,
    toggleTimer,
    logManualMinutes,
    updateWeeklyPlan,
    exportBackup,
    importBackup,
    showToast,
    uiLang,
  } = useLearner();

  const [editingPlan, setEditingPlan] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const masteryList = Object.values(snapshot.mastery);
  const stageCounts: Record<MasteryStage, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const m of masteryList) stageCounts[m.stage]++;

  const radicalsStudied = masteryList.filter((m) => m.kind === 'radical').length;
  const charsStudied = masteryList.filter((m) => m.kind === 'character').length;
  const vocabStudied = masteryList.filter((m) => m.kind === 'vocab').length;
  const grammarStudied = masteryList.filter((m) => m.kind === 'grammar').length;
  const pagesDone = Object.values(snapshot.pageProgress).filter((p) => p.completed).length;
  const lessonsStarted = new Set(
    Object.values(snapshot.pageProgress)
      .filter((p) => p.completed)
      .map((p) => p.lessonId)
  ).size;

  const skillAxes = useMemo(() => computeChineseSkillAxes(snapshot.attempts, uiLang), [snapshot.attempts, uiLang]);

  const streak = computeStreak(snapshot.studyLogs);
  const weekDays = useMemo(() => getCurrentWeekDates(uiLang), [uiLang]);
  const todayWeekday = new Date().getDay();
  const todayKey = getLocalDateKey();
  const todayPlannedMin =
    snapshot.studyLogs[todayKey]?.plannedMinutes ?? snapshot.weeklyPlan[todayWeekday] ?? 30;
  const todayActualMin = Math.round(todayTotalSeconds / 60);
  const todayPct =
    todayPlannedMin > 0
      ? Math.min(100, Math.round((todayActualMin / todayPlannedMin) * 100))
      : 100;

  const weekData = weekDays.map((wd) => {
    const log = snapshot.studyLogs[wd.dateKey];
    const actualSec = wd.isToday ? todayTotalSeconds : log?.secondsStudied ?? 0;
    const actualMin = Math.round(actualSec / 60);
    const plannedMin = log?.plannedMinutes ?? snapshot.weeklyPlan[wd.weekday] ?? 30;
    const met = plannedMin > 0 ? actualMin >= plannedMin : actualMin > 0;
    return { ...wd, actualMin, plannedMin, met };
  });

  const maxMinutes = Math.max(30, ...weekData.flatMap((d) => [d.actualMin, d.plannedMin]));

  const handleExport = async () => {
    const json = await exportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mandarin-learning-backup-${getLocalDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(tr(uiLang, 'Đã tải file sao lưu', 'Backup downloaded'));
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      await importBackup(text);
    } catch {
      showToast(tr(uiLang, 'File sao lưu không hợp lệ', 'Invalid backup file'));
    }
  };

  return (
    <div className="page-content wide stack-lg">
      <div className="row-between">
        <h1>{tr(uiLang, 'Tiến độ học', 'My Mandarin Progress')}</h1>
        <div className="row-wrap">
          <div className="pill pill-rev" style={{ padding: '7px 14px', fontSize: 13 }}>
            <Flame size={15} /> {streak} {tr(uiLang, 'ngày liên tiếp', 'day streak')}
          </div>
          <button type="button" onClick={handleExport}>
            <Download size={14} /> {tr(uiLang, 'Sao lưu', 'Export')}
          </button>
          <button type="button" onClick={() => fileRef.current?.click()}>
            <Upload size={14} /> {tr(uiLang, 'Khôi phục', 'Import')}
          </button>
          <input ref={fileRef} type="file" accept=".json" hidden onChange={handleImport} />
        </div>
      </div>

      {/* 8 Exact Count Tiles */}
      <section className="stat-grid">
        <div className="stat-tile">
          <span className="eyebrow">{tr(uiLang, 'Bộ thủ', 'Radicals')}</span>
          <span className="stat-number">{radicalsStudied}</span>
        </div>
        <div className="stat-tile">
          <span className="eyebrow">{tr(uiLang, 'Chữ Hán', 'Characters')}</span>
          <span className="stat-number">{charsStudied}</span>
        </div>
        <div className="stat-tile">
          <span className="eyebrow">{tr(uiLang, 'Từ vựng', 'Vocabulary')}</span>
          <span className="stat-number">{vocabStudied}</span>
        </div>
        <div className="stat-tile">
          <span className="eyebrow">{tr(uiLang, 'Ngữ pháp', 'Grammar')}</span>
          <span className="stat-number">{grammarStudied}</span>
        </div>
        <div className="stat-tile">
          <span className="eyebrow">{tr(uiLang, 'Bài đã học', 'Lessons Started')}</span>
          <span className="stat-number">{lessonsStarted}</span>
          <span className="muted" style={{ fontSize: 12 }}>
            {pagesDone} {tr(uiLang, 'phần xong', 'sections done')}
          </span>
        </div>
        <div className="stat-tile">
          <span className="eyebrow">{tr(uiLang, 'Tỉ lệ đúng', 'Accuracy')}</span>
          <span className="stat-number">
            {snapshot.attempts.length === 0
              ? '—'
              : `${Math.round(
                  (snapshot.attempts.filter((a) => a.correct).length / snapshot.attempts.length) *
                    100
                )}%`}
          </span>
          {snapshot.attempts.length > 0 && (
            <span className="muted" style={{ fontSize: 12 }}>
              {snapshot.attempts.filter((a) => a.correct).length}/{snapshot.attempts.length}{' '}
              {tr(uiLang, 'lượt', 'tries')}
            </span>
          )}
        </div>
        <div className="stat-tile">
          <span className="eyebrow">{tr(uiLang, 'Đề thi thử', 'Mock Tests')}</span>
          <span className="stat-number">{snapshot.mockResults.length}</span>
        </div>
        <div className="stat-tile">
          <span className="eyebrow">{tr(uiLang, 'Danh sách lỗi', 'Error Log')}</span>
          <span className="stat-number">{snapshot.errorLogs.length}</span>
        </div>
      </section>

      {/* Study Tracker */}
      <section className="card stack-md">
        <div className="row-between">
          <div>
            <div className="eyebrow">{tr(uiLang, 'Thời gian học', 'Study Time')}</div>
            <h2 style={{ marginTop: 3 }}>
              {tr(uiLang, 'Hôm nay đã học', 'Today I studied for')} {formatDuration(todayTotalSeconds)}{' '}
              <span className="muted" style={{ fontSize: 15, fontWeight: 500 }}>
                / {todayPlannedMin} {tr(uiLang, 'phút', 'min')}
              </span>
            </h2>
          </div>
          <div className="row-wrap">
            <button type="button" className="primary" onClick={toggleTimer}>
              {timerRunning ? <Pause size={14} /> : <Play size={14} />}
              {timerRunning ? tr(uiLang, 'Tạm dừng', 'Pause') : tr(uiLang, 'Bắt đầu', 'Start')}
            </button>
            <button type="button" onClick={() => logManualMinutes(15)}>
              <Plus size={14} /> {tr(uiLang, '15p', '15m')}
            </button>
            <button type="button" onClick={() => logManualMinutes(30)}>
              <Plus size={14} /> {tr(uiLang, '30p', '30m')}
            </button>
            <button type="button" className="ghost" onClick={() => setEditingPlan((v) => !v)}>
              {editingPlan
                ? tr(uiLang, 'Xong', 'Done')
                : tr(uiLang, 'Chỉnh lịch tuần', 'Edit weekly goal')}
            </button>
          </div>
        </div>

        <div className="progress-track" style={{ height: 10 }}>
          <div className="progress-fill jade" style={{ width: `${todayPct}%` }} />
        </div>

        {editingPlan && (
          <div className="card-flat stack-sm" style={{ background: 'var(--ice-mist)' }}>
            <div className="eyebrow">
              {tr(uiLang, 'Mục tiêu phút học mỗi ngày', 'Daily study goal (minutes)')}
            </div>
            <div className="row-wrap" style={{ gap: 10 }}>
              {weekData.map((d) => (
                <label key={d.label} style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                  <strong>{d.label}</strong>
                  <input
                    type="number"
                    min={0}
                    max={480}
                    step={5}
                    value={snapshot.weeklyPlan[d.weekday] ?? 30}
                    onChange={(e) =>
                      updateWeeklyPlan({
                        ...snapshot.weeklyPlan,
                        [d.weekday]: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    style={{ width: 76, padding: '6px 8px' }}
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
            gap: 10,
            paddingTop: 6,
          }}
        >
          {weekData.map((d) => {
            const planH = Math.round((d.plannedMin / maxMinutes) * 104);
            const actH = Math.round((d.actualMin / maxMinutes) * 104);
            return (
              <div
                key={d.dateKey}
                className="card-flat"
                style={{
                  padding: '12px 6px',
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 7,
                  borderColor: d.isToday ? 'var(--ice-deep)' : undefined,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 800 }}>{d.label}</div>
                <div
                  style={{
                    height: 110,
                    display: 'flex',
                    alignItems: 'flex-end',
                    gap: 5,
                    justifyContent: 'center',
                  }}
                >
                  <div
                    style={{
                      width: 15,
                      height: Math.max(4, actH),
                      borderRadius: '6px 6px 2px 2px',
                      background: d.met ? 'var(--word)' : 'var(--ice-deep)',
                    }}
                  />
                  <div
                    style={{
                      width: 15,
                      height: Math.max(4, planH),
                      borderRadius: '6px 6px 2px 2px',
                      background: 'rgba(34, 59, 84, 0.14)',
                    }}
                  />
                </div>
                <div style={{ fontSize: 11 }} className="muted">
                  {d.actualMin}{tr(uiLang, 'p', 'm')} / {d.plannedMin}{tr(uiLang, 'p', 'm')}
                </div>
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    display: 'inline-grid',
                    placeItems: 'center',
                    background: d.met ? 'var(--word)' : 'transparent',
                    color: '#ffffff',
                    border: d.met ? '1.5px solid var(--word)' : '1.5px solid rgba(34, 59, 84, 0.2)',
                  }}
                >
                  {d.met && <Check size={13} strokeWidth={2.5} />}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Clean Radar + Mastery Ladder */}
      <div className="two-col" style={{ alignItems: 'start' }}>
        <section className="card surface-char stack-md">
          <h2>{tr(uiLang, 'Điểm các kỹ năng', 'Skill Score')}</h2>
          <HexagonRadar axes={skillAxes} />
        </section>

        <section className="card stack-md">
          <h2>{tr(uiLang, 'Mức độ thành thạo', 'Mastery Levels')}</h2>
          <div className="stack-xs">
            {([1, 2, 3, 4, 5] as MasteryStage[]).map((stage) => {
              const info = getMasteryStageInfo(stage, uiLang);
              return (
                <div
                  key={stage}
                  className="card-flat row-between"
                  style={{ padding: '11px 14px', flexWrap: 'nowrap' }}
                >
                  <div className="row" style={{ gap: 12, minWidth: 0 }}>
                    <span className={`mastery-dot stage-${stage}`}>{info.code}</span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: 14 }}>{info.title}</div>
                      <div className="muted" style={{ fontSize: 12.5 }}>{info.desc}</div>
                    </div>
                  </div>
                  <strong style={{ fontSize: 18, flexShrink: 0 }}>{stageCounts[stage]}</strong>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
