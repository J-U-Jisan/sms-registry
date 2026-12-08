export const TIME_ZONE_COOKIE = "registry_timezone";

export function validTimeZone(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 100) return null;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return value;
  } catch {
    return null;
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function partsAt(date: Date, timeZone: string) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    });
    // Bound the cache even if many different valid timezone cookies are sent.
    if (formatters.size >= 100) formatters.clear();
    formatters.set(timeZone, formatter);
  }
  return Object.fromEntries(formatter.formatToParts(date).map(({ type, value }) => [type, value]));
}

export function localDateInput(date: Date, timeZone: string) {
  const parts = partsAt(date, timeZone);
  return `${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}`;
}

export function localDateTimeInput(date: Date, timeZone: string) {
  const parts = partsAt(date, timeZone);
  return `${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** Calendar dates are represented at UTC midnight, without shifting the date. */
export function calendarToday(now = new Date(), timeZone = "UTC") {
  return new Date(`${localDateInput(now, timeZone)}T00:00:00.000Z`);
}

export function nextCalendarDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/** Resolve a wall-clock input using the timezone's offsets, including DST. */
export function localDateTimeToUtc(value: string, timeZone: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) || !validTimeZone(timeZone)) {
    throw new Error("Enter a valid local date and time.");
  }
  const wall = new Date(`${value}:00.000Z`);
  if (Number.isNaN(wall.getTime()) || wall.toISOString().slice(0, 16) !== value) {
    throw new Error("Enter a valid local date and time.");
  }
  const offsets = new Set<number>();
  for (let hours = -36; hours <= 36; hours += 6) {
    const probe = new Date(wall.getTime() + hours * 3_600_000);
    const parts = partsAt(probe, timeZone);
    const asUtc = Date.parse(`${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`);
    offsets.add(asUtc - probe.getTime());
  }
  const candidates = [...offsets]
    .map((offset) => new Date(wall.getTime() - offset))
    .filter((candidate) => localDateTimeInput(candidate, timeZone) === value)
    .sort((left, right) => left.getTime() - right.getTime());
  if (!candidates.length) {
    throw new Error("This local time does not exist because the clocks change. Choose another time.");
  }
  // A repeated autumn hour uses its first occurrence for newly entered times.
  return candidates[0].toISOString();
}

/** Keep an unchanged instant's precision and its occurrence in a repeated hour. */
export function dateTimeFormValue(value: string, timeZone: string, original?: string) {
  if (original && localDateTimeInput(new Date(original), timeZone) === value) return new Date(original).toISOString();
  return localDateTimeToUtc(value, timeZone);
}

/** First instant of a local calendar day, including days whose midnight is skipped. */
export function localDayStart(value: string, timeZone: string) {
  const midnight = Date.parse(`${value}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(midnight)
    || new Date(midnight).toISOString().slice(0, 10) !== value || !validTimeZone(timeZone)) {
    throw new Error("Enter a valid date and timezone.");
  }
  // Calendar dates increase monotonically across modern timezone transitions.
  let low = midnight - 36 * 3_600_000;
  let high = midnight + 36 * 3_600_000;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (localDateInput(new Date(middle), timeZone) < value) low = middle + 1;
    else high = middle;
  }
  return new Date(low);
}

export function deadlineRange(from: string | undefined, to: string | undefined, timeZone: string) {
  return {
    ...(from ? { gte: localDayStart(from, timeZone) } : {}),
    ...(to ? { lt: localDayStart(nextCalendarDate(to), timeZone) } : {}),
  };
}
