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

  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;

    const scrollContainer = el.closest('[data-scroll-container]') as HTMLElement | null;
    const savedScrollTop = scrollContainer ? scrollContainer.scrollTop : null;

    el.style.height = 'auto';
    const computed = window.getComputedStyle(el);
    const borderY =
      (parseFloat(computed.borderTopWidth) || 0) + (parseFloat(computed.borderBottomWidth) || 0);
    const nextHeight = Math.max(minHeightPx, Math.ceil(el.scrollHeight + borderY));

    el.style.height = `${nextHeight}px`;
    el.scrollTop = 0;

    if (scrollContainer && savedScrollTop !== null && scrollContainer.scrollTop !== savedScrollTop) {
      scrollContainer.scrollTop = savedScrollTop;
    }
  }, [minHeightPx]);

  useLayoutEffect(() => {
    adjustHeight();
  }, [value, adjustHeight]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;

    lastWidthRef.current = el.clientWidth;

    const handleResize = () => {
      adjustHeight();
    };

    window.addEventListener('resize', handleResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        const currentWidth = el.clientWidth;
        if (currentWidth > 0 && currentWidth !== lastWidthRef.current) {
          lastWidthRef.current = currentWidth;
          adjustHeight();
        }
      });
      observer.observe(el);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [adjustHeight]);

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
