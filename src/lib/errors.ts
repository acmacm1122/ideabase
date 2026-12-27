export const T = {
  loading: 'Loading…',
  network: 'Network problem. Try again.',
  auth: 'Sign-in failed. Try again.',
  load: 'Could not load.',
  upload: 'Upload failed. Try again.',
  save: 'Could not save. Try again.',
};
const rules: [RegExp, string][] = [
  [/failed to fetch|networkerror|load failed|fetch failed|abort/i, T.network],
  [/invalid login/i, 'Wrong email or password.'],
  [/email not confirmed/i, 'Confirm your email first.'],
  [/already registered/i, 'Account already exists.'],
  [/password should|weak password/i, 'Use a stronger password.'],
  [/rate limit|too many|security purposes/i, 'Too many attempts. Wait a moment.'],
  [/one_pending/i, 'A payment is already under review.'],
  [/one_txn/i, 'Transaction reference already used.'],
  [/ideas_slug_key/i, 'Slug already used.'],
  [/maximum allowed size|too large/i, 'Image must be 5MB or less.'],
  [/already reviewed/i, 'Already reviewed.'],
  [/jwt|refresh token/i, 'Please sign in again.'],
];
export function errorText(error: { message: string } | null | undefined, fallback: string): string {
  if (!navigator.onLine) return T.network;
  return rules.find(([r]) => r.test(error?.message ?? ''))?.[1] ?? fallback;
}
