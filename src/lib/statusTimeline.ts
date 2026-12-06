import { isValidIsoDate } from './schedule';
import type { ScheduleDay, StatusHistoryMap } from './types';

export function sanitizeStatusList(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return items.map((s) => String(s ?? '').trim()).filter(Boolean);
}

export function sanitizeStatusHistory(raw: unknown): StatusHistoryMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: StatusHistoryMap = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!isValidIsoDate(key) || !Array.isArray(value)) continue;
    // Preserve explicit empty arrays [] so clearing statuses on a date stays effective forward
    result[key] = sanitizeStatusList(value);
  }
  return result;
}

function cloneStatusHistory(history: StatusHistoryMap): StatusHistoryMap {
  const copy: StatusHistoryMap = {};
  for (const [date, list] of Object.entries(history)) {
    if (isValidIsoDate(date) && Array.isArray(list)) {
      copy[date] = [...list];
    }
  }
  return copy;
}

/**
 * Returns the anchor ISO date for reading & writing statuses for the currently open day(s).
 * Uses the latest valid date in the open view so multi-day views match displayed statuses
 * 1-to-1 and edits never leak backwards to earlier dates.
 */
export function getStatusAnchorDate(days: readonly ScheduleDay[]): string | null {
  let latest: string | null = null;
  for (const day of days) {
    if (isValidIsoDate(day?.date)) {
      if (!latest || day.date > latest) {
        latest = day.date;
      }
    }
  }
  return latest;
}

/**
 * Resolves the effective statuses for a target ISO date by inheriting the most recent
 * snapshot on or before targetDate (k <= targetDate). Never pulls statuses backwards
 * from future dates (k > targetDate).
 */
export function resolveStatusesForDate(
  history: StatusHistoryMap,
  targetDate: string | null
): string[] {
  if (!targetDate || !isValidIsoDate(targetDate)) return [];

  let bestDate: string | null = null;
  for (const key of Object.keys(history)) {
    if (!isValidIsoDate(key)) continue;
    if (key <= targetDate && (!bestDate || key > bestDate)) {
      bestDate = key;
    }
  }

  return bestDate ? [...history[bestDate]] : [];
}

export function resolveStatusesForDays(
  history: StatusHistoryMap,
  days: readonly ScheduleDay[]
): string[] {
  return resolveStatusesForDate(history, getStatusAnchorDate(days));
}

/**
 * Adds a status effective from `fromDate` onward:
 * - Never modifies any earlier date (< fromDate).
 * - Creates/updates the snapshot at `fromDate`.
 * - Propagates the added status forward to any existing snapshots on later dates (> fromDate).
 */
export function addStatusFromDate(
  history: StatusHistoryMap,
  fromDate: string,
  rawText: string
): StatusHistoryMap {
  const text = String(rawText ?? '').trim();
  if (!text || !isValidIsoDate(fromDate)) return history;

  const next = cloneStatusHistory(history);
  const base = resolveStatusesForDate(history, fromDate);
  next[fromDate] = base.includes(text) ? [...base] : [...base, text];

  for (const date of Object.keys(next)) {
    if (date > fromDate && !next[date].includes(text)) {
      next[date] = [...next[date], text];
    }
  }

  return next;
}

/**
 * Updates a status at `idx` effective from `fromDate` onward:
 * - Never modifies any earlier date (< fromDate).
 * - Updates the snapshot at `fromDate`.
 * - Propagates the rename forward to later snapshots (> fromDate) that still contain the old text.
 */
export function updateStatusFromDate(
  history: StatusHistoryMap,
  fromDate: string,
  idx: number,
  rawNewText: string
): StatusHistoryMap {
  const newText = String(rawNewText ?? '').trim();
  if (!newText || !isValidIsoDate(fromDate)) return history;

  const base = resolveStatusesForDate(history, fromDate);
  if (idx < 0 || idx >= base.length) return history;

  const oldText = base[idx];
  const next = cloneStatusHistory(history);
  next[fromDate] = base.map((item, i) => (i === idx ? newText : item));

  if (oldText !== newText) {
    for (const date of Object.keys(next)) {
      if (date > fromDate && next[date].includes(oldText)) {
        next[date] = next[date].map((item) => (item === oldText ? newText : item));
      }
    }
  }

  return next;
}

/**
 * Deletes a status at `idx` effective from `fromDate` onward:
 * - Never modifies any earlier date (< fromDate).
 * - Records the updated snapshot (including explicit []) at `fromDate` so future days see the removal.
 * - Removes the deleted item from any existing snapshots on later dates (> fromDate).
 */
export function deleteStatusFromDate(
  history: StatusHistoryMap,
  fromDate: string,
  idx: number
): StatusHistoryMap {
  if (!isValidIsoDate(fromDate)) return history;

  const base = resolveStatusesForDate(history, fromDate);
  if (idx < 0 || idx >= base.length) return history;

  const removedText = base[idx];
  const next = cloneStatusHistory(history);
  next[fromDate] = base.filter((_, i) => i !== idx);

  for (const date of Object.keys(next)) {
    if (date > fromDate) {
      next[date] = next[date].filter((item) => item !== removedText);
    }
  }

  return next;
}

/**
 * Sets an explicit snapshot for `date` (used when importing a plan file or replacing via OCR)
 * without retroactively altering earlier dates or overwriting distinct future snapshots.
 */
export function setStatusesSnapshotAtDate(
  history: StatusHistoryMap,
  date: string,
  statuses: readonly string[]
): StatusHistoryMap {
  if (!isValidIsoDate(date)) return history;
  const next = cloneStatusHistory(history);
  next[date] = sanitizeStatusList(statuses);
  return next;
}
