# MyanMyanPay MMQR (sandbox)

Webhook URL: `https://ideabase.acm-mm2010.workers.dev/webhooks/mmpay`

## Database
1. First approve or reject any manual payments still waiting: `select * from payment_submissions where status='pending';` (after step 2 they can't be approved in the app).
2. Run `supabase/schema.sql`, then `supabase/mmpay.sql`. If you re-run schema.sql later, run mmpay.sql again.
New: `plans`, `orders`, `payment_events`, function `apply_payment_event`. Old payment rows are kept.

## Cloudflare (Worker `ideabase`, connected to GitHub)
- Build command `npm run build`, deploy command `npx wrangler deploy`.
- Build variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- Runtime secrets (Settings → Variables and Secrets, type Secret): `MMPAY_APP_ID`, `MMPAY_PUBLISHABLE_KEY`, `MMPAY_SECRET_KEY`, `MMPAY_VERIFY_TOKEN` (8–128 characters you choose), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SANDBOX_TEST_EMAILS` (comma separated).
- `MMPAY_MODE`, `MMPAY_API_BASE_URL`, `PUBLIC_URL` are in `wrangler.jsonc`.
- Never put the service role or MMPay keys in `VITE_` variables or GitHub.
- Leave MyanMyanPay IP whitelisting off: Workers have no fixed IP (error KA0005).

## Sandbox test
Use a test account (not admin) listed in `SANDBOX_TEST_EMAILS`, with `_test_` keys. A sandbox success gives real access in your database.
1. Open the paywall and create an MMQR.
2. Simulate results from your MyanMyanPay console if it offers that, or send a signed test webhook:
   `MMPAY_SECRET_KEY=sk_test_... node scripts/send-test-webhook.mjs IB-... SUCCESS`
3. Also try FAILED, EXPIRED, REFUNDED, SUCCESS twice, and a wrong amount (add `1`; expect 422).
Local tests: `npm run test:payments`.

## Behaviour
- The server sets the price (`plans` table). Only a signed webhook grants access.
- A QR screen expires after 15 minutes. A verified payment that arrives later still activates.
- A refund removes that order's 30 days and keeps the history.
- Not built: polling MyanMyanPay if a webhook never arrives. Check the console and `orders` for stuck payments.
- SDK `@mmpay/sdk` 1.1.7 is pinned. It was first published in December 2026; review changes before upgrading. It compares signatures with `===` (not constant-time).

## Before real payments
- [ ] All sandbox cases pass on the deployed site.
- [ ] Verify the webhook URL and token in the console (Go live).
- [ ] Replace both keys with live keys and set `MMPAY_MODE` to `production` in `wrangler.jsonc`.
- [ ] Remove test users' access; publish refund terms.
- [ ] Make one real payment and check `orders` and `payment_events`.
