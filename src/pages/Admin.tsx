import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { T, errorText } from '../lib/errors';
import IdeaEditor from '../components/IdeaEditor';
import type { PaymentSubmission } from '../types/database';

type Row = PaymentSubmission & { profiles: { email: string }; url?: string };
export default function Admin() {
  const [rows, setRows] = useState<Row[]>(); const [busy, setBusy] = useState('');
  const [reason, setReason] = useState<Record<string, string>>({}); const [msg, setMsg] = useState('');
  async function load() {
    const { data, error } = await supabase.from('payment_submissions').select('*, profiles(email)').eq('status', 'pending').order('created_at');
    if (error) return setMsg(errorText(error, T.load));
    setRows(await Promise.all((data as Row[]).map(async r => ({ ...r, url: (await supabase.storage.from('payment-screenshots').createSignedUrl(r.screenshot_path, 60)).data?.signedUrl }))));
  }
  useEffect(() => { void load(); }, []);
  async function review(id: string, approve: boolean) {
    const note = reason[id]?.trim(); if (!approve && !note) return setMsg('ပယ်ချရသည့် အကြောင်းပြချက် ဖြည့်ပါ။');
    setBusy(id); const { error } = approve ? await supabase.rpc('approve_payment_submission', { sub_id: id }) : await supabase.rpc('reject_payment_submission', { sub_id: id, note });
    setMsg(error ? errorText(error, T.save) : approve ? 'ငွေပေးချေမှု အတည်ပြုပြီးပါပြီ။ Member access 30 ရက်ဖွင့်ပေးပြီးပါပြီ။' : 'ငွေပေးချေမှုကို ပယ်ချပြီးပါပြီ။');
    await load(); setBusy('');
  }
  return <main className="admin-shell">
    <header className="admin-intro"><div><span className="wp-eyebrow">IDEABASE / CONTROL ROOM</span><h1>ထုတ်ဝေမှု စီမံခန့်ခွဲရေး</h1><p>ဆောင်းပါးရေးသားခြင်းနှင့် Member ငွေပေးချေမှုများကို တစ်နေရာတည်းတွင် စီမံပါ။</p></div><Link to="/feed">Journal ကိုကြည့်ရန် ↗</Link></header>
    <section className="admin-payments"><div className="admin-section-title"><div><span className="wp-eyebrow">MEMBERSHIP OPERATIONS</span><h2>စောင့်ဆိုင်းနေသော ငွေပေးချေမှုများ</h2></div><span className="admin-count">{rows?.length ?? '…'} PENDING</span></div>
      {!rows && <button className="link" onClick={() => void load()}>{msg ? 'ပြန်စမ်းရန်' : T.loading}</button>}
      {rows?.length === 0 && <p className="admin-empty">စစ်ဆေးရန် ငွေပေးချေမှု မရှိသေးပါ။</p>}
      {rows?.map(r => <article className="admin-payment" key={r.id}><div className="admin-payment-info"><strong>{r.profiles?.email}</strong><span>{r.method.toUpperCase()} · {r.txn_ref}</span><small>{new Date(r.created_at).toLocaleString()}</small>{r.url && <a href={r.url} target="_blank" rel="noreferrer">ငွေလွှဲ Screenshot ကြည့်ရန် ↗</a>}</div><div className="admin-payment-actions"><button className="admin-approve" disabled={!!busy} onClick={() => void review(r.id, true)}>{busy === r.id ? 'လုပ်ဆောင်နေသည်…' : 'အတည်ပြု (+30 ရက်)'}</button><input aria-label="Rejection reason" placeholder="ပယ်ချရသည့် အကြောင်းပြချက်" maxLength={200} value={reason[r.id] ?? ''} onChange={e => setReason(old => ({ ...old, [r.id]: e.target.value }))}/><button className="admin-reject" disabled={!!busy} onClick={() => void review(r.id, false)}>ပယ်ချရန်</button></div></article>)}
      {msg && <p role="status" className="toast">{msg}</p>}
    </section>
    <IdeaEditor />
  </main>;
}
