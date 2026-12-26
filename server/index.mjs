import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function loadEnvFile(filePath, allowKey = () => true) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    // Skip only when the variable is already set to a non-empty value
    if (!allowKey(key) || (process.env[key] && String(process.env[key]).trim() !== '')) continue;
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1).trim();
    }
    if (value) {
      process.env[key] = value;
    }
  }
}

function normalizeSupabaseUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.origin;
  } catch {
    return trimmed.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  }
}

function createSupabaseClient(url, apiKey) {
  if (!url || !apiKey) return null;
  return createClient(url, apiKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
      },
    },
  });
}

// Load server secrets from server/.env
loadEnvFile(path.join(__dirname, '.env'));
// Only allow reading public Supabase URL/anon key from root .env.local as a fallback for product price lookup
loadEnvFile(path.join(ROOT_DIR, '.env.local'), (key) =>
  key === 'VITE_SUPABASE_URL' || key === 'VITE_SUPABASE_ANON_KEY'
);

const PORT = Number(process.env.PORT || 5000);
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || 'http://localhost:5174,http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const RAZORPAY_KEY_ID = (process.env.RAZORPAY_KEY_ID || '').trim();
const RAZORPAY_KEY_SECRET = (process.env.RAZORPAY_KEY_SECRET || '').trim();
const RAZORPAY_WEBHOOK_SECRET = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();

const SUPABASE_URL = normalizeSupabaseUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL);
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const SUPABASE_READ_KEY = SUPABASE_SERVICE_ROLE_KEY || (process.env.VITE_SUPABASE_ANON_KEY || '').trim();

const RESEND_API_KEY = (process.env.RESEND_API_KEY || '').trim();
const CONTACT_RECEIVER_EMAIL = (process.env.CONTACT_RECEIVER_EMAIL || '').trim();
const CONTACT_FROM_EMAIL =
  (process.env.CONTACT_FROM_EMAIL || '').trim() || 'STYLEHUB Contact <onboarding@resend.dev>';

const supabaseAdmin = createSupabaseClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const supabaseReader = createSupabaseClient(SUPABASE_URL, SUPABASE_READ_KEY);

// Authoritative server-side pricing rules (mirrors src/data/coupons.ts & BagPage.tsx)
const FREE_DELIVERY_THRESHOLD = 999;
const DELIVERY_CHARGE = 79;

const COUPONS = {
  FIRST20: { type: 'percent', value: 20, minOrder: 1499, maxDiscount: 1000 },
  STYLE500: { type: 'flat', value: 500, minOrder: 2999 },
  FESTIVE15: { type: 'percent', value: 15, minOrder: 2499, maxDiscount: 1500 },
  SHIPFREE: { type: 'flat', value: 199, minOrder: 999 },
};

const PAYMENT_METHOD_LABELS = {
  upi: 'UPI (Razorpay)',
  gpay: 'Google Pay (Razorpay)',
  phonepe: 'PhonePe (Razorpay)',
  card: 'Credit / Debit Card (Razorpay)',
  netbanking: 'Net Banking (Razorpay)',
  cod: 'Cash on Delivery (COD)',
};

// In-memory registry mirrors pending/verified orders so signature checks work strictly even before table setup
const orderRegistry = new Map();

function isValidIndianMobile(mobile) {
  return /^[6-9]\d{9}$/.test(String(mobile || '').replace(/\D/g, ''));
}

function isValidIndianPincode(pincode) {
  return /^[1-9]\d{5}$/.test(String(pincode || '').trim());
}

