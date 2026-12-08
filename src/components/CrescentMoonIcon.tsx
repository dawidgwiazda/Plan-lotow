import React from 'react';

export const CRESCENT_MOON_PATH =
  'M22.08 12.88A10.08 10.08 0 1 1 11.12 1.92A7.84 7.84 0 0 0 22.08 12.88Z';

interface CrescentMoonIconProps {
  className?: string;
  style?: React.CSSProperties;
}

export const CrescentMoonIcon: React.FC<CrescentMoonIconProps> = ({ className, style }) => (
  <svg
    className={className}
    style={style}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d={CRESCENT_MOON_PATH} />
  </svg>
);
