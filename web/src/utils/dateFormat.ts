/**
 * A day as "Mon, 14 Dec", in the order and words of the locale, with the
 * year only when it is not the year of `now`. The Log's cards and the
 * This week card write days the same way.
 */
export function weekdayDate(date: Date, locale: string, now = new Date()): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  }).format(date);
}

/** The time of day a workout started, in the user's clock */
export function startTime(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeStyle: "short" }).format(date);
}
