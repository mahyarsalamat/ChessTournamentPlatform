import { TIME_ZONE } from "./dates";

const tehranParts = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

export type TehranLocal = { date: string; time: string };

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Tehran wall-clock parts of a UTC instant, as Gregorian `YYYY-MM-DD` + `HH:MM`. */
export function utcToTehranLocal(instant: Date): TehranLocal {
  const parts = Object.fromEntries(tehranParts.formatToParts(instant).map(({ type, value }) => [type, value]));
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${pad(Number(parts.hour) % 24)}:${parts.minute}`,
  };
}

/**
 * Converts a Tehran wall-clock date+time (as entered in the organizer form)
 * to the UTC instant stored in the database. Iterating the offset handles
 * historical offset changes without hard-coding +03:30.
 */
export function tehranLocalToUtc(dateIso: string, time: string): Date | null {
  const dateMatch = DATE_PATTERN.exec(dateIso.trim());
  const timeMatch = TIME_PATTERN.exec(time.trim());
  if (!dateMatch || !timeMatch) return null;
  const [, year, month, day] = dateMatch.map(Number) as unknown as [string, number, number, number];
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const desiredAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(desiredAsUtc);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null;
  }

  let guess = desiredAsUtc;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const local = utcToTehranLocal(new Date(guess));
    const [ly, lm, ld] = local.date.split("-").map(Number);
    const [lh, lmin] = local.time.split(":").map(Number);
    const shownAsUtc = Date.UTC(ly, lm - 1, ld, lh, lmin);
    const diff = desiredAsUtc - shownAsUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

/** Parses an HTML `datetime-local` value (`YYYY-MM-DDTHH:mm`) as Tehran wall-clock time. */
export function tehranDateTimeInputToIso(value: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2})?$/.exec(value.trim());
  if (!match) return null;
  const utc = tehranLocalToUtc(match[1], match[2]);
  return utc ? utc.toISOString() : null;
}

/** Formats a UTC instant as an HTML `datetime-local` value in Tehran wall-clock time. */
export function isoToTehranDateTimeInput(value: string | Date): string {
  const instant = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(instant.getTime())) return "";
  const local = utcToTehranLocal(instant);
  return `${local.date}T${local.time}`;
}

/** Adds whole days to a Gregorian ISO date (`YYYY-MM-DD`) without timezone shifts. */
export function addIsoDays(dateIso: string, days: number): string {
  const match = DATE_PATTERN.exec(dateIso);
  if (!match) return dateIso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function isoDateFromDate(date: Date): string {
  return utcToTehranLocal(date).date;
}

export { pad as pad2 };
