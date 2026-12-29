import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool, withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import { authenticate, requireAdmin, requireSuperAdmin } from '../middlewares/auth.middleware.js';
import { computeSubscriptionState, ensureSaasReady, parsePlanCapabilities } from '../services/saasInit.js';
import { sendSuccess, sendError } from '../utils/response.js';

const router = express.Router();

const isRazorpayConfigured = () => Boolean(env.razorpay?.keyId && env.razorpay?.keySecret);

const computePlanSchedule = (tenant, plan) => {
  const duration = Math.max(1, Number(plan?.duration_days) || 30);
  const now = new Date();
  const existingEnd = tenant?.subscription_ends_at ? new Date(tenant.subscription_ends_at) : null;
  const isQueuedForFuture = Boolean(
    tenant?.subscription_status === 'Active' && existingEnd && existingEnd.getTime() > now.getTime()
  );
  const baseStart = isQueuedForFuture ? existingEnd : now;
  const newEnd = new Date(baseStart.getTime() + duration * 24 * 60 * 60 * 1000);
  return { duration, now, isQueuedForFuture, baseStart, newEnd };
};

async function activatePlanPurchase({
  tenant,
  plan,
  paymentMethod = 'UPI',
  transactionRef = '',
  buyerName = '',
  buyerMobile = '',
  notes = '',
  recordedBy = 'Self Checkout',
}) {
  const { duration, now, isQueuedForFuture, baseStart, newEnd } = computePlanSchedule(tenant, plan);
  const subId = `sub-${Date.now()}`;
  const cleanRef = String(transactionRef || '').trim() || `TXN-${Date.now().toString().slice(-8)}`;

  await withTransaction(async (conn) => {
    await conn.query(
      `INSERT INTO subscription_purchases (id, tenant_id, plan_id, plan_name, buyer_name, buyer_mobile, buyer_email, amount, payment_method, transaction_ref, payment_status, duration_days, starts_at, ends_at, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Paid', ?, ?, ?, ?, ?)`,
      [
        subId,
        tenant.id,
        plan.id,
        plan.name,
        (buyerName || tenant.owner_name || 'Shop Owner').trim(),
        (buyerMobile || tenant.mobile || '').trim(),
        tenant.email || '',
        Number(plan.price) || 0,
        paymentMethod,
        cleanRef,
        duration,
        toSqlDateTime(baseStart),
        toSqlDateTime(newEnd),
        notes || (isQueuedForFuture ? `Scheduled future extension (${plan.name})` : `Activated ${plan.name}`),
        recordedBy,
      ]
    );

    await conn.query(
      `UPDATE tenants SET
        subscription_status = 'Active',
        current_plan_id = CASE
          WHEN subscription_ends_at IS NOT NULL AND subscription_ends_at > NOW() AND current_plan_id IS NOT NULL
          THEN current_plan_id
          ELSE ?
        END,
        subscription_starts_at = COALESCE(subscription_starts_at, ?),
        subscription_ends_at = ?
       WHERE id = ?`,
      [plan.id, toSqlDateTime(now), toSqlDateTime(newEnd), tenant.id]
    );
  });

  const [[updatedTenant]] = await pool.query('SELECT * FROM tenants WHERE id = ?', [tenant.id]);
  let activePlan = plan;
  if (updatedTenant?.current_plan_id && updatedTenant.current_plan_id !== plan.id) {
    const [[curP]] = await pool.query('SELECT * FROM subscription_plans WHERE id = ?', [updatedTenant.current_plan_id]);
    if (curP) activePlan = curP;
  }
  const subscription = computeSubscriptionState(updatedTenant, activePlan);
  return { purchaseId: subId, subscription, isQueuedForFuture, startsAt: baseStart, endsAt: newEnd };
}

