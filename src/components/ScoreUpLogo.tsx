import React from 'react';

interface ScoreUpLogoProps {
  size?: number;
  className?: string;
}

export default function ScoreUpLogo({ size = 40, className = '' }: ScoreUpLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 160 160"
      role="img"
      aria-label="ScoreUp"
      className={`shrink-0 block ${className}`.trim()}
    >
      <rect width="160" height="160" rx="46" fill="#EFE6FF" />
      <rect x="34" y="92" width="26" height="34" rx="13" fill="#A8EBD6" />
      <rect x="67" y="72" width="26" height="54" rx="13" fill="#FFB3D0" />
      <rect x="100" y="48" width="26" height="78" rx="13" fill="#A793F5" />
      <path
        transform="translate(113 29)"
        d="M0,-12 Q2,-2 12,0 Q2,2 0,12 Q-2,2 -12,0 Q-2,-2 0,-12Z"
        fill="#FFD98A"
      />
    </svg>
  );
}
