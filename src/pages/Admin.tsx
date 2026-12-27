import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import IdeaEditor from '../components/IdeaEditor';

type Row = { id: string; status: string; amount: number; environment: string; transaction_ref_id: string | null; created_at: string; profiles: { email: string } | null };
export default function Admin() {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => { supabase.from('orders').select('*, profiles(email)').order('created_at', { ascending: false }).limit(50).then(r => setRows((r.data ?? []) as Row[])); }, []);
  return <main className="admin-shell">
    <header className="admin-intro"><div><span className="wp-eyebrow">IDEABASE / CONTROL ROOM</span><h1>ထုတ်ဝေမှု စီမံခန့်ခွဲရေး</h1></div><Link to="/feed">Journal ကိုကြည့်ရန် ↗</Link></header>
    <section className="admin-payments"><h2>MMQR ငွေပေးချေမှုမှတ်တမ်း</h2>
      {!rows.length && <p className="admin-empty">မှတ်တမ်း မရှိသေးပါ။</p>}
      {rows.map(r => <article className="admin-payment" key={r.id}><div className="admin-payment-info"><strong>{r.profiles?.email}</strong><span>{r.status} · {r.amount.toLocaleString()} MMK · {r.environment}</span><small>{r.id} · {r.transaction_ref_id ?? '-'} · {new Date(r.created_at).toLocaleString()}</small></div></article>)}
    </section>
    <IdeaEditor />
  </main>;
}
