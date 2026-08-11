import React from 'react';

export default function CharWheel({ current, max, size = 34 }) {
  const stroke = 3.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = max > 0 ? Math.min(1, current / max) : 0;
  const dash = circumference * (1 - pct);
  const nearFull = pct >= 0.8;
  const full = pct >= 1;

  return (
    <div
      title={`${current}/${max} characters`}
      style={{
        position: 'absolute',
        right: '0.6rem',
        bottom: '0.6rem',
        width: size,
        height: size,
        pointerEvents: 'none',
      }}
    >
      <svg width={size} height={size}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.35)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={full ? 'var(--danger)' : nearFull ? '#a855f7' : '#c4b5fd'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dash}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '0.6rem',
          fontWeight: 700,
          color: full ? 'var(--danger)' : 'var(--text-muted)',
        }}
      >
        {current}
      </span>
    </div>
  );
}
