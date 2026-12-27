// Sandbox only. Usage: MMPAY_SECRET_KEY=... node scripts/send-test-webhook.mjs <orderId> <SUCCESS|FAILED|EXPIRED|CANCELLED|REFUNDED> [amount]
import { createHmac } from 'node:crypto';
const [orderId, status, amount = 4500] = process.argv.slice(2), key = process.env.MMPAY_SECRET_KEY ?? '';
if (!key.includes('_test_') || !orderId || !status) throw new Error('Needs a sandbox (_test_) secret key, an order ID and a status.');
const body = JSON.stringify({ orderId, status, amount: Number(amount), currency: 'MMK', transactionRefId: 'TEST-' + Date.now() });
const nonce = String(Date.now());
const res = await fetch('https://ideabase.acm-mm2010.workers.dev/webhooks/mmpay', { method: 'POST', body,
  headers: { 'Content-Type': 'application/json', 'X-Mmpay-Nonce': nonce, 'X-Mmpay-Signature': createHmac('sha256', key).update(`${nonce}.${body}`).digest('hex') } });
console.log(res.status, await res.text());