function getEstimatedDeliveryDate(daysAhead = 4) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function generateOrderId() {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SH-${new Date().getFullYear()}-${rand}`;
}

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function computeRazorpaySignature(razorpayOrderId, razorpayPaymentId, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Razorpay-Signature');
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

function readBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function parseAddress(address) {
  if (!address || typeof address !== 'object') {
    return { ok: false, error: 'Shipping address is required.' };
  }
  const fullName = String(address.fullName || '').trim();
  const mobile = String(address.mobile || '').replace(/\D/g, '');
  const pincode = String(address.pincode || '').trim();
  const addressLine = String(address.addressLine || '').trim();
  const locality = String(address.locality || '').trim();
  const city = String(address.city || '').trim();
  const state = String(address.state || '').trim();
  const type = address.type === 'Work' ? 'Work' : 'Home';

  if (!fullName) return { ok: false, error: 'Full name is required.' };
  if (!isValidIndianMobile(mobile)) {
    return { ok: false, error: 'Enter a valid 10-digit Indian mobile number.' };
  }
  if (!isValidIndianPincode(pincode)) {
    return { ok: false, error: 'Enter a valid 6-digit Indian pincode.' };
  }
  if (!addressLine || !locality || !city || !state) {
    return { ok: false, error: 'Complete street, locality, city, and state are required.' };
  }

  return {
    ok: true,
    address: {
      id: String(address.id || `addr-${Date.now()}`),
      fullName,
      mobile,
      pincode,
      addressLine,
      locality,
      city,
      state,
      type,
    },
  };
}

async function computeAuthoritativeOrderTotals(rawItems, couponCode) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, error: 'Your shopping bag is empty.' };
  }

  // Load authoritative prices from Supabase public.product when available
  const dbProductsByName = new Map();
  const dbProductsById = new Map();
  if (supabaseReader) {
    const { data, error } = await supabaseReader
      .from('product')
      .select('id, name, price, stock');
    if (error) {
      console.warn('[payment-server] Could not fetch product prices from Supabase:', error.message);
    } else if (Array.isArray(data)) {
      for (const row of data) {
        if (row.name) dbProductsByName.set(String(row.name).trim().toLowerCase(), row);
        if (row.id !== undefined && row.id !== null) dbProductsById.set(String(row.id), row);
      }
    }
  }

  const normalizedItems = [];
  let totalMrp = 0;
  let sellingSubtotal = 0;

  for (const item of rawItems) {
    const qty = Number(item?.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 10) {
      return { ok: false, error: 'Invalid item quantity (must be between 1 and 10).' };
    }
    const name = String(item?.name || '').trim();
    const dbMatch =
      dbProductsByName.get(name.toLowerCase()) ||
      dbProductsById.get(String(item?.productId || ''));

    const clientPrice = Number(item?.price);
    const unitPrice = dbMatch ? Number(dbMatch.price) : clientPrice;
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return { ok: false, error: `Invalid price for item "${name || item?.productId}".` };
    }

    const clientMrp = Number(item?.mrp);
    const unitMrp = Number.isFinite(clientMrp) && clientMrp >= unitPrice ? clientMrp : unitPrice;

    totalMrp += Math.round(unitMrp) * qty;
    sellingSubtotal += Math.round(unitPrice) * qty;

    normalizedItems.push({
      productId: String(item?.productId || dbMatch?.id || ''),
      name: dbMatch?.name || name || 'STYLEHUB Item',
      brand: String(item?.brand || 'STYLEHUB'),
      image: String(item?.image || ''),
      size: String(item?.size || 'One Size'),
      color: String(item?.color || 'Default'),
      quantity: qty,
      price: Math.round(unitPrice),
      mrp: Math.round(unitMrp),
    });
  }

  const productDiscount = Math.max(0, totalMrp - sellingSubtotal);

  // Strict server-side coupon evaluation
  let appliedCouponCode = null;
  let couponDiscount = 0;
  if (couponCode) {
    const normalizedCode = String(couponCode).trim().toUpperCase();
    const coupon = COUPONS[normalizedCode];
    if (coupon && sellingSubtotal >= coupon.minOrder) {
      const rawDiscount =
        coupon.type === 'percent'
          ? (sellingSubtotal * coupon.value) / 100
          : coupon.value;
      couponDiscount = Math.round(
        coupon.maxDiscount ? Math.min(rawDiscount, coupon.maxDiscount) : rawDiscount
      );
      appliedCouponCode = normalizedCode;
    }
  }

  const afterDiscount = Math.max(0, sellingSubtotal - couponDiscount);
  const deliveryFee =
    afterDiscount === 0 || afterDiscount >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_CHARGE;
  const total = afterDiscount + deliveryFee;

  return {
    ok: true,
    items: normalizedItems,
    breakdown: {
      subtotal: totalMrp,
      discount: productDiscount,
      couponCode: appliedCouponCode,
      couponDiscount,
      deliveryFee,
      total,
      amountPaise: Math.round(total * 100),
    },
  };
}

async function saveOrderToSupabase(order) {
  orderRegistry.set(order.id, order);

  if (!supabaseAdmin) {
    return { saved: false, reason: 'SUPABASE_SERVICE_ROLE_KEY is not configured in server/.env.' };
  }

  const row = {
    id: order.id,
    customer_name: order.address.fullName,
    customer_email: order.customerEmail || null,
    customer_phone: order.address.mobile,
    items: order.items,
    address: order.address,
    payment_method: order.paymentMethod,
    payment_provider: order.paymentProvider,
    payment_status: order.paymentStatus,
    order_status: order.status,
    razorpay_order_id: order.razorpayOrderId || null,
    razorpay_payment_id: order.razorpayPaymentId || null,
    razorpay_signature: order.razorpaySignature || null,
    subtotal: order.subtotal,
    discount: order.discount,
    coupon_code: order.couponCode || null,
    coupon_discount: order.couponDiscount,
    delivery_fee: order.deliveryFee,
    total: order.total,
    currency: 'INR',
    estimated_delivery: order.estimatedDelivery,
    failure_reason: order.failureReason || null,
    paid_at: order.paidAt || null,
  };

  const { error } = await supabaseAdmin.from('orders').upsert(row, { onConflict: 'id' });
  if (error) {
    console.error('[payment-server] Supabase orders upsert failed:', error.message);
    return { saved: false, reason: error.message };
  }
  return { saved: true };
}

async function getOrderById(orderId) {
  if (orderRegistry.has(orderId)) return orderRegistry.get(orderId);
  if (!supabaseAdmin) return null;

  const { data, error } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();

  if (error || !data) return null;

  const order = {
    id: data.id,
    date: String(data.created_at || new Date().toISOString()).slice(0, 10),
    status: data.order_status,
    paymentStatus: data.payment_status,
    paymentProvider: data.payment_provider,
    paymentMethod: data.payment_method,
    razorpayOrderId: data.razorpay_order_id || undefined,
    razorpayPaymentId: data.razorpay_payment_id || undefined,
    razorpaySignature: data.razorpay_signature || undefined,
    customerEmail: data.customer_email || undefined,
    items: data.items || [],
    address: data.address || {},
    subtotal: Number(data.subtotal || 0),
    discount: Number(data.discount || 0),
    couponCode: data.coupon_code || null,
    couponDiscount: Number(data.coupon_discount || 0),
    deliveryFee: Number(data.delivery_fee || 0),
    total: Number(data.total || 0),
    estimatedDelivery: data.estimated_delivery || getEstimatedDeliveryDate(4),
    failureReason: data.failure_reason || undefined,
    paidAt: data.paid_at || undefined,
  };
  orderRegistry.set(order.id, order);
  return order;
}

async function createRazorpayRemoteOrder({ amountPaise, receipt, notes }) {
  const safeAmount = Math.round(Number(amountPaise));
  if (!Number.isInteger(safeAmount) || safeAmount < 100) {
    const err = new Error('Razorpay order amount must be an integer of at least 100 paise (₹1).');
    err.statusCode = 400;
    err.code = 'INVALID_AMOUNT';
    throw err;
  }

  const keyMode = RAZORPAY_KEY_ID.startsWith('rzp_live_') ? 'live' : 'test';
  const safeReceipt = String(receipt || '').slice(0, 40);
  const payload = {
    amount: safeAmount,
    currency: 'INR',
    receipt: safeReceipt,
    notes: notes && typeof notes === 'object' ? notes : undefined,
  };

  const authHeader =
    'Basic ' + Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const rzpErr = data?.error || {};
    const code = rzpErr.code || 'RAZORPAY_API_ERROR';
    const desc =
      rzpErr.description ||
      rzpErr.code ||
      `Razorpay API error (HTTP ${response.status})`;

    // Structured redacted diagnostics (never logs Key ID, Secret, or Authorization header)
    console.error('[payment-server] Razorpay /v1/orders failed:', {
      httpStatus: response.status,
      keyMode,
      receipt: safeReceipt,
      amountPaise: safeAmount,
      code,
      description: desc,
      reason: rzpErr.reason || 'NA',
      source: rzpErr.source || 'NA',
      step: rzpErr.step || 'NA',
      field: rzpErr.field || null,
      requestId:
        response.headers.get('x-request-id') ||
        response.headers.get('razorpay-request-id') ||
        null,
    });

    const err = new Error(
      desc === 'Access Denied'
        ? 'Razorpay API returned "Access Denied" (HTTP 400). This is a Razorpay account/API-key access restriction (not a code or payload error). Check Test Mode Account Activation, API Key status/permissions, or IP allowlisting in Razorpay Dashboard, or contact Razorpay Support.'
        : `Razorpay error: ${desc}`
    );
    err.statusCode = 502;
    err.code = code;
    err.source = 'razorpay';
    err.upstreamStatus = response.status;
    throw err;
  }
  return data;
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const reqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname =
    reqUrl.pathname.length > 1 ? reqUrl.pathname.replace(/\/+$/, '') : reqUrl.pathname;

  try {
    // Health & configuration status (booleans only — never expose keys/secrets!)
    if (req.method === 'GET' && pathname === '/api/health') {
      const razorpayConfigured = Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET);
      return sendJson(res, 200, {
        ok: true,
        razorpayConfigured,
        mode: RAZORPAY_KEY_ID.startsWith('rzp_live_') ? 'live' : 'test',
        supabaseOrdersConfigured: Boolean(supabaseAdmin),
        webhookConfigured: Boolean(RAZORPAY_WEBHOOK_SECRET),
        emailConfigured: Boolean(RESEND_API_KEY && CONTACT_RECEIVER_EMAIL),
      });
    }

    // Return clear 405 if a POST-only endpoint is opened with GET/other method
    if (
      req.method !== 'POST' &&
      [
        '/api/payments/create-order',
        '/api/payments/verify',
        '/api/payments/status',
        '/api/orders/cod',
        '/api/payments/webhook',
        '/api/pos/razorpay/create-order',
        '/api/pos/razorpay/verify',
        '/api/contact',
      ].includes(pathname)
    ) {
      res.setHeader('Allow', 'POST, OPTIONS');
      return sendJson(res, 405, {
        error: `Method ${req.method} not allowed on ${pathname}. Use POST.`,
      });
    }

    // Create Razorpay order + store pending order in Supabase
    if (req.method === 'POST' && pathname === '/api/payments/create-order') {
      if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
        return sendJson(res, 503, {
          error:
            'Razorpay Test API keys are not configured on the backend. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to server/.env and restart npm run server.',
          code: 'RAZORPAY_NOT_CONFIGURED',
        });
      }

      const raw = await readBody(req);
      const body = JSON.parse(raw || '{}');

      const paymentOption = String(body.paymentOption || 'upi').toLowerCase();
      if (!['upi', 'gpay', 'phonepe', 'card', 'netbanking'].includes(paymentOption)) {
        return sendJson(res, 400, { error: 'Unsupported online payment method.' });
      }

      const addrCheck = parseAddress(body.address);
      if (!addrCheck.ok) {
        return sendJson(res, 400, { error: addrCheck.error });
      }

      const totalsCheck = await computeAuthoritativeOrderTotals(body.items, body.couponCode);
      if (!totalsCheck.ok) {
        return sendJson(res, 400, { error: totalsCheck.error });
      }

      const orderId = generateOrderId();
      const estimatedDelivery = getEstimatedDeliveryDate(4);
      const { items, breakdown } = totalsCheck;

      const rzpOrder = await createRazorpayRemoteOrder({
        amountPaise: breakdown.amountPaise,
        receipt: orderId,
        notes: {
          orderId,
          paymentOption,
          customerName: addrCheck.address.fullName,
        },
      });

      const orderRecord = {
        id: orderId,
        date: new Date().toISOString().slice(0, 10),
        status: 'Pending Payment',
        paymentStatus: 'pending',
        paymentProvider: 'razorpay',
        paymentMethod: PAYMENT_METHOD_LABELS[paymentOption],
        razorpayOrderId: rzpOrder.id,
        customerEmail: body.customerEmail ? String(body.customerEmail).trim() : undefined,
        items,
        address: addrCheck.address,
        subtotal: breakdown.subtotal,
        discount: breakdown.discount,
        couponCode: breakdown.couponCode,
        couponDiscount: breakdown.couponDiscount,
        deliveryFee: breakdown.deliveryFee,
        total: breakdown.total,
        estimatedDelivery,
      };

      const persist = await saveOrderToSupabase(orderRecord);

      return sendJson(res, 201, {
        orderId,
        razorpayOrderId: rzpOrder.id,
        amountPaise: rzpOrder.amount,
        currency: rzpOrder.currency || 'INR',
        keyId: RAZORPAY_KEY_ID, // Public key ID only — NEVER secret!
        mode: RAZORPAY_KEY_ID.startsWith('rzp_live_') ? 'live' : 'test',
        paymentOption,
        paymentMethodLabel: orderRecord.paymentMethod,
        estimatedDelivery,
        breakdown,
        supabaseSaved: persist.saved,
        supabaseWarning: persist.saved ? undefined : persist.reason,
      });
    }

    // Verify Razorpay payment signature strictly on backend
    if (req.method === 'POST' && pathname === '/api/payments/verify') {
      if (!RAZORPAY_KEY_SECRET) {
        return sendJson(res, 503, {
          error: 'Razorpay backend secret is not configured.',
          code: 'RAZORPAY_NOT_CONFIGURED',
        });
      }

      const raw = await readBody(req);
      const body = JSON.parse(raw || '{}');
      const orderId = String(body.orderId || '').trim();
      const razorpayOrderId = String(body.razorpay_order_id || '').trim();
      const razorpayPaymentId = String(body.razorpay_payment_id || '').trim();
      const razorpaySignature = String(body.razorpay_signature || '').trim();

      if (!orderId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        return sendJson(res, 400, {
          verified: false,
          error: 'Missing required Razorpay verification fields.',
        });
      }

      const order = await getOrderById(orderId);
      if (!order) {
        return sendJson(res, 404, {
          verified: false,
          error: 'Order not found on server.',
        });
      }

      if (order.razorpayOrderId && order.razorpayOrderId !== razorpayOrderId) {
        return sendJson(res, 400, {
          verified: false,
          error: 'Razorpay order ID mismatch.',
        });
      }

      // Idempotency: if already verified with the same payment ID, return success
      if (order.paymentStatus === 'paid' && order.razorpayPaymentId === razorpayPaymentId) {
        return sendJson(res, 200, { verified: true, order });
      }

      const expectedSignature = computeRazorpaySignature(
        razorpayOrderId,
        razorpayPaymentId,
        RAZORPAY_KEY_SECRET
      );

      const isValid = safeEqualHex(expectedSignature, razorpaySignature);
      if (!isValid) {
        const failedOrder = {
          ...order,
          paymentStatus: 'failed',
          status: 'Pending Payment',
          failureReason: 'Payment signature verification failed.',
        };
        await saveOrderToSupabase(failedOrder);
        return sendJson(res, 400, {
          verified: false,
          error: 'Invalid payment signature. Order was NOT marked as paid.',
        });
      }

      const paidOrder = {
        ...order,
        paymentStatus: 'paid',
        status: 'Confirmed',
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
        paidAt: new Date().toISOString(),
        failureReason: undefined,
      };
      const persist = await saveOrderToSupabase(paidOrder);

      // Expose safe order fields (omit raw signature from response)
      const { razorpaySignature: _sig, ...safeOrder } = paidOrder;
      return sendJson(res, 200, {
        verified: true,
        order: safeOrder,
        supabaseSaved: persist.saved,
        supabaseWarning: persist.saved ? undefined : persist.reason,
      });
    }

    // Record failure or cancellation only (never allows marking paid from client!)
    if (req.method === 'POST' && pathname === '/api/payments/status') {
      const raw = await readBody(req);
      const body = JSON.parse(raw || '{}');
      const orderId = String(body.orderId || '').trim();
      const nextStatus = String(body.status || '').trim().toLowerCase();
      const reason = String(body.reason || '').trim().slice(0, 240);

      if (!orderId || (nextStatus !== 'failed' && nextStatus !== 'cancelled')) {
        return sendJson(res, 400, {
          error: 'Invalid status update. Only failed or cancelled states are accepted.',
        });
      }

      const order = await getOrderById(orderId);
      if (!order) {
        return sendJson(res, 404, { error: 'Order not found.' });
      }

      // Never downgrade an already verified paid order
      if (order.paymentStatus === 'paid') {
        return sendJson(res, 409, { error: 'Order is already paid.' });
      }

      const updatedOrder = {
        ...order,
        paymentStatus: nextStatus,
        status: nextStatus === 'cancelled' ? 'Cancelled' : 'Pending Payment',
        failureReason:
          reason ||
          (nextStatus === 'cancelled'
            ? 'Payment cancelled by customer.'
            : 'Payment failed during checkout.'),
      };
      const persist = await saveOrderToSupabase(updatedOrder);
      return sendJson(res, 200, {
        ok: true,
        paymentStatus: updatedOrder.paymentStatus,
        supabaseSaved: persist.saved,
      });
    }

    // Create Cash on Delivery (COD) order
    if (req.method === 'POST' && pathname === '/api/orders/cod') {
      const raw = await readBody(req);
      const body = JSON.parse(raw || '{}');

      const addrCheck = parseAddress(body.address);
      if (!addrCheck.ok) {
        return sendJson(res, 400, { error: addrCheck.error });
      }

      const totalsCheck = await computeAuthoritativeOrderTotals(body.items, body.couponCode);
      if (!totalsCheck.ok) {
        return sendJson(res, 400, { error: totalsCheck.error });
      }

      const orderId = generateOrderId();
      const estimatedDelivery = getEstimatedDeliveryDate(4);
      const { items, breakdown } = totalsCheck;

      const codOrder = {
        id: orderId,
        date: new Date().toISOString().slice(0, 10),
        status: 'Confirmed',
        paymentStatus: 'cod_pending',
        paymentProvider: 'cod',
        paymentMethod: PAYMENT_METHOD_LABELS.cod,
        customerEmail: body.customerEmail ? String(body.customerEmail).trim() : undefined,
        items,
        address: addrCheck.address,
        subtotal: breakdown.subtotal,
        discount: breakdown.discount,
        couponCode: breakdown.couponCode,
        couponDiscount: breakdown.couponDiscount,
        deliveryFee: breakdown.deliveryFee,
        total: breakdown.total,
        estimatedDelivery,
      };

      const persist = await saveOrderToSupabase(codOrder);
      return sendJson(res, 201, {
        ok: true,
        order: codOrder,
        supabaseSaved: persist.saved,
        supabaseWarning: persist.saved ? undefined : persist.reason,
      });
    }

    // Razorpay Webhook (optional, verifies X-Razorpay-Signature against raw payload)
    if (req.method === 'POST' && pathname === '/api/payments/webhook') {
      if (!RAZORPAY_WEBHOOK_SECRET) {
        return sendJson(res, 503, { error: 'Webhook secret not configured.' });
      }
      const raw = await readBody(req);
      const receivedSig = String(req.headers['x-razorpay-signature'] || '');
      const expectedSig = crypto
        .createHmac('sha256', RAZORPAY_WEBHOOK_SECRET)
        .update(raw)
        .digest('hex');

      if (!safeEqualHex(expectedSig, receivedSig)) {
        return sendJson(res, 400, { error: 'Invalid webhook signature.' });
      }

      const event = JSON.parse(raw || '{}');
      const paymentEntity = event?.payload?.payment?.entity;
      const orderId = paymentEntity?.notes?.orderId;

      if (orderId) {
        const order = await getOrderById(orderId);
        if (order) {
          if (event.event === 'payment.captured' && order.paymentStatus !== 'paid') {
            await saveOrderToSupabase({
              ...order,
              paymentStatus: 'paid',
              status: 'Confirmed',
              razorpayPaymentId: paymentEntity.id,
              paidAt: new Date().toISOString(),
            });
          } else if (event.event === 'payment.failed' && order.paymentStatus === 'pending') {
            await saveOrderToSupabase({
              ...order,
              paymentStatus: 'failed',
              failureReason: paymentEntity.error_description || 'Payment failed (webhook).',
            });
          }
        }
      }

      return sendJson(res, 200, { received: true });
    }

    // ===================== THERMAL POS BILLING API =====================
    // List & search POS bills
    if (req.method === 'GET' && pathname === '/api/pos/bills') {
      const q = (reqUrl.searchParams.get('q') || '').trim().toLowerCase();
      const dateFilter = (reqUrl.searchParams.get('date') || '').trim();

      let bills = [];
      let supabaseConnected = false;
      let supabaseWarning;

      if (supabaseAdmin) {
        const { data, error } = await supabaseAdmin
          .from('pos_bills')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(200);

        if (error) {
          supabaseWarning = error.message;
        } else if (Array.isArray(data)) {
          supabaseConnected = true;
          bills = data.map(mapDbPosBillRow);
        }
      } else {
        supabaseWarning = 'SUPABASE_SERVICE_ROLE_KEY is not configured in server/.env.';
      }

      // Merge any in-memory bills not yet present in Supabase
      const seen = new Set(bills.map((b) => b.billNumber));
      for (const localBill of posBillRegistry.values()) {
        if (!seen.has(localBill.billNumber)) bills.unshift(localBill);
      }

      bills.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      if (q) {
        bills = bills.filter(
          (b) =>
            b.billNumber.toLowerCase().includes(q) ||
            (b.customerName || '').toLowerCase().includes(q) ||
            (b.customerPhone || '').toLowerCase().includes(q)
        );
      }
      if (dateFilter) {
        bills = bills.filter((b) => String(b.createdAt).slice(0, 10) === dateFilter);
      }

      return sendJson(res, 200, {
        bills,
        supabaseConnected,
        supabaseWarning,
      });
    }

    // Create completed POS bill (Cash / UPI / Card) with duplicate prevention & stock decrement
    if (req.method === 'POST' && pathname === '/api/pos/bills') {
      const raw = await readBody(req);
      const body = JSON.parse(raw || '{}');

      const idempotencyKey = String(body.idempotencyKey || '').trim();
      if (!idempotencyKey) {
        return sendJson(res, 400, { error: 'Missing idempotencyKey for duplicate prevention.' });
      }

      // Check for duplicate bill creation
      const existingBill = await findPosBillByIdempotencyKey(idempotencyKey);
      if (existingBill) {
        return sendJson(res, 200, {
          ok: true,
          duplicate: true,
          bill: existingBill,
          supabaseSaved: true,
        });
      }

      const paymentMethod = String(body.paymentMethod || '').trim();
      const allowedDirectMethods = ['Cash at Counter', 'Cash', 'UPI Manual', 'Card Demo', 'UPI', 'Card'];
      if (!allowedDirectMethods.includes(paymentMethod)) {
        return sendJson(res, 400, {
          error:
            'Use Cash at Counter, UPI Manual, or Card Demo here. Razorpay payments must use /api/pos/razorpay/create-order.',
        });
      }

      const calc = await computeAuthoritativePosBill(body);
      if (!calc.ok) {
        return sendJson(res, 400, { error: calc.error });
      }

      const isCashMethod = paymentMethod === 'Cash at Counter' || paymentMethod === 'Cash';
      const isDemo = paymentMethod === 'UPI Manual' || paymentMethod === 'Card Demo';
      let amountReceived = null;
      let balanceAmount = null;

      // Cash at Counter validation: amount received must cover Grand Total
      if (isCashMethod) {
        const received = Number(body.amountReceived);
        if (!Number.isFinite(received) || received < calc.totals.grandTotal) {
          return sendJson(res, 400, {
            error: `Cash received at counter must be at least ₹${calc.totals.grandTotal}.`,
          });
        }
        amountReceived = round2(received);
        balanceAmount = round2(received - calc.totals.grandTotal);
      }

      // Card Demo failure simulation: record NO paid bill and deduct NO stock
      if (paymentMethod === 'Card Demo' && body.simulateCardResult === 'failed') {
        const failedBill = {
          id: crypto.randomUUID(),
          billNumber: generatePosBillNumber(),
          customerName: String(body.customerName || 'Walk-in Customer').trim() || 'Walk-in Customer',
          customerPhone: body.customerPhone
            ? String(body.customerPhone).replace(/\D/g, '').slice(0, 10)
            : undefined,
          items: calc.items,
          ...calc.totals,
          overallDiscountType: calc.overallDiscountType,
          overallDiscountValue: calc.overallDiscountValue,
          gstRate: calc.gstRate,
          gstMode: calc.gstMode,
          paymentMethod,
          paymentStatus: 'failed',
          isDemo: true,
          paperWidth: body.paperWidth === '58mm' ? '58mm' : '80mm',
          stockDeducted: false,
          createdBy: body.createdBy ? String(body.createdBy).trim() : 'Admin POS',
          notes: 'DEMO simulated card payment declined. Stock was not deducted.',
          createdAt: new Date().toISOString(),
        };
        await savePosBillToSupabase(failedBill);
        return sendJson(res, 402, {
          ok: false,
          error: 'DEMO Card payment declined (simulated). No stock was deducted.',
          bill: failedBill,
        });
      }

      const billNumber = generatePosBillNumber();
      const nowIso = new Date().toISOString();
      const bill = {
        id: crypto.randomUUID(),
        billNumber,
        idempotencyKey,
        customerName: String(body.customerName || 'Walk-in Customer').trim() || 'Walk-in Customer',
        customerPhone: body.customerPhone ? String(body.customerPhone).replace(/\D/g, '').slice(0, 10) : undefined,
        items: calc.items,
        ...calc.totals,
        overallDiscountType: calc.overallDiscountType,
        overallDiscountValue: calc.overallDiscountValue,
        gstRate: calc.gstRate,
        gstMode: calc.gstMode,
        paymentMethod,
        paymentStatus: 'paid',
        isDemo,
        amountReceived: amountReceived ?? undefined,
        balanceAmount: balanceAmount ?? undefined,
        paperWidth: body.paperWidth === '58mm' ? '58mm' : '80mm',
        stockDeducted: false,
        createdBy: body.createdBy ? String(body.createdBy).trim() : 'Admin POS',
        notes: body.notes
          ? String(body.notes).trim().slice(0, 300)
          : isDemo
            ? `DEMO mode ${paymentMethod} payment confirmed.`
            : undefined,
        paidAt: nowIso,
        createdAt: nowIso,
      };

      // Reduce stock strictly AFTER payment is confirmed paid
      const stockResult = await deductSupabaseProductStock(calc.stockAdjustments);
      bill.stockDeducted = stockResult.deducted;
      const persist = await savePosBillToSupabase(bill);

      return sendJson(res, 201, {
        ok: true,
        bill,
        stockUpdated: stockResult.deducted,
        stockUpdates: stockResult.updates,
        stockWarning: stockResult.warning,
        supabaseSaved: persist.saved,
        supabaseWarning: persist.saved ? undefined : persist.reason,
      });
    }

    // Create pending Razorpay POS bill order (does NOT reduce stock yet)
    if (req.method === 'POST' && pathname === '/api/pos/razorpay/create-order') {
      if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
        return sendJson(res, 503, {
          error: 'Razorpay Test API keys are not configured in server/.env.',
          code: 'RAZORPAY_NOT_CONFIGURED',
        });
      }

      const raw = await readBody(req);
      const body = JSON.parse(raw || '{}');
      const idempotencyKey = String(body.idempotencyKey || '').trim();
      if (!idempotencyKey) {
        return sendJson(res, 400, { error: 'Missing idempotencyKey.' });
      }

      const calc = await computeAuthoritativePosBill(body);
      if (!calc.ok) {
        return sendJson(res, 400, { error: calc.error });
      }

      const billNumber = generatePosBillNumber();
      const amountPaise = Math.round(calc.totals.grandTotal * 100);
      if (amountPaise < 100) {
        return sendJson(res, 400, { error: 'Razorpay minimum payable amount is ₹1.' });
      }

      const rzpOrder = await createRazorpayRemoteOrder({
        amountPaise,
        receipt: billNumber,
        notes: { channel: 'POS', billNumber },
      });

      const bill = {
        id: crypto.randomUUID(),
        billNumber,
        idempotencyKey,
        customerName: String(body.customerName || 'Walk-in Customer').trim() || 'Walk-in Customer',
        customerPhone: body.customerPhone ? String(body.customerPhone).replace(/\D/g, '').slice(0, 10) : undefined,
        items: calc.items,
        ...calc.totals,
        overallDiscountType: calc.overallDiscountType,
        overallDiscountValue: calc.overallDiscountValue,
        gstRate: calc.gstRate,
        gstMode: calc.gstMode,
        paymentMethod: 'Razorpay',
        paymentStatus: 'pending',
        razorpayOrderId: rzpOrder.id,
        paperWidth: body.paperWidth === '58mm' ? '58mm' : '80mm',
        stockDeducted: false,
        createdBy: body.createdBy ? String(body.createdBy).trim() : 'Admin POS',
        createdAt: new Date().toISOString(),
        _stockAdjustments: calc.stockAdjustments,
      };

      const persist = await savePosBillToSupabase(bill);

      return sendJson(res, 201, {
        billId: bill.id,
        billNumber,
        razorpayOrderId: rzpOrder.id,
        amountPaise: rzpOrder.amount,
        currency: rzpOrder.currency || 'INR',
        keyId: RAZORPAY_KEY_ID,
        mode: RAZORPAY_KEY_ID.startsWith('rzp_live_') ? 'live' : 'test',
        supabaseSaved: persist.saved,
        supabaseWarning: persist.saved ? undefined : persist.reason,
      });
    }

    // Verify Razorpay POS signature, mark paid, and ONLY THEN deduct stock
    if (req.method === 'POST' && pathname === '/api/pos/razorpay/verify') {
      if (!RAZORPAY_KEY_SECRET) {
        return sendJson(res, 503, { error: 'Razorpay secret is not configured.' });
      }
      const raw = await readBody(req);
      const body = JSON.parse(raw || '{}');
      const billNumber = String(body.billNumber || '').trim();
      const razorpayOrderId = String(body.razorpay_order_id || '').trim();
      const razorpayPaymentId = String(body.razorpay_payment_id || '').trim();
      const razorpaySignature = String(body.razorpay_signature || '').trim();

      if (!billNumber || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        return sendJson(res, 400, { verified: false, error: 'Missing Razorpay verification fields.' });
      }

      const bill = posBillRegistry.get(billNumber);
      if (!bill) {
        return sendJson(res, 404, { verified: false, error: 'POS bill not found.' });
      }
      if (bill.razorpayOrderId !== razorpayOrderId) {
        return sendJson(res, 400, { verified: false, error: 'Razorpay order ID mismatch.' });
      }
      if (bill.paymentStatus === 'paid' && bill.razorpayPaymentId === razorpayPaymentId) {
        const { _stockAdjustments: _a, ...safe } = bill;
        return sendJson(res, 200, { verified: true, bill: safe, duplicate: true });
      }

      const expected = computeRazorpaySignature(razorpayOrderId, razorpayPaymentId, RAZORPAY_KEY_SECRET);
      if (!safeEqualHex(expected, razorpaySignature)) {
        bill.paymentStatus = 'failed';
        await savePosBillToSupabase(bill);
        return sendJson(res, 400, { verified: false, error: 'Invalid payment signature. Stock was NOT deducted.' });
      }

      const stockResult = bill.stockDeducted
        ? { deducted: true, updates: [] }
        : await deductSupabaseProductStock(bill._stockAdjustments || []);

      bill.paymentStatus = 'paid';
      bill.razorpayPaymentId = razorpayPaymentId;
      bill.paidAt = new Date().toISOString();
      bill.stockDeducted = stockResult.deducted;
      const persist = await savePosBillToSupabase(bill);
      const { _stockAdjustments: _a, ...safeBill } = bill;

      return sendJson(res, 200, {
        verified: true,
        bill: safeBill,
        stockUpdated: stockResult.deducted,
        stockUpdates: stockResult.updates,
        stockWarning: stockResult.warning,
        supabaseSaved: persist.saved,
        supabaseWarning: persist.saved ? undefined : persist.reason,
      });
    }

    // ===================== CONTACT US EMAIL API (RESEND) =====================
    if (req.method === 'POST' && pathname === '/api/contact') {
      if (!RESEND_API_KEY || !CONTACT_RECEIVER_EMAIL) {
        return sendJson(res, 503, {
          ok: false,
          code: 'EMAIL_NOT_CONFIGURED',
          error:
            'Email delivery is not configured yet. Add RESEND_API_KEY and CONTACT_RECEIVER_EMAIL to server/.env and restart npm run server.',
        });
      }

      const raw = await readBody(req, 64 * 1024);
      let body;
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        return sendJson(res, 400, { ok: false, error: 'Invalid JSON request body.' });
      }

      const validated = validateContactPayload(body);
      if (!validated.ok) {
        return sendJson(res, 400, { ok: false, error: validated.error });
      }

      const { name, email, subject, message } = validated.data;
      const idempotencyKey =
        String(body?.idempotencyKey || '').trim().slice(0, 128) ||
        crypto
          .createHash('sha256')
          .update(`${email.toLowerCase()}|${subject}|${message}`)
          .digest('hex');

      // Duplicate submission protection (prevents double-send within 10 minutes)
      pruneContactCache();
      const existing = contactSubmissionCache.get(idempotencyKey);
      if (existing) {
        return sendJson(res, 200, {
          ok: true,
          duplicate: true,
          id: existing.id,
          message: 'Your message was already received and sent.',
        });
      }

      const sendResult = await sendContactEmailViaResend({
        name,
        email,
        subject,
        message,
        idempotencyKey,
      });

      if (!sendResult.ok) {
        return sendJson(res, 502, {
          ok: false,
          code: sendResult.code,
          error: sendResult.error,
        });
      }

      contactSubmissionCache.set(idempotencyKey, {
        id: sendResult.id,
        createdAt: Date.now(),
      });

      return sendJson(res, 200, {
        ok: true,
        id: sendResult.id,
        message: 'Message sent successfully!',
      });
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    const statusCode = Number(err?.statusCode) || 500;
    console.error('[payment-server] Request error:', err?.code || 'INTERNAL', '-', err?.message || err);
    return sendJson(res, statusCode, {
      error: err instanceof Error ? err.message : 'Internal server error.',
      code: err?.code,
      source: err?.source,
    });
  }
});

// Export helper for tests if imported, otherwise start HTTP listener
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  server.listen(PORT, () => {
    console.log(`STYLEHUB Payment API running on http://localhost:${PORT}`);
    console.log(
      `  Razorpay keys: ${RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET ? `configured (${RAZORPAY_KEY_ID.startsWith('rzp_live_') ? 'LIVE' : 'TEST'} mode)` : 'NOT configured (copy server/.env.example to server/.env)'}`
    );
    console.log(
      `  Supabase URL: ${SUPABASE_URL || 'NOT configured'}`
    );
    console.log(
      `  Supabase orders persistence: ${supabaseAdmin ? 'configured (service key loaded)' : 'NOT configured (set SUPABASE_SERVICE_ROLE_KEY in server/.env)'}`
    );
    console.log(
      `  Contact email (Resend): ${RESEND_API_KEY && CONTACT_RECEIVER_EMAIL ? 'configured' : 'NOT configured (set RESEND_API_KEY & CONTACT_RECEIVER_EMAIL in server/.env)'}`
    );
  });
}

