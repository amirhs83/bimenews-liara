// The native datetime-local control has no time zone. Its wall clock is Tehran.
const tehran = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tehran",
  calendar: "gregory",
  numberingSystem: "latn",
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function tehranInput(date: Date): string {
  const parts = tehran.formatToParts(date);
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

export function publicationIso(input: string, original?: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) return null;

  // Keep the exact instant (including seconds) on unrelated edits.
  if (original && tehranInput(new Date(original)) === input) return original;

  // Solve for the instant that formats to the requested wall time. Always
  // parse with Z so the editor's device time zone never enters the calculation.
  const wall = Date.parse(input + "Z");
  if (!Number.isFinite(wall)) return null;
  let instant = wall;
  for (let attempt = 0; attempt < 3; attempt++) {
    const date = new Date(instant);
    const displayed = tehranInput(date);
    if (displayed === input) return date.toISOString();
    instant += wall - Date.parse(displayed + "Z");
  }
  // Reject invalid dates and skipped local minutes at historic DST changes.
  return null;
}
