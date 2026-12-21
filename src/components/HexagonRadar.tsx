import React from 'react';
import type { AttemptRecord, SkillCategory } from '../data/learnerDb';
import type { UiLang } from '../utils/i18n';

export interface SkillAxis {
  skill: SkillCategory;
  label: string;
  pct: number;
  total: number;
}

export function computeChineseSkillAxes(attempts: AttemptRecord[], lang: UiLang = 'vi'): SkillAxis[] {
  const defs: Array<{ skill: SkillCategory; label: string }> =
    lang === 'en'
      ? [
          { skill: 'listening', label: 'Listening' },
          { skill: 'speaking', label: 'Speaking' },
          { skill: 'reading', label: 'Reading' },
          { skill: 'radicals', label: 'Radicals' },
          { skill: 'characters', label: 'Characters' },
          { skill: 'grammar', label: 'Grammar' },
        ]
      : [
          { skill: 'listening', label: 'Nghe' },
          { skill: 'speaking', label: 'Nói' },
          { skill: 'reading', label: 'Đọc' },
          { skill: 'radicals', label: 'Bộ thủ' },
          { skill: 'characters', label: 'Chữ Hán' },
          { skill: 'grammar', label: 'Ngữ pháp' },
        ];

  return defs.map((d) => {
    const list = attempts.filter((a) => a.skill === d.skill);
    if (list.length === 0) return { ...d, pct: 0, total: 0 };
    const ok = list.filter((a) => a.correct).length;
    return { ...d, pct: Math.round((ok / list.length) * 100), total: list.length };
  });
}

export function HexagonRadar({
  axes,
  maxWidth = 350,
}: {
  axes: SkillAxis[];
  maxWidth?: number;
}) {
  const cx = 170;
  const cy = 155;
  const radius = 98;
  const count = axes.length;

  const pointAt = (idx: number, r: number) => {
    const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)] as const;
  };

  const rings = [0.25, 0.5, 0.75, 1];
  const dataPoints = axes
    .map((ax, idx) => {
      const r = Math.max(0.08, ax.pct / 100) * radius;
      const [x, y] = pointAt(idx, r);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      viewBox="0 0 340 315"
      style={{ width: '100%', maxWidth, height: 'auto', display: 'block', margin: '0 auto' }}
      role="img"
      aria-label="Biểu đồ 6 kỹ năng tiếng Trung"
    >
      {rings.map((ratio) => {
        const pts = axes
          .map((_, idx) => {
            const [x, y] = pointAt(idx, radius * ratio);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ');
        return (
          <polygon
            key={ratio}
            points={pts}
            fill="none"
            stroke="rgba(34, 59, 84, 0.13)"
            strokeWidth={1}
          />
        );
      })}

      {axes.map((_, idx) => {
        const [x, y] = pointAt(idx, radius);
        return (
          <line
            key={idx}
            x1={cx}
            y1={cy}
            x2={x}
            y2={y}
            stroke="rgba(34, 59, 84, 0.11)"
            strokeWidth={1}
          />
        );
      })}

      <polygon
        points={dataPoints}
        fill="rgba(77, 134, 188, 0.25)"
        stroke="#223B54"
        strokeWidth={2.1}
      />

      {axes.map((ax, idx) => {
        const r = Math.max(0.08, ax.pct / 100) * radius;
        const [dx, dy] = pointAt(idx, r);
        const [lx, ly] = pointAt(idx, radius + 30);
        return (
          <g key={ax.skill}>
            <circle cx={dx} cy={dy} r={3.8} fill="#223B54" />
            <text
              x={lx}
              y={ly - 4}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="700"
              fill="#1D2939"
              fontFamily="Nunito, sans-serif"
            >
              {ax.label}
            </text>
            <text
              x={lx}
              y={ly + 11}
              textAnchor="middle"
              fontSize="11"
              fill="#6B7A8C"
              fontFamily="Nunito, sans-serif"
            >
              {ax.total > 0 ? `${ax.pct}%` : '—'}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
