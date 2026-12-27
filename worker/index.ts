
import { MMPaySDK } from '@mmpay/sdk';
import { createClient } from '@supabase/supabase-js';

export interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };

  MMPAY_APP_ID: string;
  MMPAY_PUBLISHABLE_KEY: string;
  MMPAY_SECRET_KEY: string;
  MMPAY_API_BASE_URL: string;
  MMPAY_VERIFY_TOKEN: string;
  MMPAY_MODE: string;
  PUBLIC_URL: string;
  SANDBOX_TEST_EMAILS?: string;

  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}

const COLS =
  'id,status,amount,qr,expires_at,environment';

const json = (
  body: unknown,
  status = 200
): Response => {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
};

const fail = (
  error: string,
  status: number
): Response => json({ error }, status);

const logError = (
  message: string,
  error?: any
) => {
  console.error(message, {
    code: error?.code ?? null,
    message: error?.message ?? String(error ?? ''),
    details: error?.details ?? null,
    hint: error?.hint ?? null
  });
};

const validMode = (mode: string) =>
  mode === 'sandbox' || mode === 'production';

const getEmail = (email?: string | null) =>
  String(email ?? '').trim().toLowerCase();

export async function handle(
  req: Request,
  env: Env,
  db: any
): Promise<Response> {

  const url = new URL(req.url);
  const sandbox = env.MMPAY_MODE === 'sandbox';

  // --------------------------------------------------
  // 1. Validate payment configuration
  // --------------------------------------------------

  if (
    !validMode(env.MMPAY_MODE) ||
    !env.MMPAY_APP_ID ||
    !env.MMPAY_PUBLISHABLE_KEY ||
    !env.MMPAY_SECRET_KEY ||
    !env.MMPAY_API_BASE_URL ||
    !env.PUBLIC_URL ||
    !env.MMPAY_VERIFY_TOKEN
  ) {
    console.error('MMPay configuration is incomplete.');
    return fail('Payments are not configured.', 503);
  }

  let publicUrl: URL;

  try {
    publicUrl = new URL(env.PUBLIC_URL);
    if (
      publicUrl.protocol !== 'https:' ||
      publicUrl.username ||
      publicUrl.password
    ) {
      throw new Error('Invalid public URL');
    }
  } catch {
    return fail('Payment callback URL is invalid.', 503);
  }

  let sdk: ReturnType<typeof MMPaySDK>;

  try {
    sdk = MMPaySDK({
      appId: env.MMPAY_APP_ID,
      publishableKey: env.MMPAY_PUBLISHABLE_KEY,
      secretKey: env.MMPAY_SECRET_KEY,
      apiBaseUrl: env.MMPAY_API_BASE_URL
    });
  } catch (error) {
    logError('MMPay SDK initialization failed.', error);
    return fail('Payment service unavailable.', 503);
  }

  // --------------------------------------------------
  // 2. MMPay webhook
  // --------------------------------------------------

  if (url.pathname === '/webhooks/mmpay') {

    if (req.method === 'GET') {
      try {
        const challenge = sdk.verifyWebhook(
          Object.fromEntries(url.searchParams),
          env.MMPAY_VERIFY_TOKEN
        );

        if (challenge === null) {
          return new Response('Forbidden', {
            status: 403
          });
        }

        return new Response(challenge, {
          headers: {
            'Content-Type': 'text/plain',
            'Cache-Control': 'no-store'
          }
        });

      } catch (error) {
        logError('Webhook challenge verification failed.', error);
        return fail('Webhook verification failed.', 403);
      }
    }

    if (req.method !== 'POST') {
      return fail('Method not allowed.', 405);
    }

    const raw = await req.text();

    const nonce = req.headers.get('x-mmpay-nonce');
    const signature = req.headers.get('x-mmpay-signature');

    if (!raw || !nonce || !signature) {
      return fail('Invalid signature.', 401);
    }

    try {
      const verified = await sdk.verifyCb(
        raw,
        nonce,
        signature
      );

      if (!verified) {
        return fail('Invalid signature.', 401);
      }
    } catch (error) {
      logError('Webhook signature verification failed.', error);
      return fail('Invalid signature.', 401);
    }

    let tx: any;

    try {
      tx = JSON.parse(raw);
    } catch {
      return fail('Invalid webhook body.', 400);
    }

    const amount = Number(tx.amount);

    if (
      !tx.orderId ||
      !tx.status ||
      !tx.currency ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      return fail('Invalid payment event.', 400);
    }

    try {
      const { data, error } = await db.rpc(
        'apply_payment_event',
        {
          p_order: String(tx.orderId),
          p_status: String(tx.status),
          p_amount: amount,
          p_currency: String(tx.currency),
          p_txn: tx.transactionRefId ?? null,
          p_qr_ref: tx.vendorQrRefId ?? null,
          p_vendor: tx.vendor ?? null,
          p_payload: tx
        }
      );

      if (error) {
        logError('Payment event database RPC failed.', error);
        return fail('Temporary payment processing error.', 500);
      }

      if (data === 'unknown_order') {
        return fail('Unknown order.', 404);
      }

      if (data === 'mismatch') {
        return fail('Payment amount mismatch.', 422);
      }

      return json({
        received: true
      });

    } catch (error) {
      logError('Payment webhook processing failed.', error);
      return fail('Temporary payment processing error.', 500);
    }
  }

  // --------------------------------------------------
  // 3. Payment API routing
  // --------------------------------------------------

  const match = url.pathname.match(
    /^\/api\/payments(?:\/(IB-[\w-]+)(\/cancel)?)?$/
  );

  if (!match) {
    return fail('Not found.', 404);
  }

  // --------------------------------------------------
  // 4. Authenticate user
  // --------------------------------------------------

  const authorization = req.headers.get('authorization') ?? '';

  const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
  const token = tokenMatch?.[1];

  if (!token) {
    return fail('Please sign in again.', 401);
  }

  let user: any;

  try {
    const { data, error } = await db.auth.getUser(token);

    if (error || !data?.user) {
      return fail('Please sign in again.', 401);
    }

    user = data.user;

  } catch (error) {
    logError('Authentication request failed.', error);
    return fail('Authentication service unavailable.', 503);
  }

  const [, id, cancel] = match;

  const mine = () =>
    db
      .from('orders')
      .select(COLS)
      .eq('user_id', user.id);

  // --------------------------------------------------
  // 5. Cancel or expire an order
  // --------------------------------------------------

  const close = async (
    orderId: string,
    status: 'CANCELLED' | 'EXPIRED'
  ) => {

    try {
      await sdk.cancel({
        orderId,
        nonce: ''
      });
    } catch (error) {
      // Provider cancellation may fail if the QR
      // has already expired or been processed.
      logError('MMPay cancellation request failed.', error);
    }

    const { error } = await db
      .from('orders')
      .update({
        status
      })
      .eq('id', orderId)
      .eq('user_id', user.id)
      .eq('status', 'PENDING');

    if (error) {
      logError('Order status update failed.', error);
      throw error;
    }
  };

  // --------------------------------------------------
  // 6. Retrieve an existing order
  // --------------------------------------------------

  if (id) {

    if (req.method !== 'GET' &&
        !(cancel && req.method === 'POST')) {
      return fail('Method not allowed.', 405);
    }

    let { data: order, error } = await mine()
      .eq('id', id)
      .maybeSingle();

    if (error) {
      logError('Order lookup failed.', error);
      return fail('Could not retrieve payment.', 503);
    }

    if (!order) {
      return fail('Order not found.', 404);
    }

    const expiresAt = Date.parse(order.expires_at);
    const expired =
      order.status === 'PENDING' &&
      (!Number.isFinite(expiresAt) ||
        expiresAt <= Date.now());

    if (
      order.status === 'PENDING' &&
      (expired || (cancel && req.method === 'POST'))
    ) {
      try {
        await close(
          id,
          expired ? 'EXPIRED' : 'CANCELLED'
        );

        const result = await mine()
          .eq('id', id)
          .single();

        if (result.error) {
          logError('Order refresh failed.', result.error);
          return fail('Could not refresh payment.', 503);
        }

        order = result.data;

      } catch {
        return fail('Could not update payment status.', 503);
      }
    }

    return json(order);
  }

  // --------------------------------------------------
  // 7. Create a payment
  // --------------------------------------------------

  if (req.method !== 'POST') {
    return fail('Method not allowed.', 405);
  }

  // Sandbox access restriction
  if (sandbox) {

    const allowedEmails = (
      env.SANDBOX_TEST_EMAILS ?? ''
    )
      .split(',')
      .map(getEmail)
      .filter(Boolean);

    if (
      !allowedEmails.includes(getEmail(user.email))
    ) {
      return fail('Payments are not open yet.', 403);
    }
  }

  // --------------------------------------------------
  // 8. Check existing pending order
  // --------------------------------------------------

  const { data: open, error: openError } =
    await mine()
      .eq('status', 'PENDING')
      .maybeSingle();

  if (openError) {
    logError('Pending order lookup failed.', openError);
    return fail('Could not check existing payment.', 503);
  }

  if (open) {

    const expiresAt = Date.parse(open.expires_at);

    if (
      Number.isFinite(expiresAt) &&
      expiresAt > Date.now() &&
      open.qr
    ) {
      return json(open);
    }

    try {
      await close(open.id, 'EXPIRED');
    } catch {
      return fail('Could not close previous payment.', 503);
    }
  }

  // --------------------------------------------------
  // 9. Retrieve the pass30 plan
  // --------------------------------------------------

  const {
    data: plan,
    error: planError
  } = await db
    .from('plans')
    .select('amount,days')
    .eq('id', 'pass30')
    .single();

  if (planError || !plan) {
    logError('pass30 plan lookup failed.', planError);
    return fail('Payment plan unavailable.', 503);
  }

  const amount = Number(plan.amount);
  const days = Number(plan.days);

  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    !Number.isSafeInteger(days) ||
    days <= 0
  ) {
    console.error('Invalid pass30 plan configuration.');
    return fail('Payment plan is invalid.', 503);
  }

  // --------------------------------------------------
  // 10. Create database order
  // --------------------------------------------------

  const orderId = `IB-${crypto.randomUUID()}`;

  const orderData = {
    id: orderId,
    user_id: user.id,
    amount,
    days,
    status: 'PENDING',
    environment: sandbox ? 'sandbox' : 'production',
    expires_at: new Date(
      Date.now() + 15 * 60_000
    ).toISOString()
  };

  const { error: insertError } = await db
    .from('orders')
    .insert(orderData);

  if (insertError) {
    logError('Order creation failed.', insertError);

    return fail(
      'Could not create payment order.',
      503
    );
  }

  // --------------------------------------------------
  // 11. Request MMPay QR
  // --------------------------------------------------

  let res: any;

  try {

    res = await sdk.pay({
      orderId,
      amount,
      currency: 'MMK',

      callbackUrl:
        `${publicUrl.origin}/webhooks/mmpay`,

      items: [
        {
          name: 'IDEABASE 30-day pass',
          amount,
          quantity: 1
        }
      ]
    });

  } catch (error) {

    logError('MMPay QR request threw an exception.', error);

    await db
      .from('orders')
      .update({
        status: 'FAILED'
      })
      .eq('id', orderId)
      .eq('status', 'PENDING');

    return fail('Payment provider unavailable.', 502);
  }

  // --------------------------------------------------
  // 12. Validate QR response
  // --------------------------------------------------

  if (
    !res?.qr ||
    res.orderId !== orderId ||
    Number(res.amount) !== amount
  ) {

    console.error('MMPay QR creation failed.', {
      orderId,
      code: res?.code ?? null,
      message: res?.message ?? null
    });

    await db
      .from('orders')
      .update({
        status: 'FAILED'
      })
      .eq('id', orderId)
      .eq('status', 'PENDING');

    return fail('Could not create payment QR.', 502);
  }

  // --------------------------------------------------
  // 13. Save QR information
  // --------------------------------------------------

  const { error: updateError } = await db
    .from('orders')
    .update({
      qr: res.qr,
      vendor_qr_ref_id:
        res.vendorQrRefId ?? null
    })
    .eq('id', orderId)
    .eq('user_id', user.id)
    .eq('status', 'PENDING');

  if (updateError) {

    logError('Saving payment QR failed.', updateError);

    return fail(
      'Payment created but QR could not be saved. Contact support.',
      503
    );
  }

  // --------------------------------------------------
  // 14. Return created payment
  // --------------------------------------------------

  const {
    data: finalOrder,
    error: finalError
  } = await mine()
    .eq('id', orderId)
    .single();

  if (finalError || !finalOrder) {
    logError('Final order retrieval failed.', finalError);
    return fail('Payment created but retrieval failed.', 503);
  }

  return json(finalOrder, 201);
}

// --------------------------------------------------
// Cloudflare Worker entry point
// --------------------------------------------------

export default {
  async fetch(
    req: Request,
    env: Env
  ): Promise<Response> {

    const { pathname } = new URL(req.url);

    // Static assets
    if (
      !pathname.startsWith('/api/') &&
      !pathname.startsWith('/webhooks/')
    ) {
      return env.ASSETS.fetch(req);
    }

    // Server-side Supabase configuration
    if (
      !env.SUPABASE_URL ||
      !env.SUPABASE_SERVICE_ROLE_KEY
    ) {
      console.error('Supabase server configuration missing.');
      return fail('Database service unavailable.', 503);
    }

    try {

      const db = createClient(
        env.SUPABASE_URL,
        env.SUPABASE_SERVICE_ROLE_KEY,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false
          }
        }
      );

      return await handle(req, env, db);

    } catch (error) {

      logError('Unhandled payment Worker error.', error);

      return fail(
        'Payment service temporarily unavailable.',
        503
      );
    }
  }
};
