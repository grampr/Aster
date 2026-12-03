export const dayMs = 86_400_000;

export function dateDay(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return null;
  const epoch = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(epoch) || new Date(epoch).toISOString().slice(0, 10) !== value) return null;
  return epoch / dayMs;
}

export function fromDay(day: number) {
  return new Date(day * dayMs).toISOString().slice(0, 10);
}

/** Use the user's calendar day, then do timeline arithmetic in UTC to avoid DST shifts. */
export function todayDay(date = new Date()): number {
  return dateDay(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`)!;
}

export function mondayOf(day: number): number {
  return day - ((new Date(day * dayMs).getUTCDay() + 6) % 7);
}

export function displayDay(day: number): string {
  return new Intl.DateTimeFormat("ja-JP", { timeZone: "UTC", month: "numeric", day: "numeric" }).format(day * dayMs);
}

/** Return a clipped, one-based CSS column and inclusive span, or null when outside the window. */
export function timelineBar(start: string, end: string, visibleStart: number, days: number) {
  const from = dateDay(start);
  const to = dateDay(end);
  if (from === null || to === null || to < from || days <= 0) return null;
  const left = Math.max(from, visibleStart);
  const right = Math.min(to, visibleStart + days - 1);
  return left <= right ? { column: left - visibleStart + 1, span: right - left + 1 } : null;
}