const toSqlDateTime = (d) => {
  const dt = new Date(d);
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}`;
};

// Public: list active subscription plans (shown on Upgrade / Pricing / Trial pages)
router.get('/plans', async (_req, res, next) => {
  try {
    await ensureSaasReady();
    const [rows] = await pool.query('SELECT * FROM subscription_plans WHERE is_active = TRUE ORDER BY price ASC');
    return sendSuccess(
      res,
      rows.map((p) => ({
        id: p.id,
        name: p.name,
        durationDays: Number(p.duration_days) || 30,
        price: Number(p.price) || 0,
        maxShops: Number(p.max_shops) || 2,
        maxEmployees: Number(p.max_employees) || 10,
        description: p.description || '',
        features: Array.isArray(p.features_json) ? p.features_json : JSON.parse(p.features_json || '[]'),
        capabilities: parsePlanCapabilities(p),
        isActive: Boolean(p.is_active),
      }))
    );
  } catch (err) {
    next(err);
  }
});

// Tenant Admin / Staff: check own subscription status, plans & purchase history
router.get('/my-subscription', authenticate, async (req, res, next) => {
  try {
    if (req.user.role === 'SuperAdmin') {
      return sendSuccess(res, {
        isSuperAdmin: true,
        subscription: { status: 'SuperAdmin', isExempt: true, canAccessApp: true, planName: 'Software Owner' },
        plans: [],
        purchases: [],
      });
    }
    const tenantId = req.tenantId;
    const [[tenant]] = await pool.query('SELECT * FROM tenants WHERE id = ?', [tenantId]);
    let planObj = null;
    if (tenant?.current_plan_id) {
      const [[p]] = await pool.query('SELECT * FROM subscription_plans WHERE id = ?', [tenant.current_plan_id]);
      planObj = p || null;
    }
    const subscription = computeSubscriptionState(tenant, planObj);

    const [plans] = await pool.query('SELECT * FROM subscription_plans WHERE is_active = TRUE ORDER BY price ASC');
    const [purchases] = await pool.query(
      'SELECT * FROM subscription_purchases WHERE tenant_id = ? ORDER BY created_at DESC',
      [tenantId]
    );

    return sendSuccess(res, {
      tenant: tenant
        ? {
            id: tenant.id,
            businessName: tenant.business_name,
            ownerName: tenant.owner_name,
            mobile: tenant.mobile,
            email: tenant.email,
            city: tenant.city,
            isExempt: Boolean(tenant.is_exempt),
            hasUsedTrial: Boolean(tenant.has_used_trial || tenant.trial_starts_at),
          }
        : null,
      subscription,
      plans: plans.map((p) => ({
        id: p.id,
        name: p.name,
        durationDays: Number(p.duration_days) || 30,
        price: Number(p.price) || 0,
        maxShops: Number(p.max_shops) || 2,
        maxEmployees: Number(p.max_employees) || 10,
        description: p.description || '',
        features: Array.isArray(p.features_json) ? p.features_json : JSON.parse(p.features_json || '[]'),
        capabilities: parsePlanCapabilities(p),
      })),
      purchases: purchases.map((pu) => ({
        id: pu.id,
        planName: pu.plan_name,
        buyerName: pu.buyer_name,
        buyerMobile: pu.buyer_mobile,
        amount: Number(pu.amount) || 0,
        paymentMethod: pu.payment_method,
        transactionRef: pu.transaction_ref,
        paymentStatus: pu.payment_status,
        durationDays: Number(pu.duration_days) || 30,
        startsAt: pu.starts_at,
        endsAt: pu.ends_at,
        isScheduledFuture: pu.starts_at ? new Date(pu.starts_at).getTime() > Date.now() : false,
        createdAt: pu.created_at,
      })),
      razorpay: {
        configured: isRazorpayConfigured(),
        mode: env.razorpay?.keyId?.startsWith('rzp_live_') ? 'live' : 'test',
      },
    });
  } catch (err) {
    next(err);
  }
});

// Tenant Admin: activate 3-Day Free Trial (strictly ONCE per tenant, email, or mobile)
router.post('/start-trial', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    const [[tenant]] = await pool.query('SELECT * FROM tenants WHERE id = ?', [tenantId]);
    if (!tenant) return sendError(res, 'Tenant account not found.', 404);
    if (Boolean(tenant.is_exempt)) {
      return sendError(res, 'Founding Lifetime Free account does not need a trial.', 400);
    }
    if (tenant.subscription_status === 'Suspended') {
      return sendError(res, 'Your account is suspended. Please contact Software Owner.', 403);
    }
    if (tenant.subscription_status === 'Active' && tenant.subscription_ends_at && new Date(tenant.subscription_ends_at) > new Date()) {
      return sendError(res, 'You already have an active paid subscription.', 400);
    }
    if (Boolean(tenant.has_used_trial) || Boolean(tenant.trial_starts_at)) {
      return sendError(res, 'Your 3-Day Free Trial has already been used. Free trial can only be activated once. Please buy a subscription plan.', 400);
    }

    // Also guard against duplicate email/mobile reusing trial across tenants
    const cleanEmail = String(tenant.email || '').trim().toLowerCase();
    const digits = String(tenant.mobile || '').replace(/\D/g, '');
    const cleanMobile = digits.length > 10 ? digits.slice(-10) : digits;
    if (cleanEmail || cleanMobile) {
      const [priorTrials] = await pool.query(
        `SELECT id FROM tenants
         WHERE id <> ? AND has_used_trial = TRUE AND (
           (? <> '' AND LOWER(email) = ?) OR
           (? <> '' AND RIGHT(REPLACE(REPLACE(mobile, ' ', ''), '+', ''), 10) = ?)
         ) LIMIT 1`,
        [tenantId, cleanEmail, cleanEmail, cleanMobile, cleanMobile]
      );
      if (priorTrials[0]) {
        return sendError(res, 'A 3-Day Free Trial has already been claimed using this email or mobile number. Please purchase a plan.', 400);
      }
    }

    const now = new Date();
    const trialEnd = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const subId = `sub-trial-${Date.now()}`;

    await withTransaction(async (conn) => {
      await conn.query(
        `UPDATE tenants SET has_used_trial = TRUE, subscription_status = 'Trial', trial_starts_at = ?, trial_ends_at = ?, notes = 'Activated 3-Day Free Trial' WHERE id = ?`,
        [toSqlDateTime(now), toSqlDateTime(trialEnd), tenantId]
      );
      await conn.query(
        `INSERT INTO subscription_purchases (id, tenant_id, plan_id, plan_name, buyer_name, buyer_mobile, buyer_email, amount, payment_method, transaction_ref, payment_status, duration_days, starts_at, ends_at, notes, recorded_by)
         VALUES (?, ?, NULL, '3-Day Free Trial (Full Access)', ?, ?, ?, 0.00, 'Free Trial', 'TRIAL-3DAY', 'Paid', 3, ?, ?, 'User activated 1-time 3-Day Free Trial', 'Self Trial Activation')`,
        [subId, tenantId, tenant.owner_name, tenant.mobile || '', tenant.email || '', toSqlDateTime(now), toSqlDateTime(trialEnd)]
      );
    });

    const [[updatedTenant]] = await pool.query('SELECT * FROM tenants WHERE id = ?', [tenantId]);
    const subscription = computeSubscriptionState(updatedTenant, null);
    return sendSuccess(res, { subscription }, 'Your 3-Day Free Trial is now active! Full features unlocked for 3 days.', 201);
  } catch (err) {
    next(err);
  }
});

// Tenant Admin: purchase / upgrade / renew subscription (Manual / Demo checkout)
router.post('/subscribe', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { planId, paymentMethod = 'UPI', transactionRef = '', buyerName, buyerMobile, notes = '' } = req.body;
    if (!planId) return sendError(res, 'Please select a subscription plan.', 400);

    const [[plan]] = await pool.query('SELECT * FROM subscription_plans WHERE id = ? AND is_active = TRUE', [planId]);
    if (!plan) return sendError(res, 'Selected subscription plan not found or inactive.', 404);

    const tenantId = req.tenantId;
    const [[tenant]] = await pool.query('SELECT * FROM tenants WHERE id = ?', [tenantId]);
    if (!tenant) return sendError(res, 'Tenant account not found.', 404);
    if (Boolean(tenant.is_exempt)) {
      return sendError(res, 'Your account is a Founding Lifetime Free account — no subscription purchase is required.', 400);
    }

    const result = await activatePlanPurchase({
      tenant,
      plan,
      paymentMethod,
      transactionRef: transactionRef.trim() || `DEMO-${Date.now().toString().slice(-8)}`,
      buyerName: buyerName || req.user.name,
      buyerMobile: buyerMobile || req.user.mobile,
      notes,
      recordedBy: 'Self Checkout',
    });

    return sendSuccess(
      res,
      result,
      result.isQueuedForFuture
        ? `${plan.name} scheduled for future dates (${toSqlDateTime(result.startsAt).slice(0, 10)} → ${toSqlDateTime(result.endsAt).slice(0, 10)})!`
        : `Subscribed to ${plan.name} successfully!`,
      201
    );
  } catch (err) {
    next(err);
  }
});

// ================= RAZORPAY TEST / LIVE CHECKOUT =================

router.post('/razorpay/create-order', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { planId } = req.body;
    if (!planId) return sendError(res, 'Please select a subscription plan.', 400);

    const [[plan]] = await pool.query('SELECT * FROM subscription_plans WHERE id = ? AND is_active = TRUE', [planId]);
    if (!plan) return sendError(res, 'Selected subscription plan not found or inactive.', 404);

    const tenantId = req.tenantId;
    const [[tenant]] = await pool.query('SELECT * FROM tenants WHERE id = ?', [tenantId]);
    if (!tenant) return sendError(res, 'Tenant account not found.', 404);
    if (Boolean(tenant.is_exempt)) {
      return sendError(res, 'Your account is Lifetime Free — no payment needed.', 400);
    }

    const schedule = computePlanSchedule(tenant, plan);
    const amountPaise = Math.max(100, Math.round((Number(plan.price) || 0) * 100));

    if (!isRazorpayConfigured()) {
      const simOrderId = `order_test_${Date.now()}`;
      return sendSuccess(res, {
        mode: 'razorpay_test_simulator',
        keyId: 'rzp_test_demo_unconfigured',
        orderId: simOrderId,
        amount: amountPaise,
        currency: 'INR',
        plan: { id: plan.id, name: plan.name, price: Number(plan.price), durationDays: schedule.duration },
        prefill: { name: tenant.owner_name, email: tenant.email || '', contact: tenant.mobile || '' },
        schedule: {
          isQueuedForFuture: schedule.isQueuedForFuture,
          startsAt: schedule.baseStart,
          endsAt: schedule.newEnd,
        },
      });
    }

    const auth = Buffer.from(`${env.razorpay.keyId}:${env.razorpay.keySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: `sub_${Date.now()}`,
        notes: {
          tenantId: tenant.id,
          planId: plan.id,
          planName: plan.name,
        },
      }),
    });
    const rzpOrder = await rzpRes.json();
    if (!rzpRes.ok || !rzpOrder?.id) {
      return sendError(
        res,
        rzpOrder?.error?.description || 'Razorpay order creation failed. Verify RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET.',
        502
      );
    }

    const checkoutSession = jwt.sign(
      { tenantId: tenant.id, planId: plan.id, orderId: rzpOrder.id, keyId: env.razorpay.keyId, amount: rzpOrder.amount },
      env.jwtSecret,
      { expiresIn: '20m' }
    );

    return sendSuccess(res, {
      mode: 'razorpay',
      keyId: env.razorpay.keyId,
      orderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency || 'INR',
      plan: { id: plan.id, name: plan.name, price: Number(plan.price), durationDays: schedule.duration },
      prefill: { name: tenant.owner_name, email: tenant.email || '', contact: tenant.mobile || '' },
      schedule: {
        isQueuedForFuture: schedule.isQueuedForFuture,
        startsAt: schedule.baseStart,
        endsAt: schedule.newEnd,
      },
      checkoutPagePath: `/api/v1/saas/razorpay/checkout-page?session=${encodeURIComponent(checkoutSession)}`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/razorpay/verify-payment', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const {
      planId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      paymentMethod = 'Razorpay (Test)',
    } = req.body;

    if (!planId || !razorpay_order_id || !razorpay_payment_id) {
      return sendError(res, 'Missing Razorpay payment verification details.', 400);
    }

    const isSimOrder = String(razorpay_order_id).startsWith('order_test_');
    if (isSimOrder) {
      if (isRazorpayConfigured()) {
        return sendError(res, 'Simulated order cannot be accepted when live/test Razorpay keys are configured.', 403);
      }
    } else {
      if (!isRazorpayConfigured() || !razorpay_signature) {
        return sendError(res, 'Invalid Razorpay payment signature.', 400);
      }
      const expectedSig = crypto
        .createHmac('sha256', env.razorpay.keySecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');
      const sigBuf = Buffer.from(String(razorpay_signature), 'utf8');
      const expBuf = Buffer.from(expectedSig, 'utf8');
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return sendError(res, 'Razorpay payment signature verification failed!', 400);
      }
    }

    const [[plan]] = await pool.query('SELECT * FROM subscription_plans WHERE id = ?', [planId]);
    const [[tenant]] = await pool.query('SELECT * FROM tenants WHERE id = ?', [req.tenantId]);
    if (!plan || !tenant) return sendError(res, 'Plan or Tenant not found.', 404);

    const methodLabel = isSimOrder
      ? 'Razorpay (Test Sim)'
      : env.razorpay.keyId.startsWith('rzp_live_')
      ? 'Razorpay'
      : 'Razorpay (Test)';

    const result = await activatePlanPurchase({
      tenant,
      plan,
      paymentMethod: paymentMethod || methodLabel,
      transactionRef: razorpay_payment_id,
      buyerName: req.user.name,
      buyerMobile: req.user.mobile,
      notes: `Razorpay Order ${razorpay_order_id}`,
      recordedBy: isSimOrder ? 'Razorpay Test Sim' : 'Razorpay Checkout',
    });

    return sendSuccess(res, result, 'Razorpay payment verified & plan activated!', 201);
  } catch (err) {
    next(err);
  }
});

