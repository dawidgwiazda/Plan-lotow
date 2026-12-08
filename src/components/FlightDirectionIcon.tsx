import React from 'react';
import {
  FLIGHT_DIRECTION_STYLES,
  LANDING_ARROW_SVG_PATH,
  TAKEOFF_ARROW_SVG_PATH,
  type FlightDirection,
} from '../lib/flightDirection';

interface FlightDirectionIconProps {
  direction: FlightDirection;
  size?: 'xs' | 'sm' | 'md';
  highlightedColor?: string;
  decorative?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md', { box: string; plain: string }> = {
  xs: { box: 'w-4 h-4 rounded-[4px]', plain: 'w-3.5 h-3.5' },
  sm: { box: 'w-[18px] h-[18px] rounded-[5px]', plain: 'w-4 h-4' },
  md: { box: 'w-5 h-5 rounded-[5px]', plain: 'w-4 h-4' },
};

export const FlightDirectionIcon: React.FC<FlightDirectionIconProps> = ({
  direction,
  size = 'md',
  highlightedColor,
  decorative = false,
  className = '',
}) => {
  const palette = FLIGHT_DIRECTION_STYLES[direction];
  const path = direction === 'takeoff' ? TAKEOFF_ARROW_SVG_PATH : LANDING_ARROW_SVG_PATH;
  const dims = SIZE_CLASSES[size];

  const ariaProps = decorative
    ? { 'aria-hidden': true as const }
    : { role: 'img' as const, 'aria-label': palette.label };

  if (highlightedColor) {
    return (
      <span
        {...ariaProps}
        title={decorative ? undefined : palette.label}
        data-flight-direction={direction}
        className={`inline-flex items-center justify-center shrink-0 ${dims.plain} ${className}`}
      >
        <svg viewBox="3 3 18 18" className="w-full h-full" aria-hidden="true">
          <path d={path} fill={highlightedColor} />
        </svg>
      </span>
    );
  }

  return (
    <span
      {...ariaProps}
      title={decorative ? undefined : palette.label}
      data-flight-direction={direction}
      style={{
        backgroundColor: palette.badgeBg,
        borderColor: palette.badgeBorder,
      }}
      className={`inline-flex items-center justify-center shrink-0 border ${dims.box} ${className}`}
    >
      <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
        <path d={path} fill={palette.arrowColor} />
      </svg>
    </span>
  );
};
