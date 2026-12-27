const HOUR = 3_600_000

/** The day of the month of a month's n-th Sunday (month from 0). */
const nthSunday = (year: number, month: number, n: number): number => {
	const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay()
	return 1 + ((7 - firstWeekday) % 7) + (n - 1) * 7
}

/**
 * How many hours Pacific Time is behind UTC at a moment: 7 from the second Sunday in March, 2:00,
 * to the first Sunday in November, 2:00 (US daylight saving time); 8 otherwise.
 */
const pacificOffset = (time: number): number => {
	const year = new Date(time).getUTCFullYear()
	const start = Date.UTC(year, 2, nthSunday(year, 2, 2), 10)
	const end = Date.UTC(year, 10, nthSunday(year, 10, 1), 9)
	return time >= start && time < end ? 7 : 8
}

/**
 * When Google Cloud's daily quotas start again: the next midnight in Pacific Time (in Belgrade
 * 9:00, in Moscow 11:00), not the user's own.
 */
export const nextGoogleQuotaReset = (now: number = Date.now()): Date => {
	// Pacific wall-clock time, read as UTC.
	const pacific = new Date(now - pacificOffset(now) * HOUR)
	const midnight = Date.UTC(
		pacific.getUTCFullYear(),
		pacific.getUTCMonth(),
		pacific.getUTCDate() + 1
	)
	// The clocks change at 2:00, so midnight has the offset of the day before the change.
	return new Date(midnight + pacificOffset(midnight + 8 * HOUR) * HOUR)
}