// Hosted Razorpay Checkout HTML Page (Allows Expo Go Mobile App to complete Razorpay Test Checkout in browser)
router.get('/razorpay/checkout-page', async (req, res) => {
  try {
    const decoded = jwt.verify(String(req.query.session || ''), env.jwtSecret);
    const [[tenant]] = await pool.query('SELECT * FROM tenants WHERE id = ?', [decoded.tenantId]);
    const [[plan]] = await pool.query('SELECT * FROM subscription_plans WHERE id = ?', [decoded.planId]);
    if (!tenant || !plan) return res.status(404).send('<h3>Invalid Checkout Session</h3>');

    res.setHeader('Content-Type', 'text/html');
    res.send(`<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Vyaparix Razorpay Checkout</title>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #0f172a; color: #fff; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; }
    .card { background: #fff; color: #0f172a; border-radius: 16px; padding: 24px; max-width: 400px; width: 100%; text-align: center; }
    button { background: #4f46e5; color: #fff; border: 0; border-radius: 10px; padding: 12px 20px; font-weight: 700; font-size: 14px; cursor: pointer; width: 100%; margin-top: 12px; }
    .ok { color: #059669; font-weight: 800; }
    .err { color: #be123c; font-weight: 700; }
  </style>
</head>
<body>
  <div class="card">
    <h2 style="margin:0 0 6px;">${plan.name}</h2>
    <p style="margin:0 0 14px;color:#475569;font-size:14px;">${tenant.business_name} • ₹${Number(plan.price).toFixed(2)}</p>
    <div id="status" style="font-size:13px;color:#475569;">Opening Razorpay Test Checkout...</div>
    <button id="payBtn" onclick="openRzp()">Pay Now with Razorpay</button>
  </div>
  <script>
    const sessionToken = ${JSON.stringify(String(req.query.session || ''))};
    function openRzp() {
      const options = {
        key: ${JSON.stringify(decoded.keyId)},
        amount: ${Number(decoded.amount)},
        currency: 'INR',
        name: 'Vyaparix SaaS',
        description: ${JSON.stringify(plan.name + ' (' + plan.duration_days + ' days)')},
        order_id: ${JSON.stringify(decoded.orderId)},
        prefill: {
          name: ${JSON.stringify(tenant.owner_name || '')},
          email: ${JSON.stringify(tenant.email || '')},
          contact: ${JSON.stringify(tenant.mobile || '')}
        },
        handler: async function (response) {
          document.getElementById('status').innerHTML = 'Verifying payment...';
          const res = await fetch('/api/v1/saas/razorpay/verify-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ session: sessionToken, ...response })
          });
          const data = await res.json();
          if (res.ok && data.success) {
            document.getElementById('status').innerHTML = '<p class="ok">Payment Verified! Plan Activated.<br/>Now return to the Vyaparix Mobile App & pull down to Refresh.</p>';
            document.getElementById('payBtn').style.display = 'none';
          } else {
            document.getElementById('status').innerHTML = '<p class="err">' + (data.message || 'Verification failed') + '</p>';
          }
        }
      };
      const rzp = new Razorpay(options);
      rzp.open();
    }
    window.onload = openRzp;
  </script>
</body>
</html>`);
  } catch {
    res.status(400).send('<h3>Checkout link expired. Please retry from app.</h3>');
  }
});

