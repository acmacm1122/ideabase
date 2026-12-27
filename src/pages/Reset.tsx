import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { T, errorText } from '../lib/errors';
import { useAuth } from '../components/ProtectedRoute';

export default function Reset() {
  const { loading, profile } = useAuth();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const go = useNavigate();
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get('password'));
    setBusy(true); setMsg('');
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setMsg(errorText(error, T.save));
    else go('/', { replace: true });
  }
  if (loading) return <main className="muted" role="status">{T.loading}</main>;
  return (
    <main className="kb">
      <h1>Set a new password.</h1>
      {profile ? (
        <form onSubmit={save}>
          <label>New password<input name="password" type="password" minLength={6} autoComplete="new-password" required /></label>
          {msg && <p role="alert" className="error">{msg}</p>}
          <button className="solid wide-btn" disabled={busy}>{busy ? T.loading : 'Save password'}</button>
        </form>
      ) : <p className="card">This link is invalid or has expired. <Link to="/">Back to sign in</Link></p>}
    </main>
  );
}
