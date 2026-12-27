import { MMPaySDK } from '@mmpay/sdk';
import { createClient } from '@supabase/supabase-js';

export interface Env {
  ASSETS: { fetch(r: Request): Promise<Response> };
  MMPAY_APP_ID: string; MMPAY_PUBLISHABLE_KEY: string; MMPAY_SECRET_KEY: string; MMPAY_API_BASE_URL: string; MMPAY_VERIFY_TOKEN: string;
  MMPAY_MODE: string; PUBLIC_URL: string; SANDBOX_TEST_EMAILS?: string; SUPABASE_URL: string; SUPABASE_SERVICE_ROLE_KEY: string;
}
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (error: string, status: number) => json({ error }, status);
const COLS = 'id,status,amount,qr,expires_at,environment';

export async function handle(req: Request, env: Env, db: any): Promise<Response> {
  const url = new URL(req.url);
  const sandbox = env.MMPAY_MODE !== 'production';
  // Keys must match the mode, so a live key can never be used while testing (or the reverse).
  if ([env.MMPAY_PUBLISHABLE_KEY, env.MMPAY_SECRET_KEY].some(k => !k || k.includes('_test_') !== sandbox) || !env.MMPAY_APP_ID) return fail('Payments are not configured.', 503);
  const sdk = MMPaySDK({ appId: env.MMPAY_APP_ID, publishableKey: env.MMPAY_PUBLISHABLE_KEY, secretKey: env.MMPAY_SECRET_KEY, apiBaseUrl: env.MMPAY_API_BASE_URL });

  if (url.pathname === '/webhooks/mmpay') {
    if (req.method === 'GET') {
      if (!env.MMPAY_VERIFY_TOKEN) return fail('Payments are not configured.', 503);
      const challenge = sdk.verifyWebhook(Object.fromEntries(url.searchParams), env.MMPAY_VERIFY_TOKEN);
      return challenge === null ? new Response('Forbidden', { status: 403 }) : new Response(challenge, { headers: { 'Content-Type': 'text/plain' } });
    }
    if (req.method !== 'POST') return fail('Method not allowed.', 405);
    const raw = await req.text();
    const nonce = req.headers.get('x-mmpay-nonce'), signature = req.headers.get('x-mmpay-signature');
    if (!raw || !nonce || !signature || !(await sdk.verifyCb(raw, nonce, signature))) return fail('Invalid signature.', 401);
    let tx: any;
    try { tx = JSON.parse(raw); } catch { return fail('Invalid body.', 400); }
    const { data, error } = await db.rpc('apply_payment_event', {
      p_order: String(tx.orderId), p_status: String(tx.status), p_amount: Number(tx.amount), p_currency: String(tx.currency),
      p_txn: tx.transactionRefId ?? null, p_qr_ref: tx.vendorQrRefId ?? null, p_vendor: tx.vendor ?? null, p_payload: tx,
    });
    if (error) return fail('Temporary error.', 500); // a non-2xx lets the provider retry
    if (data === 'unknown_order') return fail('Unknown order.', 404);
    if (data === 'mismatch') return fail('Amount or currency mismatch.', 422);
    return json({ received: true });
  }

  const match = url.pathname.match(/^\/api\/payments(?:\/(IB-[\w-]+)(\/cancel)?)?$/);
  if (!match) return fail('Not found.', 404);
  const token = req.headers.get('authorization')?.replace(/^Bearer /, '');
  const user = token ? (await db.auth.getUser(token)).data.user : null;
  if (!user) return fail('Please sign in again.', 401);
  const [, id, cancel] = match;
  const mine = () => db.from('orders').select(COLS).eq('user_id', user.id);
  // Close a pending order here and at the provider. A later verified SUCCESS still activates it.
  const close = async (orderId: string, status: 'CANCELLED' | 'EXPIRED') => {
    await sdk.cancel({ orderId, nonce: '' });
    await db.from('orders').update({ status }).eq('id', orderId).eq('status', 'PENDING');
  };

  if (id) {
    let { data: order } = await mine().eq('id', id).maybeSingle();
    if (!order) return fail('Order not found.', 404);
    const expired = Date.parse(order.expires_at) < Date.now();
    if (order.status === 'PENDING' && (expired || (cancel && req.method === 'POST'))) {
      await close(id, expired ? 'EXPIRED' : 'CANCELLED');
      order = (await mine().eq('id', id).single()).data;
    }
    return json(order);
  }

  if (req.method !== 'POST') return fail('Method not allowed.', 405);
  if (sandbox && !(env.SANDBOX_TEST_EMAILS ?? '').toLowerCase().split(',').map(e => e.trim()).includes(String(user.email).toLowerCase()))
    return fail('Payments are not open yet.', 403);
  const { data: open } = await mine().eq('status', 'PENDING').maybeSingle();
  if (open && Date.parse(open.expires_at) > Date.now() && open.qr) return json(open);
  if (open) await close(open.id, 'EXPIRED');
  const { data: plan } = await db.from('plans').select('amount,days').eq('id', 'pass30').single();
  if (!plan) return fail('Payments are not configured.', 503);
  const orderId = `IB-${crypto.randomUUID()}`;
  const { error } = await db.from('orders').insert({ id: orderId, user_id: user.id, amount: plan.amount, days: plan.days,
    environment: sandbox ? 'sandbox' : 'production', expires_at: new Date(Date.now() + 15 * 60_000).toISOString() });
  if (error) return fail('A payment is already being created. Try again.', 409);
  // The SDK returns errors instead of throwing, so check the shape.
  const res: any = await sdk.pay({ orderId, amount: plan.amount, currency: 'MMK', callbackUrl: `${env.PUBLIC_URL}/webhooks/mmpay`,
    items: [{ name: 'IDEABASE 30-day pass', amount: plan.amount, quantity: 1 }] });
  if (!res?.qr || res.orderId !== orderId || Number(res.amount) !== plan.amount) {
    await db.from('orders').update({ status: 'FAILED' }).eq('id', orderId);
    console.error('MMPay create failed', orderId, res?.code ?? res?.message ?? 'unexpected response');
    return fail('Could not create the QR. Try again.', 502);
  }
  await db.from('orders').update({ qr: res.qr, vendor_qr_ref_id: res.vendorQrRefId ?? null }).eq('id', orderId);
  return json((await mine().eq('id', orderId).single()).data, 201);
}

export default {
  fetch(req: Request, env: Env) {
    const { pathname } = new URL(req.url);
    if (!pathname.startsWith('/api/') && !pathname.startsWith('/webhooks/')) return env.ASSETS.fetch(req);
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return fail('Payments are not configured.', 503);
    return handle(req, env, createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }));
  },
};
