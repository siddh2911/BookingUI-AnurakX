const HOTEL_TIMEZONE = 'Asia/Kolkata';

const istFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: HOTEL_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Formats a local Date into YYYY-MM-DD without UTC conversion.
 */
export function formatYmd(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Normalizes a YYYY-MM-DD string or ISO timestamp Instant into a YYYY-MM-DD
 * calendar date in the hotel's timezone (Asia/Kolkata).
 */
export function normalizeDateInIST(dateInput: string | null | undefined): string {
  if (!dateInput) return '';
  const trimmed = String(dateInput).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed.slice(0, 10);
  }
  return istFormatter.format(parsed);
}

/**
 * Parses a YYYY-MM-DD (or ISO timestamp) into a local-midnight Date.
 * Avoids the UTC-midnight off-by-one bug of `new Date('YYYY-MM-DD')`.
 */
export function parseYmd(input: string | Date): Date {
  if (input instanceof Date) {
    return new Date(input.getFullYear(), input.getMonth(), input.getDate());
  }
  const ymd = normalizeDateInIST(input);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const d = new Date(input);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * Returns a new Date set to local midnight (00:00:00.000).
 */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Adds calendar days safely across DST boundaries.
 */
export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/**
 * Computes exact calendar-day difference (end - start), immune to DST shifts.
 */
export function diffDays(start: Date | string, end: Date | string): number {
  const s = parseYmd(start);
  const e = parseYmd(end);
  const utcStart = Date.UTC(s.getFullYear(), s.getMonth(), s.getDate());
  const utcEnd = Date.UTC(e.getFullYear(), e.getMonth(), e.getDate());
  return Math.round((utcEnd - utcStart) / 86_400_000);
}

/**
 * Today's YYYY-MM-DD in Asia/Kolkata.
 */
export function getTodayYmdInIST(): string {
  return istFormatter.format(new Date());
}

/**
 * Today's Date at local midnight representing the hotel's IST calendar date.
 */
export function getTodayInIST(): Date {
  return parseYmd(getTodayYmdInIST());
}

/**
 * Formats a date range cleanly, e.g. "25 Nov – 8 Dec 2026" or "1 – 14 Dec 2026".
 */
export function formatDateRangeLabel(start: Date, end: Date): string {
  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();
  if (sameMonth) {
    const monthYear = end.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    return `${start.getDate()} – ${end.getDate()} ${monthYear}`;
  }
  if (sameYear) {
    const s = start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    const e = end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    return `${s} – ${e}`;
  }
  const s = start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const e = end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${s} – ${e}`;
}
