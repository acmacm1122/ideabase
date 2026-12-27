import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
if (!url || !key) throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY');

// Stop requests from hanging forever. 90s leaves room for slow uploads.
const timedFetch: typeof fetch = (input, init) => {
  const c = new AbortController();
  const timer = setTimeout(() => c.abort(), 90_000);
  init?.signal?.addEventListener('abort', () => c.abort());
  return fetch(input, { ...init, signal: c.signal }).finally(() => clearTimeout(timer));
};
export const supabase = createClient(url, key, { global: { fetch: timedFetch } });
