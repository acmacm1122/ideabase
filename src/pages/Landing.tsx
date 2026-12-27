import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { T, errorText } from '../lib/errors';
import { useAuth, homeFor, Retry } from '../components/ProtectedRoute';

export default function Landing() {
  const [showPw, setShowPw] = useState(false);
  const { loading, profile, latest, error: authError, refresh } = useAuth();
  const [up, setUp] = useState(false);
  const [msg, setMsg] = useState(() => /[?&#]error=/.test(location.search + location.hash) ? T.auth : '');
  const [busy, setBusy] = useState(false);
  const email = useRef<HTMLInputElement>(null);
  useEffect(() => { const reset = () => setBusy(false); addEventListener('pageshow', reset); return () => removeEventListener('pageshow', reset); }, []);
  if (loading) return <main className="muted" role="status">{T.loading}</main>;
  if (profile) return <Navigate to={homeFor(profile, latest)} replace />;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const cred = { email: String(f.get('email')), password: String(f.get('password')) };
    setBusy(true); setMsg('');
    const { data, error } = up ? await supabase.auth.signUp({ ...cred, options: { emailRedirectTo: location.origin } }) : await supabase.auth.signInWithPassword(cred);
    setBusy(false); if (error) setMsg(errorText(error, T.auth)); else if (!data.session) setMsg('Check your email to confirm.');
  }
  async function forgot() { const el = email.current!; if (!el.value || !el.checkValidity()) return setMsg('Enter your email first, then tap “Forgot password?”'); setBusy(true); setMsg(''); const { error } = await supabase.auth.resetPasswordForEmail(el.value, { redirectTo: location.origin + '/reset' }); setBusy(false); setMsg(error ? errorText(error, T.auth) : 'Check your email for the reset link.'); }
  async function google() { if (!navigator.onLine) return setMsg(T.network); setBusy(true); setMsg(''); const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } }); if (error) { setBusy(false); setMsg(errorText(error, T.auth)); } }
  return <div className="public-home">
    <div className="public-topline"><span>INDEPENDENT BUSINESS JOURNAL</span><span>EST. 2026 · MEMBER EDITION</span></div>
    <header className="public-header"><a href="/" className="public-wordmark" aria-label="IDEABASE"><img src="/logo.png" alt="IDEABASE" /></a><nav><a href="#about">Our approach</a><a href="#membership">Membership</a></nav><a className="public-nav-link" href="#account">Member sign in ↗</a></header>
    <main>
      <section className="public-hero"><p className="public-kicker">BUSINESS IDEAS / MARKET INTELLIGENCE / EXECUTION</p><h1>Ideas are easy.<br/><em>Understanding takes work.</em></h1><p className="public-deck">IDEABASE is an independent business journal for people who want to build with better information. Explore opportunities through customer insight, market context, operating models and the numbers behind the idea.</p><div className="public-hero-actions"><a href="#membership">Explore membership ↗</a><span>FOUNDED BY AMEMEHTUN</span></div><div className="public-hero-rule"><span>RESEARCH OVER HYPE</span><span>CLARITY OVER NOISE</span><span>EXECUTION OVER PROMISES</span></div></section>
      <section className="public-about" id="about"><div><p className="public-kicker">THE EDITORIAL STANDARD</p><h2>Not a list of ideas.<br/><em>A closer look at what makes them work.</em></h2></div><div><p>Every useful business report should answer practical questions: Who has the problem? How large or urgent is it? What alternatives already exist? How does the business earn? What does it cost to operate—and what assumptions still need proof?</p><p>We turn business concepts into structured research so readers can evaluate an opportunity before investing their time or money.</p></div></section>
      <section className="public-membership" id="membership"><div><p className="public-kicker">THE IDEABASE JOURNAL / MEMBER ACCESS</p><h2>Read beyond<br/><em>the headline.</em></h2><p>One membership opens the complete library of published business ideas and detailed founder research.</p><ul><li>In-depth business opportunity reports</li><li>Customer, market and competitor analysis</li><li>Startup costs, pricing and revenue logic</li><li>Launch plans, validation steps and risk analysis</li><li>New reports added to the journal</li></ul><div className="public-price"><strong>4,500 MMK</strong><span>30-day access · One-time payment · Manual review</span></div><a className="public-cta" href="#account">Become a member ↗</a></div><div className="public-membership-mark"><span>IB.</span><small>INDEPENDENT BUSINESS JOURNAL</small><strong>Better questions.<br/>Better decisions.</strong></div></section>
      <section className="public-founder"><span>ABOUT THE FOUNDER</span><div><h2>AMEMEHTUN</h2><p>Founder & Editor, IDEABASE. Building an independent publication focused on practical business thinking, structured research and informed entrepreneurship.</p></div></section>
      <section className="public-account" id="account"><div className="public-account-copy"><p className="public-kicker">READER ACCOUNT</p><h2>{up ? 'Create your account.' : 'Continue with clarity.'}</h2><p>Sign in to access your membership, or create an account before submitting a membership payment.</p><small>Private account · Secure authentication · No automatic renewal</small></div><div className="public-auth-card"><div className="public-auth-top"><strong>IDEABASE<span>.</span></strong><span>READER ACCESS</span></div><h3>{up ? 'Create an account' : 'Welcome back'}</h3>{authError && <Retry text={authError} onRetry={refresh}/>}<div className="public-auth-tabs"><button type="button" aria-pressed={!up} onClick={()=>setUp(false)}>Sign in</button><button type="button" aria-pressed={up} onClick={()=>setUp(true)}>Create account</button></div><button className="public-google" disabled={busy} onClick={google}><img src="/google.png" alt="" width="18" height="18"/>Continue with Google</button><div className="public-or"><span>OR WITH EMAIL</span></div><form onSubmit={submit}><label>Email address<input ref={email} name="email" type="email" autoComplete="email" placeholder="you@example.com" required/></label><label>Password</label><div className="public-password"><input name="password" type={showPw?'text':'password'} minLength={6} autoComplete={up?'new-password':'current-password'} placeholder="At least 6 characters" required/><button type="button" onClick={()=>setShowPw(!showPw)}>{showPw?'Hide':'Show'}</button></div>{msg && <p role="alert" className="error">{msg}</p>}<button className="public-submit" disabled={busy}>{busy?T.loading:up?'Create account':'Sign in'} <span>↗</span></button></form>{!up && <button type="button" className="public-forgot" disabled={busy} onClick={forgot}>Forgot password?</button>}<p className="public-terms">Membership access is activated after payment review.</p></div></section>
    </main>
    <footer className="public-footer"><a href="/" className="public-wordmark" aria-label="IDEABASE"><img src="/logo.png" alt="IDEABASE" /></a><p>Independent business thinking for people building what comes next.</p><span>© {new Date().getFullYear()} IDEABASE · FOUNDED BY AMEMEHTUN</span></footer>
  </div>;
}
