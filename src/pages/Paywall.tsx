import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { supabase } from '../lib/supabase';
import { useAuth } from '../components/ProtectedRoute';

type Order = { id: string; status: string; qr: string | null; expires_at: string; environment: string };
async function api(path = '', method = 'GET'): Promise<Order> {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  const res = await fetch('/api/payments' + path, { method, headers: { Authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(body?.error ?? 'Payment service is unavailable. Try again.');
  return body;
}

export default function Paywall() {
  const { refresh } = useAuth();
  const [order, setOrder] = useState<Order>();
  const [img, setImg] = useState('');
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const open = order?.status === 'PENDING';
  const run = async (fn: () => Promise<Order>) => {
    setBusy(true); setMsg('');
    try { setOrder(await fn()); } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  };
  useEffect(() => { setImg(''); if (order?.qr) QRCode.toDataURL(order.qr, { width: 560, margin: 2 }).then(setImg); }, [order?.qr]);
  useEffect(() => {
    if (!order || !open) return;
    const tick = () => setLeft(Math.max(0, Math.round((Date.parse(order.expires_at) - Date.now()) / 1000)));
    // The server decides the status. The browser only reads it.
    const check = () => api('/' + order.id).then(o => { setOrder(o); if (o.status === 'PAID') refresh(); }).catch(() => {});
    tick();
    const timers = [setInterval(tick, 1000), setInterval(check, 4000)];
    return () => timers.forEach(clearInterval);
  }, [order?.id, open]);

  return (
    <main className="checkout">
      <div className="offer"><p className="kicker">IDEABASE membership</p><h1>ဆောင်းပါးအားလုံး ဖတ်ရှုခွင့်ရယူပါ</h1><p>ထုတ်ဝေထားသော လုပ်ငန်းသုတေသနအားလုံးကို ရက် ၃၀ ဖတ်ရှုနိုင်ပါသည်။</p></div>
      <section className="step"><h2><b>1</b>သင်၏ Membership</h2><div className="tile on"><strong>ရက် ၃၀ ဖတ်ရှုခွင့်</strong><span>4,500 MMK</span><small>တစ်ကြိမ်ပေးချေမှုသာ။ အလိုအလျောက် သက်တမ်းတိုးမည်မဟုတ်ပါ။</small></div></section>
      <section className="step" aria-live="polite"><h2><b>2</b>MMQR ဖြင့် ပေးချေရန်</h2>
        {order?.environment === 'sandbox' && <p className="kicker">Sandbox test · no real money</p>}
        {open && img ? <div className="mmqr">
          <img src={img} alt="MMQR payment code for 4,500 MMK" />
          <strong>4,500 MMK</strong>
          <p>သင်၏ Banking သို့မဟုတ် Wallet app ဖြင့် Scan ဖတ်ပါ။</p>
          <p className="muted">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} · ငွေပေးချေမှုကို စောင့်နေသည်…</p>
          <small>{order.id}</small>
          <button className="wide-btn" disabled={busy} onClick={() => run(() => api(`/${order.id}/cancel`, 'POST'))}>ပယ်ဖျက်ရန်</button>
        </div> : <>
          {order && !open && order.status !== 'PAID' && <p className="error">{order.status === 'EXPIRED' ? 'QR သက်တမ်းကုန်သွားပါပြီ။' : order.status === 'CANCELLED' ? 'ငွေပေးချေမှုကို ပယ်ဖျက်ပြီးပါပြီ။' : 'ငွေပေးချေမှု မအောင်မြင်ပါ။'}</p>}
          {order?.status === 'PAID' && <p role="status">ငွေပေးချေမှု အောင်မြင်ပါသည်။</p>}
          <button className="solid wide-btn" disabled={busy} onClick={() => run(() => api('', 'POST'))}>{busy ? 'ခဏစောင့်ပါ…' : 'MMQR ထုတ်ရန်'}</button>
        </>}
        {msg && <p role="alert" className="error">{msg}</p>}
      </section>
    </main>
  );
}
