// Runs the real Worker code and real SQL on an in-memory Postgres. MyanMyanPay is simulated.
import { PGlite } from '@electric-sql/pglite';
import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { handle } from './.worker.mjs';
const pg = new PGlite();
await pg.exec(`create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
create function storage.foldername(n text) returns text[] language sql as $$ select string_to_array(n,'/') $$;
create function storage.extension(n text) returns text language sql as $$ select reverse(split_part(reverse(n),'.',1)) $$;`);
for (let i = 0; i < 2; i++) for (const f of ['schema', 'mmpay']) await pg.exec(readFileSync(`supabase/${f}.sql`, 'utf8'));
const U = randomUUID(), EMAIL = 'tester@example.com';
await pg.query('insert into auth.users values ($1,$2)', [U, EMAIL]);
function from(table) {
  const s = { op: 'select', where: [], cols: '*' };
  const run = async () => {
    const vals = [], p = v => (vals.push(v), `$${vals.length}`);
    let sql;
    if (s.op === 'insert') { const k = Object.keys(s.row); sql = `insert into ${table} (${k}) values (${k.map(x => p(s.row[x]))})`; }
    else {
      sql = s.op === 'update' ? `update ${table} set ${Object.entries(s.row).map(([k, v]) => `${k}=${p(v)}`)}` : `select ${s.cols} from ${table}`;
      if (s.where.length) sql += ' where ' + s.where.map(([k, v]) => `${k}=${p(v)}`).join(' and ');
    }
    try {
      const rows = (await pg.query(sql, vals)).rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v])));
      return { data: s.one ? rows[0] ?? null : rows, error: null };
    } catch (error) { return { data: null, error }; }
  };
  const q = { select: c => (s.cols = c, q), insert: r => (s.op = 'insert', s.row = r, q), update: r => (s.op = 'update', s.row = r, q), eq: (k, v) => (s.where.push([k, v]), q),
    single: () => (s.one = true, q), maybeSingle: () => (s.one = true, q), then: (a, b) => run().then(a, b) };
  return q;
}
const db = { from, auth: { getUser: async t => ({ data: { user: t === 'good' ? { id: U, email: EMAIL } : null } }) },
  rpc: async (fn, a) => ({ data: (await pg.query(`select ${fn}($1,$2,$3,$4,$5,$6,$7,$8) r`, Object.values(a))).rows[0].r }) };
const env = { MMPAY_APP_ID: 'app', MMPAY_PUBLISHABLE_KEY: 'pk_test_x', MMPAY_SECRET_KEY: 'sk_test_x', MMPAY_API_BASE_URL: 'https://mmpay.invalid',
  MMPAY_VERIFY_TOKEN: 'verify-token-123', MMPAY_MODE: 'sandbox', PUBLIC_URL: 'https://site.invalid', SANDBOX_TEST_EMAILS: EMAIL };
const sign = (body, nonce) => createHmac('sha256', env.MMPAY_SECRET_KEY).update(`${nonce}.${body}`).digest('hex');
globalThis.fetch = async (url, o) => {
  const path = String(url).split('/payments/')[1], b = JSON.parse(o.body);
  if (o.headers['X-Mmpay-Signature'] !== sign(o.body, o.headers['X-Mmpay-Nonce'])) throw new Error('bad request signature');
  return Response.json(path === 'sandbox-handshake' ? { token: 't' } : path === 'sandbox-create' ? { orderId: b.orderId, amount: b.amount, qr: '000201-TEST', vendorQrRefId: 'V1' } : { status: 'CANCELLED' });
};
let failed = 0;
const check = (name, ok) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', name); };
const call = (path, method = 'GET', { token = 'good', body, headers = {}, e = env } = {}) => handle(new Request('https://site.invalid' + path, { method, body, headers: { authorization: `Bearer ${token}`, ...headers } }), e, db);
const hook = (tx, sig) => { const body = JSON.stringify({ amount: 4500, currency: 'MMK', transactionRefId: 'T1', ...tx }); return call('/webhooks/mmpay', 'POST', { body, headers: { 'x-mmpay-nonce': '1', 'x-mmpay-signature': sig ?? sign(body, '1') } }); };
const days = async () => +(await pg.query('select coalesce(round(extract(epoch from pass_expires_at-now())/86400),0) d from profiles where id=$1', [U])).rows[0].d;
const status = async id => (await pg.query('select status from orders where id=$1', [id])).rows[0].status;
const create = async () => (await (await call('/api/payments', 'POST')).json());

