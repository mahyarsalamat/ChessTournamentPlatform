import { TIME_ZONE } from "./dates";

const tehranDate = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's calendar date in Tehran as YYYY-MM-DD (locale and calendar independent). */
export function tehranDateIso(date: Date = new Date()): string {
  const parts = Object.fromEntries(tehranDate.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Full years between a YYYY-MM-DD birth date and a YYYY-MM-DD reference day. */
export function calculateAge(birthDateIso: string | null | undefined, todayIso: string): number | null {
  if (!birthDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(birthDateIso) || !/^\d{4}-\d{2}-\d{2}$/.test(todayIso)) return null;
  if (birthDateIso > todayIso) return null;

  const [birthYear, birthMonth, birthDay] = birthDateIso.split("-").map(Number);
  const [todayYear, todayMonth, todayDay] = todayIso.split("-").map(Number);
  let age = todayYear - birthYear;
  if (todayMonth < birthMonth || (todayMonth === birthMonth && todayDay < birthDay)) age -= 1;
  return age >= 0 ? age : null;
}