// ===================== POS BILLING HELPERS =====================
const posBillRegistry = new Map();
const posIdempotencyIndex = new Map();

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function generatePosBillNumber() {
  const d = new Date();
  const y = d.getFullYear().toString().slice(-2);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `SHPOS-${y}${m}${day}-${rand}`;
}

function mapDbPosBillRow(row) {
  return {
    id: String(row.id),
    billNumber: row.bill_number,
    idempotencyKey: row.idempotency_key || undefined,
    customerName: row.customer_name || 'Walk-in Customer',
    customerPhone: row.customer_phone || undefined,
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal || 0),
    itemDiscountTotal: Number(row.item_discount_total || 0),
    overallDiscountType: row.overall_discount_type === 'percent' ? 'percent' : 'flat',
    overallDiscountValue: Number(row.overall_discount_value || 0),
    overallDiscountAmount: Number(row.overall_discount_amount || 0),
    totalDiscount: Number(row.total_discount || 0),
    taxableAmount: Number(row.taxable_amount || 0),
    gstRate: Number(row.gst_rate || 0),
    gstMode: row.gst_mode === 'inclusive' ? 'inclusive' : 'exclusive',
    gstAmount: Number(row.gst_amount || 0),
    roundOff: Number(row.round_off || 0),
    grandTotal: Number(row.grand_total || 0),
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    isDemo: Boolean(row.is_demo),
    amountReceived: row.amount_received !== null && row.amount_received !== undefined ? Number(row.amount_received) : undefined,
    balanceAmount: row.balance_amount !== null && row.balance_amount !== undefined ? Number(row.balance_amount) : undefined,
    razorpayOrderId: row.razorpay_order_id || undefined,
    razorpayPaymentId: row.razorpay_payment_id || undefined,
    paperWidth: row.paper_width === '58mm' ? '58mm' : '80mm',
    stockDeducted: Boolean(row.stock_deducted),
    createdBy: row.created_by || undefined,
    notes: row.notes || undefined,
    paidAt: row.paid_at || undefined,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

async function findPosBillByIdempotencyKey(key) {
  if (posIdempotencyIndex.has(key)) {
    const num = posIdempotencyIndex.get(key);
    return posBillRegistry.get(num) || null;
  }
  if (!supabaseAdmin) return null;
  const { data, error } = await supabaseAdmin
    .from('pos_bills')
    .select('*')
    .eq('idempotency_key', key)
    .maybeSingle();
  if (error || !data) return null;
  const mapped = mapDbPosBillRow(data);
  posBillRegistry.set(mapped.billNumber, mapped);
  posIdempotencyIndex.set(key, mapped.billNumber);
  return mapped;
}

async function computeAuthoritativePosBill(body) {
  const rawItems = body?.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, error: 'Billing cart cannot be empty.' };
  }

  const dbByName = new Map();
  const dbById = new Map();
  if (supabaseReader) {
    const { data, error } = await supabaseReader
      .from('product')
      .select('id, name, price, stock, category');
    if (!error && Array.isArray(data)) {
      for (const row of data) {
        if (row.name) dbByName.set(String(row.name).trim().toLowerCase(), row);
        if (row.id !== undefined && row.id !== null) dbById.set(String(row.id), row);
      }
    }
  }

  const requestedByDbId = new Map();
  const normalizedItems = [];
  let subtotal = 0;
  let itemDiscountTotal = 0;

  for (const item of rawItems) {
    const qty = Number(item?.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
      return { ok: false, error: 'Invalid item quantity (must be an integer 1–100).' };
    }

    const name = String(item?.name || '').trim();
    const dbMatch =
      dbByName.get(name.toLowerCase()) || dbById.get(String(item?.productId || ''));

    const unitPrice = dbMatch ? Number(dbMatch.price) : Number(item?.unitPrice);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return { ok: false, error: `Invalid unit price for "${name}".` };
    }

    // Track combined requested quantity per DB product to prevent overselling across sizes
    if (dbMatch) {
      const prev = requestedByDbId.get(dbMatch.id) || {
        dbId: dbMatch.id,
        name: dbMatch.name,
        stock: Number(dbMatch.stock ?? 0),
        qty: 0,
      };
      prev.qty += qty;
      requestedByDbId.set(dbMatch.id, prev);
    }

    const lineSubtotal = round2(unitPrice * qty);
    const discountType = item?.discountType === 'percent' ? 'percent' : 'flat';
    const rawDiscVal = Math.max(0, Number(item?.discountValue) || 0);
    const discountAmount =
      discountType === 'percent'
        ? round2((lineSubtotal * Math.min(100, rawDiscVal)) / 100)
        : round2(Math.min(lineSubtotal, rawDiscVal));
    const lineTotal = round2(Math.max(0, lineSubtotal - discountAmount));

    subtotal = round2(subtotal + lineSubtotal);
    itemDiscountTotal = round2(itemDiscountTotal + discountAmount);

    normalizedItems.push({
      productId: String(dbMatch?.id ?? item?.productId ?? ''),
      name: dbMatch?.name || name,
      brand: String(item?.brand || 'STYLEHUB'),
      category: String(dbMatch?.category || item?.category || ''),
      sku: String(item?.sku || ''),
      size: String(item?.size || 'One Size'),
      quantity: qty,
      unitPrice: round2(unitPrice),
      lineSubtotal,
      discountType,
      discountValue: rawDiscVal,
      discountAmount,
      lineTotal,
    });
  }

  // Strictly enforce live stock availability before billing
  for (const req of requestedByDbId.values()) {
    if (req.stock < req.qty) {
      return {
        ok: false,
        error: `Insufficient stock for "${req.name}" (available: ${req.stock}, requested: ${req.qty}).`,
      };
    }
  }

  const afterItemDiscounts = round2(Math.max(0, subtotal - itemDiscountTotal));
  const overallDiscountType = body?.overallDiscountType === 'percent' ? 'percent' : 'flat';
  const overallDiscountValue = Math.max(0, Number(body?.overallDiscountValue) || 0);
  const overallDiscountAmount =
    overallDiscountType === 'percent'
      ? round2((afterItemDiscounts * Math.min(100, overallDiscountValue)) / 100)
      : round2(Math.min(afterItemDiscounts, overallDiscountValue));

  const totalDiscount = round2(itemDiscountTotal + overallDiscountAmount);
  const netAfterDiscount = round2(Math.max(0, afterItemDiscounts - overallDiscountAmount));

  const gstRate = Math.min(28, Math.max(0, Number(body?.gstRate ?? 12)));
  const gstMode = body?.gstMode === 'inclusive' ? 'inclusive' : 'exclusive';

  let taxableAmount = netAfterDiscount;
  let gstAmount = 0;
  let rawTotal = netAfterDiscount;

  if (gstRate > 0 && netAfterDiscount > 0) {
    if (gstMode === 'inclusive') {
      taxableAmount = round2(netAfterDiscount / (1 + gstRate / 100));
      gstAmount = round2(netAfterDiscount - taxableAmount);
      rawTotal = netAfterDiscount;
    } else {
      taxableAmount = netAfterDiscount;
      gstAmount = round2((taxableAmount * gstRate) / 100);
      rawTotal = round2(taxableAmount + gstAmount);
    }
  }

  const grandTotal = Math.round(rawTotal);
  const roundOff = round2(grandTotal - rawTotal);

  return {
    ok: true,
    items: normalizedItems,
    overallDiscountType,
    overallDiscountValue,
    gstRate,
    gstMode,
    stockAdjustments: Array.from(requestedByDbId.values()),
    totals: {
      subtotal,
      itemDiscountTotal,
      overallDiscountAmount,
      totalDiscount,
      taxableAmount,
      gstAmount,
      roundOff,
      grandTotal,
    },
  };
}

