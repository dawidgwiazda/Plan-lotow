let activeLockCount = 0;
let savedBodyOverflow = '';

/**
 * Reference-counted body scroll lock for stacked modals.
 * Ensures simultaneous modal closures (e.g., ConfirmModal + FlightModal)
 * always restore scrolling regardless of React cleanup order.
 */
export function acquireBodyScrollLock(): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }

  if (activeLockCount === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  activeLockCount += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeLockCount = Math.max(0, activeLockCount - 1);
    if (activeLockCount === 0) {
      document.body.style.overflow = savedBodyOverflow;
    }
  };
}
