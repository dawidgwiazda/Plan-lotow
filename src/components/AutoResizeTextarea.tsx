import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

interface AutoResizeTextareaProps
  extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'rows'> {
  value: string;
  minHeightPx?: number;
}

/**
 * Mobile-safe auto-expanding textarea:
 * - Disables native resize handles (`resize-none`) so touch gestures never squash the box.
 * - Dynamically adjusts height to fit all lines (both Enter newlines and wrapped lines).
 * - Preserves parent scroll position while measuring and resets internal scrollTop to 0
 *   so text is never vertically clipped when blurring or switching between inputs.
 */
export const AutoResizeTextarea: React.FC<AutoResizeTextareaProps> = ({
  value,
  minHeightPx = 52,
  className = '',
  style,
  onBlur,
  onFocus,
  onInput,
  ...rest
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastWidthRef = useRef<number>(0);
  const borderYRef = useRef<number | null>(null);

  const measureBorderY = useCallback((el: HTMLTextAreaElement): number => {
    const computed = window.getComputedStyle(el);
    const borderY =
      (parseFloat(computed.borderTopWidth) || 0) + (parseFloat(computed.borderBottomWidth) || 0);
    borderYRef.current = borderY;
    return borderY;
  }, []);

  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;

    const scrollContainer = el.closest('[data-scroll-container]') as HTMLElement | null;
    const savedScrollTop = scrollContainer ? scrollContainer.scrollTop : null;

    const borderY = borderYRef.current ?? measureBorderY(el);
    el.style.height = 'auto';
    const nextHeight = Math.max(minHeightPx, Math.ceil(el.scrollHeight + borderY));

    el.style.height = `${nextHeight}px`;
    el.scrollTop = 0;

    if (scrollContainer && savedScrollTop !== null && scrollContainer.scrollTop !== savedScrollTop) {
      scrollContainer.scrollTop = savedScrollTop;
    }
  }, [minHeightPx, measureBorderY]);

  useLayoutEffect(() => {
    adjustHeight();
  }, [value, adjustHeight]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;

    lastWidthRef.current = el.clientWidth;
    measureBorderY(el);

    let rafId: number | null = null;
    const scheduleAdjust = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (textareaRef.current) {
          measureBorderY(textareaRef.current);
          adjustHeight();
        }
      });
    };

    window.addEventListener('resize', scheduleAdjust);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        const currentWidth = el.clientWidth;
        if (currentWidth > 0 && currentWidth !== lastWidthRef.current) {
          lastWidthRef.current = currentWidth;
          scheduleAdjust();
        }
      });
      observer.observe(el);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleAdjust);
      observer?.disconnect();
    };
  }, [adjustHeight, measureBorderY]);

  return (
    <textarea
      {...rest}
      ref={textareaRef}
      rows={1}
      value={value}
      onInput={(e) => {
        adjustHeight();
        onInput?.(e);
      }}
      onFocus={(e) => {
        adjustHeight();
        onFocus?.(e);
      }}
      onBlur={(e) => {
        e.currentTarget.scrollTop = 0;
        adjustHeight();
        onBlur?.(e);
      }}
      style={{
        ...style,
        minHeight: `${minHeightPx}px`,
      }}
      className={`block w-full resize-none overflow-hidden leading-normal ${className}`.trim()}
    />
  );
};