async function deductSupabaseProductStock(adjustments) {
  if (!supabaseAdmin || !Array.isArray(adjustments) || adjustments.length === 0) {
    return { deducted: false, updates: [], warning: !supabaseAdmin ? 'Service key not configured.' : undefined };
  }

  const updates = [];
  for (const adj of adjustments) {
    const targetStock = Math.max(0, adj.stock - adj.qty);
    // Prefer atomic SQL RPC when migration has been applied
    const rpcRes = await supabaseAdmin.rpc('decrement_product_stock', {
      p_product_id: adj.dbId,
      p_qty: adj.qty,
    });

    if (!rpcRes.error) {
      updates.push({ id: adj.dbId, name: adj.name, newStock: Number(rpcRes.data) });
      continue;
    }

    // Safe guarded fallback update (checks current stock before writing)
    const { data: updated, error: updErr } = await supabaseAdmin
      .from('product')
      .update({ stock: targetStock })
      .eq('id', adj.dbId)
      .gte('stock', adj.qty)
      .select('id, stock')
      .maybeSingle();

    if (updErr || !updated) {
      console.error(`[payment-server] Stock update failed for ${adj.name}:`, updErr?.message || rpcRes.error.message);
      return {
        deducted: updates.length > 0,
        updates,
        warning: updErr?.message || rpcRes.error.message,
      };
    }
    updates.push({ id: adj.dbId, name: adj.name, newStock: Number(updated.stock) });
  }

  return { deducted: true, updates };
}

