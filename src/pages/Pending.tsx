import { useState } from 'react';
import { useAuth } from '../components/ProtectedRoute';

export default function Pending() {
  const { refresh, error } = useAuth();
  const [busy, setBusy] = useState(false);
  return (
    <main>
      <h1>ငွေပေးချေမှုကို စစ်ဆေးနေပါသည်။</h1>
      <ol className="track"><li className="done">✓ ငွေလွှဲအထောက်အထား ပို့ပြီး</li><li className="now" aria-current="step">ငွေပေးချေမှု စစ်ဆေးနေသည်</li><li>ဆောင်းပါးများ ဖတ်ရှုနိုင်ပါပြီ</li></ol>
      <p className="muted">အခြေအနေအသစ်ကို ကြည့်ရန် Refresh ကိုနှိပ်ပါ။</p>
      <button className="solid wide-btn" disabled={busy} onClick={async () => { setBusy(true); await refresh(); setBusy(false); }}>
        {busy ? 'စစ်ဆေးနေသည်…' : 'အခြေအနေ ပြန်စစ်ရန်'}
      </button>
      {error && <p role="alert" className="error">{error}</p>}
    </main>
  );
}
