import React from 'react';
import { useLearner } from '../context/LearnerContext';
import { tr } from '../utils/i18n';

export function BearLoadingBar({
  label,
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  const { uiLang } = useLearner();
  const displayLabel = label || tr(uiLang, 'Đang chấm câu...', 'Grading sentences...');
  return (
    <div className={`bear-loader ${compact ? 'compact' : ''}`} role="status" aria-live="polite">
      <div className="bear-loader-head">
        <span className="bear-loader-label">{displayLabel}</span>
        <span className="bear-loader-dots" aria-hidden="true">✨</span>
      </div>
      <div className="bear-track">
        <div className="bear-track-fill" />
        <span className="bear-runner" aria-hidden="true">
          🐳
        </span>
      </div>
    </div>
  );
}