check('signed-out user cannot create', (await call('/api/payments', 'POST', { token: 'bad' })).status === 401);
check('sandbox blocks non-testers', (await call('/api/payments', 'POST', { e: { ...env, SANDBOX_TEST_EMAILS: '' } })).status === 403);
check('live key rejected in sandbox', (await call('/api/payments', 'POST', { e: { ...env, MMPAY_SECRET_KEY: 'sk_live_x' } })).status === 503);
const a = await create();
check('sandbox order returns QR', a.qr === '000201-TEST' && a.status === 'PENDING');
check('second click reuses the order', (await create()).id === a.id);
const res = await call('/webhooks/mmpay?mmpay_mode=subscribe&mmpay_verify_token=verify-token-123&mmpay_challenge=abc');
check('webhook challenge', res.status === 200 && (await res.text()) === 'abc');
check('wrong verify token', (await call('/webhooks/mmpay?mmpay_mode=subscribe&mmpay_verify_token=no&mmpay_challenge=abc')).status === 403);
check('invalid signature', (await hook({ orderId: a.id, status: 'SUCCESS' }, 'bad')).status === 401 && (await days()) === 0);
check('wrong amount', (await hook({ orderId: a.id, status: 'SUCCESS', amount: 1 })).status === 422 && (await days()) === 0);
check('wrong currency', (await hook({ orderId: a.id, status: 'SUCCESS', currency: 'USD' })).status === 422);
check('unknown order', (await hook({ orderId: 'IB-none', status: 'SUCCESS' })).status === 404);
await hook({ orderId: a.id, status: 'SUCCESS' });
check('success activates 30 days', (await status(a.id)) === 'PAID' && (await days()) === 30);
await Promise.all([hook({ orderId: a.id, status: 'SUCCESS' }), hook({ orderId: a.id, status: 'SUCCESS' })]);
check('duplicate delivery adds nothing', (await days()) === 30);
await hook({ orderId: a.id, status: 'REFUNDED' });
check('refund removes the days, keeps the order', (await status(a.id)) === 'REFUNDED' && (await days()) === 0);
await hook({ orderId: a.id, status: 'SUCCESS' });
check('late success after refund ignored', (await days()) === 0);
const b = await create(); await hook({ orderId: b.id, status: 'FAILED' });
check('failed payment', (await status(b.id)) === 'FAILED' && (await days()) === 0);
const c = await create(); await pg.query("update orders set expires_at=now()-interval '1 minute' where id=$1", [c.id]);
check('expired order', (await (await call('/api/payments/' + c.id)).json()).status === 'EXPIRED');
const d = await create();
check('cancel', (await (await call(`/api/payments/${d.id}/cancel`, 'POST')).json()).status === 'CANCELLED');
await pg.exec(`set role authenticated; select set_config('test.uid','${U}',false)`);
const denied = q => pg.query(q).then(() => false, () => true);
check('browser role cannot mark paid', await denied("update orders set status='PAID'"));
check('browser role cannot call fulfilment', await denied("select apply_payment_event('x','SUCCESS',1,'MMK',null,null,null,'{}')"));
check('old manual submission closed', await denied(`insert into payment_submissions(user_id,method,txn_ref,screenshot_path) values ('${U}','kbzpay','1','x')`));
process.exit(failed ? 1 : 0);
