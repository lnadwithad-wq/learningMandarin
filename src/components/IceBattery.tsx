import React from 'react';

interface IceBatteryProps {
  ratio: number;
  title?: string;
}

export function IceBattery({ ratio, title }: IceBatteryProps) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const filledSegments =
    clamped >= 0.999 ? 4 : clamped >= 0.68 ? 3 : clamped >= 0.36 ? 2 : clamped > 0 ? 1 : 0;

  return (
    <span
      className={`ice-battery ${filledSegments === 4 ? 'full' : ''}`}
      title={title}
      aria-label={title || `Progress ${filledSegments} of 4`}
    >
      <span className="ice-battery-body">
        {[0, 1, 2, 3].map((idx) => (
          <span
            key={idx}
            className={`ice-battery-seg ${idx < filledSegments ? 'filled' : ''}`}
          />
        ))}
      </span>
    </span>
  );
}
