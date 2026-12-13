/** Days back that are named relative to today, "Today" to "6 days ago" */
const RELATIVE_DAYS = 6;

/** Whole calendar days from the day of `date` to the day of `now`, in local time */
function daysBetween(date: Date, now: Date): number {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // Rounded, since a day across a daylight saving change is 23 or 25 hours
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

/**
 * The day a workout was on: "Today", "Yesterday" and "2 days ago" up to six
 * days back, then the date, "Thu, Dec 4", with the year only when it is not
 * this year. The words come from the browser in the user's language.
 */
export function relativeDay(date: Date, now: Date, locale: string): string {
  const days = daysBetween(date, now);
  if (days >= 0 && days <= RELATIVE_DAYS) {
    const words = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-days, "day");
    return words.charAt(0).toLocaleUpperCase(locale) + words.slice(1);
  }
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  }).format(date);
}

/** The time of day a workout started, in the user's clock */
export function startTime(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeStyle: "short" }).format(date);
}
