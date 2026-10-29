export type SubscriptionStatus =
  'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'CANCEL_AT_PERIOD_END' | 'CANCELLED' | 'EXPIRED';
export const subscriptionStates: { value: SubscriptionStatus; label: string }[] = [
  { value: 'TRIAL', label: 'Trial' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PAST_DUE', label: 'Past due' },
  { value: 'CANCEL_AT_PERIOD_END', label: 'Cancel at period end' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'EXPIRED', label: 'Expired' },
];

export const changeTiming = [
  { value: 'NEXT_PERIOD', label: 'Next billing period' },
  { value: 'IMMEDIATELY', label: 'Immediately through checkout' },
];
export function canChangeSubscription(status: SubscriptionStatus) {
  return ['TRIAL', 'ACTIVE', 'PAST_DUE', 'CANCEL_AT_PERIOD_END'].includes(status);
}
