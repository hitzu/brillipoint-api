import { formatDateTimeInTimeZone } from '../common/utils/format-datetime-in-time-zone';

const DAY_IN_MS = 86_400_000;

export const DEFAULT_VALIDITY_DAYS = 5;

/** Civil date in Mexico City, where a quote's day ends. */
export const businessDate = (instant: Date) =>
  formatDateTimeInTimeZone(instant, 'America/Mexico_City').slice(0, 10);

export const validUntilFrom = (from: Date, days: number) =>
  new Date(Date.parse(businessDate(from)) + days * DAY_IN_MS)
    .toISOString()
    .slice(0, 10);
