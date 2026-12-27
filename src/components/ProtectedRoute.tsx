import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { T, errorText } from '../lib/errors';
import type { Profile, PaymentSubmission } from '../types/database';

type Latest = Pick<PaymentSubmission, 'status' | 'admin_note'>;
type State = { loading: boolean; profile?: Profile; latest?: Latest; error?: string };
const Auth = createContext<State & { refresh: () => Promise<void> }>({ loading: true, refresh: async () => {} });
export const useAuth = () => useContext(Auth);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, set] = useState<State>({ loading: true });
  const session = useRef<Session | null>(null);
  const run = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++run.current;
    const s = session.current;
    if (!s) return set({ loading: false });
    set(prev => prev.profile?.id === s.user.id ? prev : { loading: true });
    const [p, sub] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', s.user.id).single(),
      supabase.from('payment_submissions').select('status,admin_note').eq('user_id', s.user.id)
        .order('created_at', { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (id !== run.current) return; // a newer request replaced this one
    const failed = p.error || sub.error;
    // Keep the last good data if a background refresh fails.
    if (failed) return set(prev => ({ ...prev, loading: false, error: errorText(failed, T.load) }));
    set({ loading: false, profile: p.data ?? undefined, latest: sub.data ?? undefined });
  }, []);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      session.current = s;
      setTimeout(refresh, 0); // Supabase calls inside this callback can deadlock
    });
    return () => data.subscription.unsubscribe();
  }, [refresh]);
  return <Auth.Provider value={{ ...state, refresh }}>{children}</Auth.Provider>;
}

export function Retry({ text, onRetry }: { text: string; onRetry: () => void }) {
  return <div className="card" role="alert"><p>{text}</p><button onClick={onRetry}>Retry</button></div>;
}
async function logout() {
  const { error } = await supabase.auth.signOut();
  if (error) alert(errorText(error, T.network));
}

const daysLeft = (p: Profile) => p.pass_expires_at ? Math.ceil((Date.parse(p.pass_expires_at) - Date.now()) / 864e5) : 0;
export function homeFor(p: Profile, latest?: Latest) {
  if (p.is_admin || daysLeft(p) > 0) return '/feed';
  return latest?.status === 'pending' ? '/pending' : '/paywall';
}

export default function ProtectedRoute({ need, children }: { need: 'pass' | 'paywall' | 'pending' | 'admin'; children: ReactNode }) {
  const { loading, profile: p, latest, error, refresh } = useAuth();
  if (loading) return <main className="muted" role="status">{T.loading}</main>;
  if (!p) return error
    ? <main><Retry text={error} onRetry={refresh} /><button className="link" onClick={logout}>Logout</button></main>
    : <Navigate to="/" replace />;
  const home = homeFor(p, latest);
  const ok = need === 'admin' ? p.is_admin : need === 'pass' ? home === '/feed' : home === '/' + need;
  if (!ok) return <Navigate to={home} replace />;
  const days = daysLeft(p);
  return <>
    <header className="site-nav member-nav">
      <a className="wordmark" href="/feed" aria-label="IDEABASE home"><img src="/logo.png" alt="IDEABASE" /></a>
      <nav><a href="/feed">စာဖတ်ရန် / Journal</a></nav>
      <div className="nav-member"><span>{days > 0 ? `${days} ရက် ကျန်` : p.is_admin ? 'ADMIN' : 'MEMBER'}</span><button className="nav-action" onClick={logout}>ထွက်ရန် ↗</button></div>
    </header>
    {children}
  </>;
}
