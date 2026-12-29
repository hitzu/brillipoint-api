/** Where a client came from. Unrelated to `contracts.origin`. */
export const LEAD_SOURCES = [
  'facebook',
  'instagram',
  'bodas_com',
  'referral',
  'past_event',
  'expo',
  'other',
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];

export const FOLLOW_UP_REASONS = [
  'price',
  'other_service',
  'date',
  'comparing',
  'no_answer',
  'other',
] as const;

export type FollowUpReason = (typeof FOLLOW_UP_REASONS)[number];
