import React from 'react';

export const CRESCENT_MOON_PATH =
  'M12.83 2.54A9.5 9.5 0 1 1 3.07 15.25A8.3 8.3 0 1 0 12.83 2.54Z';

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
