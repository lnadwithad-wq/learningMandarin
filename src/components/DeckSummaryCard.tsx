import React, { useEffect, useRef } from 'react';
import { RotateCcw, Shuffle, Volume2 } from 'lucide-react';
import {
  computeDeckMetrics,
  formatDeckTime,
  type DeckOutcomeTier,
} from '../utils/gamification';
import { speakChinese } from '../utils/audioEngine';
import { playTierFanfare } from '../utils/soundEngine';
import { useLearner } from '../context/LearnerContext';
import { tr } from '../utils/i18n';

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  color: string;
  shape: 'rect' | 'circle';
  alpha: number;
  gravity: number;
  drag: number;
}

const PALETTE = [
  '#8CCEF5', // Cloud sky
  '#6BC2B2', // Soft jade
  '#F5CA69', // Soft butter gold
  '#E69BBE', // Soft blossom
  '#A59CE0', // Soft lavender
];

export function CelebrationCanvas({ intensity }: { intensity: 'high' | 'medium' | 'soft' | 'none' }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || intensity === 'none') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const width = canvas.width / dpr;
    const height = canvas.height / dpr;
    const particles: ConfettiParticle[] = [];

    // Gentle side-edge fountains so confetti frames the card instead of cluttering the text
    const spawnSide = (fromLeft: boolean, count: number) => {
      const originX = fromLeft ? width * 0.06 : width * 0.94;
      const originY = height * 0.36;
      for (let i = 0; i < count; i++) {
        const baseAngle = fromLeft ? -Math.PI * 0.28 : -Math.PI * 0.72;
        const angle = baseAngle + (Math.random() - 0.5) * 0.65;
        const speed = (intensity === 'soft' ? 2.0 : 3.2) + Math.random() * 3.4;
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.8,
          size: 4.5 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.16,
          color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
          shape: Math.random() > 0.45 ? 'rect' : 'circle',
          alpha: 0.75,
          gravity: 0.085,
          drag: 0.985,
        });
      }
    };

    const count = intensity === 'high' ? 26 : intensity === 'medium' ? 18 : 10;
    spawnSide(true, count);
    spawnSide(false, count);

    let frames = 0;
    const render = () => {
      frames++;
      ctx.clearRect(0, 0, width, height);
      let alive = 0;

      for (const p of particles) {
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        if (frames > 55) p.alpha -= 0.011;
        if (p.alpha <= 0 || p.y > height + 20) continue;
        alive++;

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;

        if (p.shape === 'rect') {
          ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.38, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (alive > 0 && frames < 200) {
        rafId = window.requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [intensity]);

  if (intensity === 'none') return null;
  return <canvas ref={canvasRef} className="summary-canvas" aria-hidden="true" />;
}

export interface DeckSummaryCardProps {
  correct: number;
  total: number;
  elapsedSeconds: number;
  maxStreak?: number;
  subtitle?: string;
  onRetry: () => void;
  onShuffle?: () => void;
  extraAction?: React.ReactNode;
}

export function DeckSummaryCard({
  correct,
  total,
  elapsedSeconds,
  maxStreak,
  subtitle,
  onRetry,
  onShuffle,
  extraAction,
}: DeckSummaryCardProps) {
  const { uiLang } = useLearner();
  const metrics = computeDeckMetrics({ correct, total, elapsedSeconds, maxStreak });
  const tierClass: Record<DeckOutcomeTier, string> = {
    S: 'tier-s',
    A: 'tier-a',
    B: 'tier-b',
    C: 'tier-c',
  };

  useEffect(() => {
    playTierFanfare(metrics.outcome.tier);
  }, [metrics.outcome.tier]);

  return (
    <div className="duo-card summary-card">
      <CelebrationCanvas intensity={metrics.outcome.confetti} />

      <div className="summary-content">
        <div className={`summary-badge-ring ${tierClass[metrics.outcome.tier]}`}>
          {metrics.outcome.emoji}
        </div>

        <div className="stack-xs" style={{ justifyItems: 'center' }}>
          <button
            type="button"
            className="ghost"
            style={{ padding: '2px 10px', gap: 6 }}
            onClick={() => speakChinese(metrics.outcome.zh)}
            title={tr(uiLang, 'Nghe phát âm', 'Listen')}
          >
            <span className="zh" style={{ fontSize: 32, fontWeight: 800, color: 'var(--ink-deep)' }}>
              {metrics.outcome.zh}
            </span>
            <Volume2 size={16} />
          </button>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--ink-deep)' }}>
            {uiLang === 'en' ? metrics.outcome.en : metrics.outcome.vi}
          </div>
          {subtitle && (
            <p className="muted" style={{ fontSize: 13.5, maxWidth: 380 }}>
              {subtitle}
            </p>
          )}
        </div>

        <div className="summary-metrics">
          <div className="summary-metric">
            <span className="summary-metric-val">{metrics.accuracyLabel}</span>
            <span className="summary-metric-lbl">
              {tr(uiLang, 'Đúng', 'Correct')} {metrics.correct}/{metrics.total}
            </span>
          </div>
          <div className="summary-metric">
            <span className="summary-metric-val">{formatDeckTime(metrics.elapsedSeconds)}</span>
            <span className="summary-metric-lbl">
              {metrics.avgSecondsPerCard > 0
                ? `~${metrics.avgSecondsPerCard}s / ${tr(uiLang, 'thẻ', 'card')}`
                : tr(uiLang, 'Thời gian', 'Time')}
            </span>
          </div>
          <div className="summary-metric">
            <span className="summary-metric-val">{metrics.maxStreak}</span>
            <span className="summary-metric-lbl">{tr(uiLang, 'Chuỗi đúng', 'Best streak')}</span>
          </div>
        </div>

        <div className="row-wrap" style={{ justifyContent: 'center', marginTop: 4 }}>
          <button type="button" className="primary" onClick={onRetry}>
            <RotateCcw size={15} /> {tr(uiLang, 'Luyện lại', 'Practice again')}
          </button>
          {onShuffle && (
            <button type="button" onClick={onShuffle}>
              <Shuffle size={15} /> {tr(uiLang, 'Trộn bộ mới', 'New shuffle')}
            </button>
          )}
          {extraAction}
        </div>
      </div>
    </div>
  );
}