async function savePosBillToSupabase(bill) {
  const { _stockAdjustments: _omit, ...cleanBill } = bill;
  posBillRegistry.set(cleanBill.billNumber, cleanBill);
  if (cleanBill.idempotencyKey) {
    posIdempotencyIndex.set(cleanBill.idempotencyKey, cleanBill.billNumber);
  }

  if (!supabaseAdmin) {
    return { saved: false, reason: 'SUPABASE_SERVICE_ROLE_KEY is not configured in server/.env.' };
  }

  const row = {
    bill_number: cleanBill.billNumber,
    idempotency_key: cleanBill.idempotencyKey || null,
    customer_name: cleanBill.customerName,
    customer_phone: cleanBill.customerPhone || null,
    items: cleanBill.items,
    subtotal: cleanBill.subtotal,
    item_discount_total: cleanBill.itemDiscountTotal,
    overall_discount_type: cleanBill.overallDiscountType,
    overall_discount_value: cleanBill.overallDiscountValue,
    overall_discount_amount: cleanBill.overallDiscountAmount,
    total_discount: cleanBill.totalDiscount,
    taxable_amount: cleanBill.taxableAmount,
    gst_rate: cleanBill.gstRate,
    gst_mode: cleanBill.gstMode,
    gst_amount: cleanBill.gstAmount,
    round_off: cleanBill.roundOff,
    grand_total: cleanBill.grandTotal,
    payment_method: cleanBill.paymentMethod,
    payment_status: cleanBill.paymentStatus,
    is_demo: Boolean(cleanBill.isDemo),
    amount_received: cleanBill.amountReceived ?? null,
    balance_amount: cleanBill.balanceAmount ?? null,
    razorpay_order_id: cleanBill.razorpayOrderId || null,
    razorpay_payment_id: cleanBill.razorpayPaymentId || null,
    paper_width: cleanBill.paperWidth,
    stock_deducted: cleanBill.stockDeducted,
    created_by: cleanBill.createdBy || null,
    notes: cleanBill.notes || null,
    paid_at: cleanBill.paidAt || null,
  };

  const { data: savedBill, error } = await supabaseAdmin
    .from('pos_bills')
    .upsert(row, { onConflict: 'bill_number' })
    .select('id')
    .maybeSingle();

  if (error) {
    console.error('[payment-server] Supabase pos_bills upsert failed:', error.message);
    return { saved: false, reason: error.message };
  }

  // Persist normalized line items into public.pos_bill_items when table exists
  if (savedBill?.id && Array.isArray(cleanBill.items) && cleanBill.items.length > 0) {
    await supabaseAdmin.from('pos_bill_items').delete().eq('bill_id', savedBill.id);
    const itemRows = cleanBill.items.map((item) => ({
      bill_id: savedBill.id,
      bill_number: cleanBill.billNumber,
      product_id: String(item.productId),
      product_name: item.name,
      sku: item.sku || null,
      size: item.size || null,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      discount_amount: item.discountAmount || 0,
      line_total: item.lineTotal,
    }));
    const { error: itemsErr } = await supabaseAdmin.from('pos_bill_items').insert(itemRows);
    if (itemsErr) {
      console.warn('[payment-server] pos_bill_items insert skipped:', itemsErr.message);
    }
  }

  return { saved: true };
}

