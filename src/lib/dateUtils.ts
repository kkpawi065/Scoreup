/**
 * Date helpers pinned to the school's timezone (Asia/Bangkok, UTC+7).
 *
 * `new Date().toISOString().split('T')[0]` returns the UTC date, which is the
 * previous day in Thailand between 00:00 and 06:59. That shifted check-ins,
 * submission dates and contact logs onto the wrong day, and made submissions
 * sent just after midnight on the due date look on time.
 */
export const SCHOOL_TIME_ZONE = 'Asia/Bangkok';

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: SCHOOL_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Returns YYYY-MM-DD for the given moment as seen in Asia/Bangkok. */
export function getSchoolDateString(date: Date = new Date()): string {
  const parts = dateFormatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}