router.post('/razorpay/verify-session', async (req, res, next) => {
  try {
    const { session, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    const decoded = jwt.verify(String(session || ''), env.jwtSecret);
    if (decoded.orderId !== razorpay_order_id) {
      return sendError(res, 'Order mismatch.', 400);
    }
    const expectedSig = crypto
      .createHmac('sha256', env.razorpay.keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');
    const sigBuf = Buffer.from(String(razorpay_signature || ''), 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return sendError(res, 'Invalid payment signature.', 400);
    }
    const [[plan]] = await pool.query('SELECT * FROM subscription_plans WHERE id = ?', [decoded.planId]);
    const [[tenant]] = await pool.query('SELECT * FROM tenants WHERE id = ?', [decoded.tenantId]);
    if (!plan || !tenant) return sendError(res, 'Plan or Tenant not found.', 404);

    const result = await activatePlanPurchase({
      tenant,
      plan,
      paymentMethod: env.razorpay.keyId.startsWith('rzp_live_') ? 'Razorpay' : 'Razorpay (Test)',
      transactionRef: razorpay_payment_id,
      notes: `Mobile Razorpay Order ${razorpay_order_id}`,
      recordedBy: 'Mobile Razorpay Checkout',
    });
    return sendSuccess(res, result, 'Payment verified & activated!');
  } catch (err) {
    next(err);
  }
});

// ================= SUPER ADMIN (SOFTWARE OWNER) ENDPOINTS =================

router.get('/admin/overview', authenticate, requireSuperAdmin, async (_req, res, next) => {
  try {
    const [plans] = await pool.query('SELECT * FROM subscription_plans ORDER BY price ASC');
    const [tenants] = await pool.query('SELECT * FROM tenants ORDER BY is_exempt DESC, created_at DESC');
    const [purchases] = await pool.query(
      `SELECT sp.*, t.business_name AS businessName, t.city AS tenantCity, t.is_exempt AS tenantExempt
       FROM subscription_purchases sp
       JOIN tenants t ON t.id = sp.tenant_id
       ORDER BY sp.created_at DESC`
    );
    const [shopCounts] = await pool.query('SELECT tenant_id, COUNT(*) AS cnt FROM shops GROUP BY tenant_id');
    const [empCounts] = await pool.query('SELECT tenant_id, COUNT(*) AS cnt FROM employees WHERE tenant_id IS NOT NULL GROUP BY tenant_id');

    const shopMap = Object.fromEntries(shopCounts.map((r) => [r.tenant_id, Number(r.cnt) || 0]));
    const empMap = Object.fromEntries(empCounts.map((r) => [r.tenant_id, Number(r.cnt) || 0]));
    const planMap = Object.fromEntries(plans.map((p) => [p.id, p]));

    const hydratedTenants = tenants.map((t) => {
      const sub = computeSubscriptionState(t, planMap[t.current_plan_id] || null);
      const spent = purchases
        .filter((p) => p.tenant_id === t.id && p.payment_status === 'Paid')
        .reduce((s, p) => s + (Number(p.amount) || 0), 0);
      return {
        id: t.id,
        businessName: t.business_name,
        ownerName: t.owner_name,
        mobile: t.mobile,
        email: t.email,
        city: t.city,
        isExempt: Boolean(t.is_exempt),
        hasUsedTrial: sub.hasUsedTrial,
        currentPlanId: t.current_plan_id,
        subscriptionStatus: sub.status,
        planName: sub.planName,
        daysLeft: sub.daysLeft,
        trialStartsAt: t.trial_starts_at,
        trialEndsAt: t.trial_ends_at,
        subscriptionStartsAt: t.subscription_starts_at,
        subscriptionEndsAt: t.subscription_ends_at,
        shopCount: shopMap[t.id] || 0,
        employeeCount: empMap[t.id] || 0,
        totalSpent: spent,
        notes: t.notes || '',
        createdAt: t.created_at,
      };
    });

    const paidPurchases = purchases.filter((p) => p.payment_status === 'Paid' && Number(p.amount) > 0);
    const totalRevenue = paidPurchases.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const paymentMethodBreakdown = {};
    for (const p of paidPurchases) {
      const m = p.payment_method || 'Other';
      paymentMethodBreakdown[m] = (paymentMethodBreakdown[m] || 0) + (Number(p.amount) || 0);
    }

    const stats = {
      totalTenants: hydratedTenants.length,
      pendingTrials: hydratedTenants.filter((t) => t.subscriptionStatus === 'PendingTrial').length,
      activeTrials: hydratedTenants.filter((t) => t.subscriptionStatus === 'Trial').length,
      paidActive: hydratedTenants.filter((t) => t.subscriptionStatus === 'Active').length,
      exemptCount: hydratedTenants.filter((t) => t.isExempt || t.subscriptionStatus === 'Exempt').length,
      expiredCount: hydratedTenants.filter((t) => t.subscriptionStatus === 'Expired' || t.subscriptionStatus === 'Suspended').length,
      totalRevenue,
      totalPaidTransactions: paidPurchases.length,
      paymentMethodBreakdown,
    };

    return sendSuccess(res, {
      stats,
      plans: plans.map((p) => ({
        id: p.id,
        name: p.name,
        durationDays: Number(p.duration_days) || 30,
        price: Number(p.price) || 0,
        maxShops: Number(p.max_shops) || 2,
        maxEmployees: Number(p.max_employees) || 10,
        description: p.description || '',
        features: Array.isArray(p.features_json) ? p.features_json : JSON.parse(p.features_json || '[]'),
        capabilities: parsePlanCapabilities(p),
        isActive: Boolean(p.is_active),
      })),
      tenants: hydratedTenants,
      purchases: purchases.map((p) => ({
        id: p.id,
        tenantId: p.tenant_id,
        businessName: p.businessName,
        tenantCity: p.tenantCity || '',
        planId: p.plan_id,
        planName: p.plan_name,
        buyerName: p.buyer_name,
        buyerMobile: p.buyer_mobile,
        buyerEmail: p.buyer_email,
        amount: Number(p.amount) || 0,
        paymentMethod: p.payment_method,
        transactionRef: p.transaction_ref,
        paymentStatus: p.payment_status,
        durationDays: Number(p.duration_days) || 30,
        startsAt: p.starts_at,
        endsAt: p.ends_at,
        notes: p.notes || '',
        recordedBy: p.recorded_by || 'Self Checkout',
        createdAt: p.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// Super Admin: Create / Edit Plans
router.post('/admin/plans', authenticate, requireSuperAdmin, async (req, res, next) => {
  try {
    const { name, durationDays, price, maxShops = 2, maxEmployees = 10, description = '', features = [], capabilities = {} } = req.body;
    if (!name?.trim()) return sendError(res, 'Plan name is required.', 400);
    const id = `plan-${Date.now()}`;
    const caps = {
      maxShops: Math.max(1, Number(maxShops) || 2),
      maxEmployees: Math.max(1, Number(maxEmployees) || 10),
      repairModule: capabilities?.repairModule !== false,
      stockTransfer: capabilities?.stockTransfer !== false,
      advancedReports: capabilities?.advancedReports !== false,
      whatsappShare: capabilities?.whatsappShare !== false,
      barcodeScan: capabilities?.barcodeScan !== false,
    };
    await pool.query(
      `INSERT INTO subscription_plans (id, name, duration_days, price, max_shops, max_employees, description, features_json, capabilities_json, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE)`,
      [id, name.trim(), Math.max(1, Number(durationDays) || 30), Math.max(0, Number(price) || 0), caps.maxShops, caps.maxEmployees, description, JSON.stringify(Array.isArray(features) ? features : []), JSON.stringify(caps)]
    );
    return sendSuccess(res, { id, name: name.trim() }, 'Subscription plan created', 201);
  } catch (err) {
    next(err);
  }
});

router.put('/admin/plans/:id', authenticate, requireSuperAdmin, async (req, res, next) => {
  try {
    const { name, durationDays, price, maxShops, maxEmployees, description, isActive, features, capabilities } = req.body;
    await pool.query(
      `UPDATE subscription_plans SET
        name = COALESCE(?, name),
        duration_days = COALESCE(?, duration_days),
        price = COALESCE(?, price),
        max_shops = COALESCE(?, max_shops),
        max_employees = COALESCE(?, max_employees),
        description = COALESCE(?, description),
        features_json = COALESCE(?, features_json),
        capabilities_json = COALESCE(?, capabilities_json),
        is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [
        name ?? null,
        durationDays !== undefined ? Math.max(1, Number(durationDays) || 30) : null,
        price !== undefined ? Math.max(0, Number(price) || 0) : null,
        maxShops !== undefined ? Math.max(1, Number(maxShops) || 1) : null,
        maxEmployees !== undefined ? Math.max(1, Number(maxEmployees) || 1) : null,
        description ?? null,
        features !== undefined ? JSON.stringify(features) : null,
        capabilities !== undefined ? JSON.stringify(capabilities) : null,
        isActive !== undefined ? Boolean(isActive) : null,
        req.params.id,
      ]
    );
    return sendSuccess(res, { id: req.params.id }, 'Plan updated');
  } catch (err) {
    next(err);
  }
});

// Super Admin: Onboard a new Shop Owner (Trial / Lifetime Free Exempt / Direct Paid Plan)
router.post('/admin/tenants', authenticate, requireSuperAdmin, async (req, res, next) => {
  try {
    const {
      businessName,
      ownerName,
      mobile = '',
      email = '',
      city = '',
      shopName,
      username,
      password = '1234',
      mode = 'trial', // 'trial' | 'exempt' | 'paid'
      planId = 'plan-monthly',
      paymentMethod = 'Cash',
      transactionRef = '',
      notes = '',
    } = req.body;

    if (!businessName?.trim() || !ownerName?.trim() || !username?.trim()) {
      return sendError(res, 'Business name, owner name, and admin login username are required.', 400);
    }

    const cleanUser = username.trim().toLowerCase();
    const [existingUser] = await pool.query('SELECT id FROM employees WHERE LOWER(username) = ? LIMIT 1', [cleanUser]);
    if (existingUser[0]) {
      return sendError(res, `Username "${cleanUser}" is already taken.`, 409);
    }

    const tenantId = `tenant-${Date.now()}`;
    const shopId = `shop-${Date.now()}`;
    const empId = `emp-${Date.now()}`;
    const now = new Date();
    const passHash = await bcrypt.hash(String(password || '1234'), 10);

    await withTransaction(async (conn) => {
      let status = 'Trial';
      let isExempt = false;
      let trialStarts = toSqlDateTime(now);
      let trialEnds = toSqlDateTime(new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000));
      let subStarts = null;
      let subEnds = null;
      let assignedPlanId = null;
      let selectedPlan = null;

      if (mode === 'exempt') {
        return sendError(res, 'Only the single Founding Client is Lifetime Free. Other shop owners require a Trial or Paid Plan.', 403);
      } else if (mode === 'paid') {
        const [[p]] = await conn.query('SELECT * FROM subscription_plans WHERE id = ? LIMIT 1', [planId]);
        selectedPlan = p;
        const dur = Math.max(1, Number(p?.duration_days) || 30);
        status = 'Active';
        assignedPlanId = p?.id || null;
        subStarts = toSqlDateTime(now);
        subEnds = toSqlDateTime(new Date(now.getTime() + dur * 24 * 60 * 60 * 1000));
      }

      await conn.query(
        `INSERT INTO tenants (id, business_name, owner_name, mobile, email, city, is_exempt, has_used_trial, subscription_status, current_plan_id, trial_starts_at, trial_ends_at, subscription_starts_at, subscription_ends_at, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [tenantId, businessName.trim(), ownerName.trim(), mobile, email, city, isExempt, status === 'Trial', status, assignedPlanId, trialStarts, trialEnds, subStarts, subEnds, notes]
      );

      await conn.query(
        `INSERT INTO shops (id, tenant_id, code, name, city, phone, is_primary, status)
         VALUES (?, ?, 'SHOP-A', ?, ?, ?, TRUE, 'Active')`,
        [shopId, tenantId, (shopName || `${businessName.trim()} (Main)`).trim(), city, mobile]
      );

      await conn.query(
        `INSERT INTO categories (id, tenant_id, name, description) VALUES
         (?, ?, 'Displays & Folders', 'Mobile displays & touch'),
         (?, ?, 'Batteries & Charging', 'Batteries & charging flex'),
         (?, ?, 'Chargers & Cables', 'Adapters & data cables'),
         (?, ?, 'Tempered Glass & Covers', 'Screen protection')`,
        [`cat-${tenantId}-1`, tenantId, `cat-${tenantId}-2`, tenantId, `cat-${tenantId}-3`, tenantId, `cat-${tenantId}-4`, tenantId]
      );

      await conn.query(
        `INSERT INTO units (id, tenant_id, name, short_name, precision_digits) VALUES
         (?, ?, 'Pieces', 'Pcs', 0),
         (?, ?, 'Box', 'Box', 0)`,
        [`unit-${tenantId}-1`, tenantId, `unit-${tenantId}-2`, tenantId]
      );

      await conn.query(
        `INSERT INTO employees (id, tenant_id, name, mobile, email, username, password_hash, role, assigned_shop_id, status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Admin', ?, 'Active', 'Shop Owner Admin')`,
        [empId, tenantId, ownerName.trim(), mobile, email, cleanUser, passHash, shopId]
      );

      if (mode === 'paid' && selectedPlan) {
        await conn.query(
          `INSERT INTO subscription_purchases (id, tenant_id, plan_id, plan_name, buyer_name, buyer_mobile, buyer_email, amount, payment_method, transaction_ref, payment_status, duration_days, starts_at, ends_at, notes, recorded_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Paid', ?, ?, ?, ?, ?)`,
          [
            `sub-${Date.now()}`,
            tenantId,
            selectedPlan.id,
            selectedPlan.name,
            ownerName.trim(),
            mobile,
            email,
            Number(selectedPlan.price) || 0,
            paymentMethod,
            transactionRef || `MANUAL-${Date.now().toString().slice(-6)}`,
            Number(selectedPlan.duration_days) || 30,
            subStarts,
            subEnds,
            notes || 'Onboarded by Software Owner',
            req.user.name,
          ]
        );
      }
    });

    return sendSuccess(res, { id: tenantId, username: cleanUser }, 'Shop Owner onboarded successfully', 201);
  } catch (err) {
    next(err);
  }
});

// Super Admin: Suspend, Reactivate, or Extend Trial (Only Founding Client tenant-1 remains Exempt)
router.patch('/admin/tenants/:id', authenticate, requireSuperAdmin, async (req, res, next) => {
  try {
    const { isExempt, subscriptionStatus, extendTrialDays } = req.body;
    const [[tenant]] = await pool.query('SELECT * FROM tenants WHERE id = ?', [req.params.id]);
    if (!tenant) return sendError(res, 'Tenant not found.', 404);

    if (typeof isExempt === 'boolean') {
      return sendError(res, 'Only the single Founding Client is Lifetime Free. Other tenants cannot be marked free.', 403);
    } else if (extendTrialDays !== undefined) {
      const days = Math.max(1, Number(extendTrialDays) || 3);
      const base = tenant.trial_ends_at && new Date(tenant.trial_ends_at) > new Date() ? new Date(tenant.trial_ends_at) : new Date();
      const nextEnd = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
      await pool.query(
        `UPDATE tenants SET is_exempt = FALSE, subscription_status = 'Trial', trial_starts_at = COALESCE(trial_starts_at, NOW()), trial_ends_at = ? WHERE id = ?`,
        [toSqlDateTime(nextEnd), tenant.id]
      );
    } else if (subscriptionStatus) {
      await pool.query('UPDATE tenants SET subscription_status = ? WHERE id = ?', [subscriptionStatus, tenant.id]);
    }

    return sendSuccess(res, { id: tenant.id }, 'Tenant subscription updated');
  } catch (err) {
    next(err);
  }
});

// Super Admin: Manually Add / Record Subscription Purchase for a Shop Owner
router.post('/admin/purchases', authenticate, requireSuperAdmin, async (req, res, next) => {
  try {
    const {
      tenantId,
      planId,
      amount,
      paymentMethod = 'UPI',
      transactionRef = '',
      buyerName,
      buyerMobile = '',
      notes = '',
    } = req.body;

    if (!tenantId || !planId) {
      return sendError(res, 'Tenant and Plan are required.', 400);
    }

    const [[tenant]] = await pool.query('SELECT * FROM tenants WHERE id = ?', [tenantId]);
    const [[plan]] = await pool.query('SELECT * FROM subscription_plans WHERE id = ?', [planId]);
    if (!tenant || !plan) return sendError(res, 'Tenant or Plan not found.', 404);

    const dur = Math.max(1, Number(plan.duration_days) || 30);
    const now = new Date();
    const existingEnd = tenant.subscription_ends_at ? new Date(tenant.subscription_ends_at) : null;
    const baseStart = existingEnd && existingEnd.getTime() > now.getTime() ? existingEnd : now;
    const newEnd = new Date(baseStart.getTime() + dur * 24 * 60 * 60 * 1000);
    const finalAmt = amount !== undefined && amount !== '' ? Math.max(0, Number(amount) || 0) : Number(plan.price) || 0;
    const subId = `sub-${Date.now()}`;

    await withTransaction(async (conn) => {
      await conn.query(
        `INSERT INTO subscription_purchases (id, tenant_id, plan_id, plan_name, buyer_name, buyer_mobile, buyer_email, amount, payment_method, transaction_ref, payment_status, duration_days, starts_at, ends_at, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Paid', ?, ?, ?, ?, ?)`,
        [
          subId,
          tenant.id,
          plan.id,
          plan.name,
          (buyerName || tenant.owner_name).trim(),
          (buyerMobile || tenant.mobile || '').trim(),
          tenant.email || '',
          finalAmt,
          paymentMethod,
          transactionRef.trim() || `MANUAL-${Date.now().toString().slice(-6)}`,
          dur,
          toSqlDateTime(baseStart),
          toSqlDateTime(newEnd),
          notes || `Recorded by ${req.user.name}`,
          req.user.name,
        ]
      );

      await conn.query(
        `UPDATE tenants SET is_exempt = FALSE, subscription_status = 'Active', current_plan_id = ?, subscription_starts_at = COALESCE(subscription_starts_at, ?), subscription_ends_at = ? WHERE id = ?`,
        [plan.id, toSqlDateTime(now), toSqlDateTime(newEnd), tenant.id]
      );
    });

    return sendSuccess(res, { id: subId }, 'Subscription purchase recorded & plan activated', 201);
  } catch (err) {
    next(err);
  }
});

export default router;