// ===================== CONTACT EMAIL HELPERS (RESEND) =====================
const contactSubmissionCache = new Map();
const CONTACT_DEDUP_TTL_MS = 10 * 60 * 1000;

function pruneContactCache() {
  const cutoff = Date.now() - CONTACT_DEDUP_TTL_MS;
  for (const [key, entry] of contactSubmissionCache.entries()) {
    if (entry.createdAt < cutoff) contactSubmissionCache.delete(key);
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function validateContactPayload(body) {
  const name = String(body?.name ?? '').trim();
  const email = String(body?.email ?? '').trim();
  const subject = String(body?.subject ?? '').trim();
  const message = String(body?.message ?? '').trim();

  if (name.length < 2 || name.length > 120) {
    return { ok: false, error: 'Please enter your full name (2–120 characters).' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (subject.length < 3 || subject.length > 160) {
    return { ok: false, error: 'Please enter a subject (3–160 characters).' };
  }
  if (message.length < 10 || message.length > 3000) {
    return { ok: false, error: 'Please enter a message (10–3000 characters).' };
  }

  return { ok: true, data: { name, email, subject, message } };
}

async function sendContactEmailViaResend({ name, email, subject, message, idempotencyKey }) {
  const receivedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safeSubject = escapeHtml(subject);
  const safeMessage = escapeHtml(message).replace(/\r?\n/g, '<br />');

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;color:#1a1d24;border:1px solid #e5e7ec;border-radius:12px;overflow:hidden;">
      <div style="background:#ff3f6c;color:#ffffff;padding:20px 24px;">
        <h2 style="margin:0;font-size:18px;letter-spacing:0.04em;">STYLEHUB — New Contact Message</h2>
      </div>
      <div style="padding:24px;line-height:1.6;">
        <table style="width:100%;border-collapse:collapse;margin-bottom:18px;font-size:14px;">
          <tr><td style="padding:6px 0;color:#767c8c;width:110px;"><strong>Name</strong></td><td style="padding:6px 0;">${safeName}</td></tr>
          <tr><td style="padding:6px 0;color:#767c8c;"><strong>Email</strong></td><td style="padding:6px 0;"><a href="mailto:${safeEmail}" style="color:#ff3f6c;">${safeEmail}</a></td></tr>
          <tr><td style="padding:6px 0;color:#767c8c;"><strong>Subject</strong></td><td style="padding:6px 0;">${safeSubject}</td></tr>
          <tr><td style="padding:6px 0;color:#767c8c;"><strong>Received</strong></td><td style="padding:6px 0;">${escapeHtml(receivedAt)} IST</td></tr>
        </table>
        <div style="background:#f7f7f9;border-left:4px solid #ff3f6c;border-radius:6px;padding:14px 16px;font-size:14px;">
          ${safeMessage}
        </div>
      </div>
    </div>
  `.trim();

  const text = [
    'STYLEHUB — New Contact Us Message',
    `Name: ${name}`,
    `Email: ${email}`,
    `Subject: ${subject}`,
    `Received: ${receivedAt} IST`,
    '',
    'Message:',
    message,
  ].join('\n');

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({
      from: CONTACT_FROM_EMAIL,
      to: [CONTACT_RECEIVER_EMAIL],
      reply_to: email,
      subject: `[STYLEHUB Contact] ${subject}`,
      html,
      text,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.id) {
    const code = data?.name || `RESEND_HTTP_${response.status}`;
    const errMsg =
      data?.message || `Email provider rejected the request (HTTP ${response.status}).`;
    console.error('[payment-server] Resend email send failed:', {
      httpStatus: response.status,
      code,
      message: errMsg,
    });
    return { ok: false, code, error: `Failed to send email: ${errMsg}` };
  }

  return { ok: true, id: String(data.id) };
}

export {
  computeRazorpaySignature,
  safeEqualHex,
  computeAuthoritativeOrderTotals,
  parseAddress,
  computeAuthoritativePosBill,
  validateContactPayload,
  escapeHtml,
};
