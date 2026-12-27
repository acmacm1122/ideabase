import { useState, type FormEvent, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { wallets } from '../components/PaymentLogos';
import { T, errorText } from '../lib/errors';
import { useAuth } from '../components/ProtectedRoute';

const Step = ({ n, title, children }: { n: number; title: string; children: ReactNode }) => <section className="step"><h2><b>{n}</b>{title}</h2>{children}</section>;

export default function Paywall() {
  const { profile, latest, refresh, error: authError } = useAuth();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState('');
  const [txn, setTxn] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [copied, setCopied] = useState('');
  const w = wallets.find(x => x.file === method);
  const copy = (v: string) => navigator.clipboard.writeText(v).then(() => setCopied(v)).catch(() => setMsg('Could not copy. Press and hold the number instead.'));
  const pick = (f?: File) => {
    URL.revokeObjectURL(preview);
    setFile(f ?? null); setPreview(f ? URL.createObjectURL(f) : ''); setMsg('');
  };
  function review(e: FormEvent) {
    e.preventDefault();
    if (!w) return setMsg('Step 2: choose KBZPay or WavePay.');
    if (!txn.trim()) return setMsg('Step 4: enter the transaction reference.');
    if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) return setMsg('Step 4: choose a JPG, PNG or WEBP screenshot of 5MB or less.');
    setMsg(''); setConfirm(true);
  }
  async function send() {
    if (!profile || !file || !w) return;
    setBusy(true);
    const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const)[file.type as 'image/jpeg' | 'image/png' | 'image/webp'];
    if (!ext) { setMsg('Unsupported image format. Please use JPG, PNG or WEBP.'); setBusy(false); return; }
    const path = `${profile.id}/${crypto.randomUUID()}.${ext}`;
    const up = await supabase.storage.from('payment-screenshots').upload(path, file);
    let problem = up.error ? errorText(up.error, T.upload) : '';
    if (!problem) {
      const { error } = await supabase.from('payment_submissions').insert({ user_id: profile.id, method: w.file, txn_ref: txn.trim(), screenshot_path: path });
      if (error) problem = errorText(error, T.save);
      else await refresh();
    }
    setMsg(problem); setBusy(false); setConfirm(false);
  }

  return (
    <main className="checkout">
      <div className="offer"><p className="kicker">IDEABASE membership</p><h1>ဆောင်းပါးအားလုံး ဖတ်ရှုခွင့်ရယူပါ</h1><p>ထုတ်ဝေထားသော လုပ်ငန်းသုတေသနအားလုံးကို ရက် ၃၀ ဖတ်ရှုနိုင်ပါသည်။</p></div>
      {latest?.status === 'rejected' && <div className="error" role="alert"><strong>Your last payment was rejected.</strong><br />{latest.admin_note || 'No reason given.'}<br />You can submit again below.</div>}
      <form onSubmit={review} noValidate>
        <Step n={1} title="သင်၏ Membership"><div className="tile on"><strong>ရက် ၃၀ ဖတ်ရှုခွင့်</strong><span>4,500 MMK ($1)</span><small>တစ်ကြိမ်ပေးချေမှုသာ။ အလိုအလျောက် သက်တမ်းတိုးမည်မဟုတ်ပါ။</small></div></Step>
        <Step n={2} title="ငွေပေးချေမည့် နည်းလမ်း">
          <div className="tiles" role="radiogroup" aria-label="Wallet">{wallets.map(x => (
            <label key={x.file} className={method === x.file ? 'tile on' : 'tile'}>
              <input type="radio" name="method" value={x.file} checked={method === x.file} onChange={() => { setMethod(x.file); setMsg(''); }} />
              <img src={`/payments/${x.file}.png`} alt="" /><strong>{x.name}</strong><span>4,500 MMK</span>
            </label>))}</div>
        </Step>
        <Step n={3} title="ငွေလွှဲရန်">
          {!w ? <p className="muted">အောက်ပါ KBZPay၊ WavePay သို့မဟုတ် AYA Pay ကို ရွေးချယ်ပါ။</p> : <>
            <dl className="account">
              <div><dt>{w.name} number</dt><dd>{w.account}</dd><button type="button" onClick={() => copy(w.account)}>{copied === w.account ? 'Copied' : 'Copy'}</button></div>
              <div><dt>Account name</dt><dd>{w.holder}</dd></div>
              <div><dt>Amount (MMK)</dt><dd>4,500</dd><button type="button" onClick={() => copy('4500')}>{copied === '4500' ? 'Copied' : 'Copy'}</button></div>
            </dl>
            <ol><li>Open {w.name} and choose to send money.</li><li>Enter the number and check the name is {w.holder}.</li><li>Send 4,500 MMK.</li><li>Save a screenshot of the receipt.</li></ol>
          </>}
        </Step>
        <Step n={4} title="ငွေလွှဲပြေစာ တင်ရန်">
          <label>Transaction reference<input name="txn_ref" value={txn} onChange={e => setTxn(e.target.value)} maxLength={64} autoComplete="off" /></label>
          <div className={file ? 'drop has' : 'drop'}>
            {preview && <img src={preview} alt="Your screenshot" />}
            <strong>{file ? file.name : 'ငွေလွှဲပြေစာ Screenshot တင်ရန် နှိပ်ပါ'}</strong><br /><small>JPG, PNG or WEBP · max 5MB</small>
            <input id="shot" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Payment screenshot" onChange={e => pick(e.target.files?.[0])} />
          </div>
        </Step>
        {(msg || authError) && <p role="alert" className="error">{authError || msg}</p>}
        <div className="paybar"><div><small>Total{w && ` · ${w.name}`}</small><strong>4,500 MMK</strong></div><button className="solid">ငွေပေးချေမှု တင်သွင်းရန်</button></div>
      </form>
      <p className="muted">ငွေပေးချေမှုတိုင်းကို လူကိုယ်တိုင် စစ်ဆေးအတည်ပြုပါသည်။ Admin အတည်ပြုပြီးပါက ရက် ၃၀ ဖတ်ရှုခွင့် ရရှိပါမည်။ သင်၏ Screenshot ကို လုံခြုံစွာ သိမ်းဆည်းထားပါသည်။</p>
      {confirm && w && (
        <dialog ref={d => { if (d && !d.open) d.showModal(); }} onCancel={e => { e.preventDefault(); if (!busy) setConfirm(false); }} aria-label="Confirm payment">
          <h2>ငွေပေးချေမှု အချက်အလက် အတည်ပြုရန်</h2>
          <dl className="account">{[['Wallet', w.name], ['Paid to', w.holder], ['Amount', '4,500 MMK'], ['Reference', txn.trim()]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <button className="solid wide-btn" disabled={busy} onClick={send}>{busy ? 'ပို့နေသည်…' : 'အတည်ပြုရန်'}</button>
          <button className="wide-btn" disabled={busy} onClick={() => setConfirm(false)}>ပြန်သွားရန်</button>
        </dialog>
      )}
    </main>
  );
}
