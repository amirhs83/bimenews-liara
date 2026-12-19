// Display formatting helpers for posts on the public site (server-side).

export function faDigits(s: string | number): string {
  return String(s).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]);
}

const date = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran" });
const time = new Intl.DateTimeFormat("fa-IR", {
  timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const longDate = new Intl.DateTimeFormat("fa-IR", {
  timeZone: "Asia/Tehran", day: "numeric", month: "long", year: "numeric",
});

export function faDate(d: Date): string {
  return date.format(d);
}

export function faTime(d: Date): string {
  return time.format(d);
}

export function faDateLong(d: Date): string {
  return longDate.format(d);
}

export function faViews(n: number): string {
  return n.toLocaleString("fa-IR");
}

/** Persian relative time from a real timestamp — «۳ ساعت پیش» style. */
export function faRelativeTime(d: Date, now: Date = new Date()): string {
  const diffMin = Math.max(0, Math.floor((now.getTime() - d.getTime()) / 60000));
  if (diffMin < 1) return "همین لحظه";
  if (diffMin < 60) return `${faDigits(diffMin)} دقیقه پیش`;
  const h = Math.floor(diffMin / 60);
  if (h < 24) return `${faDigits(h)} ساعت پیش`;
  const days = Math.floor(h / 24);
  if (days < 31) return `${faDigits(days)} روز پیش`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${faDigits(months)} ماه پیش`;
  return `${faDigits(Math.floor(days / 365))} سال پیش`;
}

/** seconds -> "m:ss" in Persian digits */
export function faDuration(seconds: number | null | undefined): string | null {
  if (seconds == null || seconds <= 0) return null;
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return faDigits(`${m}:${String(s).padStart(2, "0")}`);
}
