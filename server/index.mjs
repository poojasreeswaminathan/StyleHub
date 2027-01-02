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

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || '').trim();
const ADMIN_TOKEN_SECRET =
  (process.env.ADMIN_TOKEN_SECRET || '').trim() ||
  (SUPABASE_SERVICE_ROLE_KEY
    ? crypto.createHash('sha256').update(`stylehub-admin:${SUPABASE_SERVICE_ROLE_KEY}`).digest('hex')
    : crypto.randomBytes(32).toString('hex'));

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
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Razorpay-Signature, x-design-owner-key');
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

    // Prevent overselling when stock is tracked in Supabase public.product
    if (dbMatch && dbMatch.stock !== null && dbMatch.stock !== undefined) {
      const avail = Number(dbMatch.stock);
      if (Number.isFinite(avail) && avail < qty) {
        return {
          ok: false,
          error:
            avail <= 0
              ? `"${dbMatch.name}" is currently out of stock.`
              : `Only ${avail} unit(s) left in stock for "${dbMatch.name}".`,
        };
      }
    }

    // Prevent overselling for customizable T-shirt products
    if (item?.isCustom && item?.customProductId && supabaseReader) {
      const { data: ct } = await supabaseReader
        .from('custom_tshirt_products')
        .select('id, name, stock_count, is_in_stock')
        .eq('id', String(item.customProductId))
        .maybeSingle();
      if (ct) {
        const avail = ct.is_in_stock ? Math.max(0, Number(ct.stock_count ?? 0)) : 0;
        if (avail < qty) {
          return {
            ok: false,
            error:
              avail <= 0
                ? `"${ct.name}" is currently out of stock.`
                : `Only ${avail} unit(s) left in stock for "${ct.name}".`,
          };
        }
      }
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
      ...(item?.isCustom ? { isCustom: true } : {}),
      ...(item?.customSummary ? { customSummary: String(item.customSummary) } : {}),
      ...(item?.savedDesignId ? { savedDesignId: String(item.savedDesignId) } : {}),
      ...(item?.customProductId ? { customProductId: String(item.customProductId) } : {}),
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
        bgRemovalConfigured: true,
        adminAuthConfigured: Boolean((ADMIN_EMAIL && ADMIN_PASSWORD) || supabaseAdmin),
        adminEnvConfigured: Boolean(ADMIN_EMAIL && ADMIN_PASSWORD),
      });
    }

    // ===================== ADMIN AUTH & CUSTOM T-SHIRT APIs =====================
    if (req.method === 'POST' && pathname === '/api/admin/auth/login') {
      const raw = await readBody(req);
      let body;
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON request body.' });
      }
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!email || !password) {
        return sendJson(res, 400, { error: 'Admin email and password are required.' });
      }

      let verifiedAdmin = null;
      if (ADMIN_EMAIL && ADMIN_PASSWORD && email === ADMIN_EMAIL && safeEqualStrings(password, ADMIN_PASSWORD)) {
        verifiedAdmin = { email, role: 'admin', name: 'STYLEHUB Admin' };
      } else if (supabaseAdmin) {
        // Allow Supabase Auth login for users listed in public.admin_users
        const { data: authData, error: authErr } = await supabaseAdmin.auth.signInWithPassword({
          email,
          password,
        });
        if (!authErr && authData?.user?.email) {
          const { data: adminRow } = await supabaseAdmin
            .from('admin_users')
            .select('email, role, is_active')
            .ilike('email', authData.user.email)
            .maybeSingle();
          if (adminRow && adminRow.is_active) {
            verifiedAdmin = {
              email: adminRow.email,
              role: adminRow.role || 'admin',
              name: authData.user.user_metadata?.name || 'STYLEHUB Admin',
            };
          }
        }
      }

      if (!verifiedAdmin) {
        if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
          return sendJson(res, 401, {
            error:
              'Invalid admin credentials, or ADMIN_EMAIL / ADMIN_PASSWORD not configured in server/.env.',
          });
        }
        return sendJson(res, 401, { error: 'Invalid admin email or password.' });
      }

      const issued = issueAdminToken(verifiedAdmin);
      return sendJson(res, 200, {
        ok: true,
        token: issued.token,
        expiresAt: issued.expiresAt,
        admin: verifiedAdmin,
      });
    }

    if (req.method === 'GET' && pathname === '/api/admin/auth/me') {
      const admin = await verifyAdminRequest(req);
      if (!admin) {
        return sendJson(res, 401, { error: 'Unauthorized. Please sign in as admin.' });
      }
      return sendJson(res, 200, { ok: true, admin });
    }

    // Public storefront endpoint: published custom T-shirts only
    if (req.method === 'GET' && pathname === '/api/custom-tshirts') {
      const result = await listCustomTshirtsFromStore({ publishedOnly: true });
      return sendJson(res, 200, {
        ok: true,
        products: result.products,
        storageMode: result.storageMode,
        schemaMissing: result.schemaMissing,
      });
    }

    // ===================== PRODUCT REVIEWS APIs =====================
    if (req.method === 'GET' && pathname === '/api/reviews/summary') {
      const result = await getReviewsSummaryFromStore();
      return sendJson(res, 200, { ok: true, ...result });
    }

    if (req.method === 'GET' && pathname === '/api/reviews') {
      const productId = reqUrl.searchParams.get('productId') || '';
      const productSlug = reqUrl.searchParams.get('productSlug') || '';
      const customerEmail = reqUrl.searchParams.get('customerEmail') || '';
      if (!productId && !productSlug) {
        return sendJson(res, 400, { error: 'productId or productSlug is required.' });
      }
      const result = await listProductReviewsFromStore({
        productId,
        productSlug,
        customerEmail,
      });
      return sendJson(res, 200, { ok: true, ...result });
    }

    if (req.method === 'POST' && pathname === '/api/reviews') {
      const raw = await readBody(req, 64 * 1024);
      let body;
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON request body.' });
      }
      const result = await createVerifiedProductReview(body);
      if (!result.ok) {
        return sendJson(res, result.statusCode || 400, { error: result.error });
      }
      return sendJson(res, 201, result);
    }

    // Admin list all custom T-shirts (draft, published, unpublished) + order counts
    if (req.method === 'GET' && pathname === '/api/admin/custom-tshirts') {
      const admin = await verifyAdminRequest(req);
      if (!admin) return sendJson(res, 401, { error: 'Admin authorization required.' });

      const result = await listCustomTshirtsFromStore({ publishedOnly: false, includeOrderCounts: true });
      return sendJson(res, 200, {
        ok: true,
        products: result.products,
        storageMode: result.storageMode,
        schemaMissing: result.schemaMissing,
      });
    }

    // Admin create custom T-shirt
    if (req.method === 'POST' && pathname === '/api/admin/custom-tshirts') {
      const admin = await verifyAdminRequest(req);
      if (!admin) return sendJson(res, 401, { error: 'Admin authorization required.' });

      const raw = await readBody(req, 2 * 1024 * 1024);
      let body;
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON request body.' });
      }

      const validation = validateCustomTshirtPayload(body);
      if (!validation.ok) {
        return sendJson(res, 400, { error: validation.error });
      }

      const saved = await upsertCustomTshirtInStore(validation.product, { isNew: true });
      return sendJson(res, 201, {
        ok: true,
        product: saved.product,
        storageMode: saved.storageMode,
        schemaMissing: saved.schemaMissing,
      });
    }

    // Admin update custom T-shirt (details, print area, assets, publish/unpublish)
    if (req.method === 'PATCH' && pathname.startsWith('/api/admin/custom-tshirts/')) {
      const admin = await verifyAdminRequest(req);
      if (!admin) return sendJson(res, 401, { error: 'Admin authorization required.' });

      const targetId = decodeURIComponent(pathname.slice('/api/admin/custom-tshirts/'.length)).trim();
      if (!targetId) return sendJson(res, 400, { error: 'Product ID is required.' });

      const raw = await readBody(req, 2 * 1024 * 1024);
      let body;
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON request body.' });
      }

      const existing = await getCustomTshirtById(targetId);
      if (!existing.product) {
        return sendJson(res, 404, { error: 'Custom T-shirt product not found.' });
      }

      const merged = { ...existing.product, ...body, id: targetId };
      const validation = validateCustomTshirtPayload(merged);
      if (!validation.ok) {
        return sendJson(res, 400, { error: validation.error });
      }

      const saved = await upsertCustomTshirtInStore(validation.product, { isNew: false });
      return sendJson(res, 200, {
        ok: true,
        product: saved.product,
        storageMode: saved.storageMode,
        schemaMissing: saved.schemaMissing,
      });
    }

    // Admin delete custom T-shirt (with order-history protection)
    if (req.method === 'DELETE' && pathname.startsWith('/api/admin/custom-tshirts/')) {
      const admin = await verifyAdminRequest(req);
      if (!admin) return sendJson(res, 401, { error: 'Admin authorization required.' });

      const targetId = decodeURIComponent(pathname.slice('/api/admin/custom-tshirts/'.length)).trim();
      if (!targetId) return sendJson(res, 400, { error: 'Product ID is required.' });

      const existing = await getCustomTshirtById(targetId);
      if (!existing.product) {
        return sendJson(res, 404, { error: 'Custom T-shirt product not found.' });
      }

      const orderCount = await countOrdersForCustomProduct(targetId, existing.product.name);
      if (orderCount > 0) {
        return sendJson(res, 409, {
          error: `Cannot delete "${existing.product.name}" because ${orderCount} customer order(s) reference it. Unpublish it instead to hide it from customers.`,
          code: 'HAS_ORDER_HISTORY',
          orderCount,
        });
      }

      const deleted = await deleteCustomTshirtFromStore(targetId);
      return sendJson(res, 200, {
        ok: true,
        deletedId: targetId,
        storageMode: deleted.storageMode,
      });
    }

    // Admin upload base image, 3D model (.glb/.gltf), or sticker asset to Supabase Storage
    if (req.method === 'POST' && pathname === '/api/admin/upload-asset') {
      const admin = await verifyAdminRequest(req);
      if (!admin) return sendJson(res, 401, { error: 'Admin authorization required.' });

      const raw = await readBody(req, 12 * 1024 * 1024);
      let body;
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON request body.' });
      }

      const fileName = String(body.fileName || 'asset.bin').replace(/[^a-zA-Z0-9._-]/g, '_');
      const folder = String(body.folder || 'general').replace(/[^a-zA-Z0-9_-]/g, '');
      const contentType = String(body.contentType || 'application/octet-stream');
      const base64Raw = String(body.base64Data || '').replace(/^data:[^;]+;base64,/, '');
      if (!base64Raw) {
        return sendJson(res, 400, { error: 'File data is required.' });
      }

      const buffer = Buffer.from(base64Raw, 'base64');
      if (buffer.length > 10 * 1024 * 1024) {
        return sendJson(res, 413, { error: 'Asset exceeds 10 MB upload limit.' });
      }

      const uploaded = await uploadCustomTshirtAsset({ fileName, folder, contentType, buffer });
      return sendJson(res, 200, {
        ok: true,
        url: uploaded.url,
        storage: uploaded.storage,
      });
    }

    // ===================== CUSTOMER CUSTOM DESIGNS APIs =====================
    if (req.method === 'POST' && pathname === '/api/customer-designs') {
      const raw = await readBody(req, 16 * 1024 * 1024);
      let body;
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON request body.' });
      }

      const ownerKey = String(req.headers['x-design-owner-key'] || body.ownerKey || '').trim();
      if (!ownerKey || ownerKey.length < 8) {
        return sendJson(res, 400, { error: 'Valid design owner key is required.' });
      }

      const saved = await saveCustomerDesignToStore({ ...body, ownerKey });
      return sendJson(res, saved.isNew ? 201 : 200, {
        ok: true,
        design: saved.design,
        storageMode: saved.storageMode,
        schemaMissing: saved.schemaMissing,
      });
    }

    if (req.method === 'GET' && pathname === '/api/customer-designs') {
      const ownerKey = String(
        req.headers['x-design-owner-key'] || reqUrl.searchParams.get('ownerKey') || ''
      ).trim();
      if (!ownerKey || ownerKey.length < 8) {
        return sendJson(res, 400, { error: 'Valid design owner key is required.' });
      }
      const result = await listCustomerDesignsFromStore({ ownerKey });
      return sendJson(res, 200, {
        ok: true,
        designs: result.designs,
        storageMode: result.storageMode,
        schemaMissing: result.schemaMissing,
      });
    }

    if (req.method === 'GET' && pathname.startsWith('/api/customer-designs/')) {
      const designId = decodeURIComponent(pathname.slice('/api/customer-designs/'.length)).trim();
      const ownerKey = String(
        req.headers['x-design-owner-key'] || reqUrl.searchParams.get('ownerKey') || ''
      ).trim();
      if (!ownerKey || ownerKey.length < 8) {
        return sendJson(res, 400, { error: 'Valid design owner key is required.' });
      }
      const found = await getCustomerDesignById(designId);
      if (!found.design || found.design.ownerKey !== ownerKey) {
        return sendJson(res, 404, { error: 'Design not found or access denied.' });
      }
      return sendJson(res, 200, {
        ok: true,
        design: found.design,
        storageMode: found.storageMode,
        schemaMissing: found.schemaMissing,
      });
    }

    if (req.method === 'GET' && pathname === '/api/admin/customer-designs') {
      const admin = await verifyAdminRequest(req);
      if (!admin) return sendJson(res, 401, { error: 'Admin authorization required.' });

      const statusFilter = reqUrl.searchParams.get('status') || '';
      const qFilter = reqUrl.searchParams.get('q') || '';
      const dateFrom = reqUrl.searchParams.get('dateFrom') || '';
      const dateTo = reqUrl.searchParams.get('dateTo') || '';
      const result = await listCustomerDesignsFromStore({
        adminView: true,
        statusFilter,
        qFilter,
        dateFrom,
        dateTo,
      });
      return sendJson(res, 200, {
        ok: true,
        designs: result.designs,
        storageMode: result.storageMode,
        schemaMissing: result.schemaMissing,
      });
    }

    if (req.method === 'PATCH' && pathname.startsWith('/api/admin/customer-designs/')) {
      const admin = await verifyAdminRequest(req);
      if (!admin) return sendJson(res, 401, { error: 'Admin authorization required.' });

      const designId = decodeURIComponent(pathname.slice('/api/admin/customer-designs/'.length)).trim();
      const raw = await readBody(req);
      let body;
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON request body.' });
      }

      if (
        (body.frontElements !== undefined ||
          body.backElements !== undefined ||
          body.frontPreviewUrl !== undefined ||
          body.backPreviewUrl !== undefined) &&
        body.confirmArtworkOverwrite !== true
      ) {
        return sendJson(res, 409, {
          error:
            'Overwriting original customer artwork requires explicit confirmation (confirmArtworkOverwrite: true).',
          code: 'ARTWORK_OVERWRITE_CONFIRM_REQUIRED',
        });
      }

      const updated = await updateCustomerDesignAdmin(designId, body);
      if (!updated.design) {
        return sendJson(res, 404, { error: 'Customer design not found.' });
      }
      return sendJson(res, 200, {
        ok: true,
        design: updated.design,
        storageMode: updated.storageMode,
        schemaMissing: updated.schemaMissing,
      });
    }

    // ===================== ADMIN ORDER MANAGEMENT & STOCK MANAGEMENT APIs =====================
    if (req.method === 'GET' && pathname === '/api/admin/orders') {
      const admin = await verifyAdminRequest(req);
      if (!admin) return sendJson(res, 401, { error: 'Admin authorization required.' });

      const status = reqUrl.searchParams.get('status') || '';
      const paymentStatus = reqUrl.searchParams.get('paymentStatus') || '';
      const q = reqUrl.searchParams.get('q') || '';
      const result = await listAdminOrdersFromStore({ status, paymentStatus, q });
      return sendJson(res, 200, { ok: true, ...result });
    }

    if (
      req.method === 'PATCH' &&
      pathname.startsWith('/api/admin/orders/') &&
      pathname.endsWith('/status')
    ) {
      const admin = await verifyAdminRequest(req);
      if (!admin) return sendJson(res, 401, { error: 'Admin authorization required.' });

      const orderId = decodeURIComponent(
        pathname.slice('/api/admin/orders/'.length, -'/status'.length)
      ).trim();
      const raw = await readBody(req);
      let body;
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON request body.' });
      }
      const nextStatus = String(body.status || '').trim();
      const result = await updateAdminOrderStatusInStore(orderId, nextStatus);
      if (!result.ok) {
        return sendJson(res, result.statusCode || 400, { error: result.error });
      }
      return sendJson(res, 200, result);
    }

    if (req.method === 'GET' && pathname === '/api/admin/inventory') {
      const admin = await verifyAdminRequest(req);
      if (!admin) return sendJson(res, 401, { error: 'Admin authorization required.' });

      const status = reqUrl.searchParams.get('status') || '';
      const q = reqUrl.searchParams.get('q') || '';
      const result = await listAdminInventory({ status, q });
      return sendJson(res, 200, { ok: true, ...result });
    }

    if (req.method === 'PATCH' && pathname.startsWith('/api/admin/inventory/')) {
      const admin = await verifyAdminRequest(req);
      if (!admin) return sendJson(res, 401, { error: 'Admin authorization required.' });

      const targetId = decodeURIComponent(pathname.slice('/api/admin/inventory/'.length)).trim();
      const raw = await readBody(req);
      let body;
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON request body.' });
      }
      const result = await updateAdminInventoryStock(targetId, body);
      if (!result.ok) {
        return sendJson(res, result.statusCode || 400, { error: result.error });
      }
      return sendJson(res, 200, result);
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
      await linkSavedDesignsToOrder(paidOrder);
      await applyOrderStockDeduction(paidOrder);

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
      await linkSavedDesignsToOrder(codOrder);
      await applyOrderStockDeduction(codOrder);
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
    console.log(
      `  Admin auth (server/.env): ${ADMIN_EMAIL && ADMIN_PASSWORD ? 'configured' : 'NOT configured (set ADMIN_EMAIL & ADMIN_PASSWORD in server/.env)'}`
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

// ===================== ADMIN AUTH & CUSTOM T-SHIRT STORE HELPERS =====================
const LOCAL_CUSTOM_TSHIRTS_FILE = path.join(__dirname, '.data', 'custom_tshirt_products.json');

function safeEqualStrings(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function issueAdminToken(admin) {
  const ttlMs = 12 * 60 * 60 * 1000;
  const expiresAt = Date.now() + ttlMs;
  const payload = Buffer.from(
    JSON.stringify({
      email: admin.email,
      role: admin.role || 'admin',
      name: admin.name || 'STYLEHUB Admin',
      exp: expiresAt,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

async function verifyAdminRequest(req) {
  const authHeader = String(req.headers.authorization || '').trim();
  if (!authHeader.toLowerCase().startsWith('bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  // 1. Check HMAC-signed server admin session token
  const parts = token.split('.');
  if (parts.length === 2) {
    const [payload, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', ADMIN_TOKEN_SECRET)
      .update(payload)
      .digest('base64url');
    if (safeEqualStrings(sig, expectedSig)) {
      try {
        const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        if (decoded && decoded.email && Number(decoded.exp) > Date.now()) {
          return {
            email: String(decoded.email),
            role: String(decoded.role || 'admin'),
            name: String(decoded.name || 'STYLEHUB Admin'),
          };
        }
      } catch {
        return null;
      }
    }
  }

  // 2. Fallback: verify Supabase Auth JWT against public.admin_users
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (!error && data?.user?.email) {
      const { data: adminRow } = await supabaseAdmin
        .from('admin_users')
        .select('email, role, is_active')
        .ilike('email', data.user.email)
        .maybeSingle();
      if (adminRow && adminRow.is_active) {
        return {
          email: adminRow.email,
          role: adminRow.role || 'admin',
          name: data.user.user_metadata?.name || 'STYLEHUB Admin',
        };
      }
    }
  }

  return null;
}

function slugifyProductName(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || `custom-tee-${Date.now()}`;
}

function isMissingRelationError(error) {
  const msg = String(error?.message || '').toLowerCase();
  const code = String(error?.code || '');
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function mapDbCustomTshirtRow(row) {
  return {
    id: String(row.id),
    slug: String(row.slug || row.id),
    name: String(row.name || ''),
    description: String(row.description || ''),
    basePrice: Number(row.base_price ?? 499),
    baseMrp: Number(row.base_mrp ?? 899),
    frontPrintCharge: Number(row.front_print_charge ?? 149),
    backPrintCharge: Number(row.back_print_charge ?? 149),
    perUploadCharge: Number(row.per_upload_charge ?? 50),
    stockCount: Number(row.stock_count ?? 0),
    isInStock: Boolean(row.is_in_stock ?? Number(row.stock_count ?? 0) > 0),
    status: ['draft', 'published', 'unpublished'].includes(row.status) ? row.status : 'draft',
    frontImageUrl: row.front_image_url || '/images/mockups/tshirt-front-studio.jpg',
    backImageUrl: row.back_image_url || '/images/mockups/tshirt-back-studio.jpg',
    model3dUrl: row.model_3d_url || '/models/tshirt.glb',
    colors: Array.isArray(row.colors) ? row.colors : [],
    sizes: Array.isArray(row.sizes) ? row.sizes : ['S', 'M', 'L', 'XL', 'XXL'],
    frontPrintArea: row.front_print_area && typeof row.front_print_area === 'object' ? row.front_print_area : {},
    backPrintArea: row.back_print_area && typeof row.back_print_area === 'object' ? row.back_print_area : {},
    customizationAssets:
      row.customization_assets && typeof row.customization_assets === 'object'
        ? row.customization_assets
        : {},
    displayOrder: Number(row.display_order ?? 0),
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

function mapCustomTshirtToDbRow(product) {
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    base_price: product.basePrice,
    base_mrp: product.baseMrp,
    front_print_charge: product.frontPrintCharge,
    back_print_charge: product.backPrintCharge,
    per_upload_charge: product.perUploadCharge,
    stock_count: product.stockCount,
    is_in_stock: product.isInStock,
    status: product.status,
    front_image_url: product.frontImageUrl,
    back_image_url: product.backImageUrl,
    model_3d_url: product.model3dUrl,
    colors: product.colors,
    sizes: product.sizes,
    front_print_area: product.frontPrintArea,
    back_print_area: product.backPrintArea,
    customization_assets: product.customizationAssets,
    display_order: product.displayOrder ?? 0,
  };
}

function readLocalCustomTshirts() {
  try {
    if (!fs.existsSync(LOCAL_CUSTOM_TSHIRTS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(LOCAL_CUSTOM_TSHIRTS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalCustomTshirts(items) {
  fs.mkdirSync(path.dirname(LOCAL_CUSTOM_TSHIRTS_FILE), { recursive: true });
  fs.writeFileSync(LOCAL_CUSTOM_TSHIRTS_FILE, JSON.stringify(items, null, 2), 'utf8');
}

function validateCustomTshirtPayload(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid product payload.' };
  }
  const name = String(body.name || '').trim();
  if (name.length < 2) {
    return { ok: false, error: 'Product name must be at least 2 characters.' };
  }
  const description = String(body.description || '').trim();
  const basePrice = Number(body.basePrice);
  const baseMrp = Number(body.baseMrp ?? basePrice);
  const frontPrintCharge = Number(body.frontPrintCharge ?? 149);
  const backPrintCharge = Number(body.backPrintCharge ?? 149);
  const perUploadCharge = Number(body.perUploadCharge ?? 50);
  const stockCount = Math.max(0, Math.floor(Number(body.stockCount ?? 0)));

  if (!Number.isFinite(basePrice) || basePrice < 0) {
    return { ok: false, error: 'Valid base price is required.' };
  }
  if (!Number.isFinite(baseMrp) || baseMrp < basePrice) {
    return { ok: false, error: 'MRP must be greater than or equal to base price.' };
  }
  if (!Array.isArray(body.colors) || body.colors.length === 0) {
    return { ok: false, error: 'Select or add at least one T-shirt colour.' };
  }
  if (!Array.isArray(body.sizes) || body.sizes.length === 0) {
    return { ok: false, error: 'Select at least one T-shirt size.' };
  }

  const status = ['draft', 'published', 'unpublished'].includes(body.status)
    ? body.status
    : 'draft';
  const id = String(body.id || '').trim() || `ctee-${slugifyProductName(name)}-${crypto.randomBytes(2).toString('hex')}`;
  const slug = String(body.slug || '').trim() || `${slugifyProductName(name)}-${id.slice(-4)}`;
  const now = new Date().toISOString();

  return {
    ok: true,
    product: {
      id,
      slug,
      name,
      description,
      basePrice: round2(basePrice),
      baseMrp: round2(baseMrp),
      frontPrintCharge: round2(Math.max(0, frontPrintCharge)),
      backPrintCharge: round2(Math.max(0, backPrintCharge)),
      perUploadCharge: round2(Math.max(0, perUploadCharge)),
      stockCount,
      isInStock: body.isInStock !== undefined ? Boolean(body.isInStock) && stockCount > 0 : stockCount > 0,
      status,
      frontImageUrl: String(body.frontImageUrl || '/images/mockups/tshirt-front-studio.jpg').trim(),
      backImageUrl: String(body.backImageUrl || '/images/mockups/tshirt-back-studio.jpg').trim(),
      model3dUrl: String(body.model3dUrl || '/models/tshirt.glb').trim(),
      colors: body.colors,
      sizes: body.sizes,
      frontPrintArea: body.frontPrintArea || {},
      backPrintArea: body.backPrintArea || {},
      customizationAssets: body.customizationAssets || {},
      displayOrder: Number(body.displayOrder ?? 0),
      createdAt: body.createdAt || now,
      updatedAt: now,
    },
  };
}

async function countOrdersForCustomProduct(productId, productName) {
  if (!supabaseReader) return 0;
  const { data, error } = await supabaseReader.from('orders').select('id, items');
  if (error || !Array.isArray(data)) return 0;
  let count = 0;
  const targetName = String(productName || '').trim().toLowerCase();
  for (const order of data) {
    const items = Array.isArray(order.items) ? order.items : [];
    const matched = items.some((it) => {
      if (!it || typeof it !== 'object') return false;
      if (it.productId === productId || it.customProductId === productId) return true;
      if (targetName && it.isCustom && String(it.name || '').toLowerCase().includes(targetName)) {
        return true;
      }
      return false;
    });
    if (matched) count += 1;
  }
  return count;
}

async function listCustomTshirtsFromStore({ publishedOnly = false, includeOrderCounts = false } = {}) {
  const client = publishedOnly ? supabaseReader : supabaseAdmin;
  if (client) {
    let query = client
      .from('custom_tshirt_products')
      .select('*')
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: false });
    if (publishedOnly) {
      query = query.eq('status', 'published');
    }
    const { data, error } = await query;
    if (!error && Array.isArray(data)) {
      const products = data.map(mapDbCustomTshirtRow);
      if (includeOrderCounts) {
        await Promise.all(
          products.map(async (p) => {
            p.orderCount = await countOrdersForCustomProduct(p.id, p.name);
          })
        );
      }
      return { products, storageMode: 'supabase', schemaMissing: false };
    }
    if (error && !isMissingRelationError(error)) {
      if (error.code === '42501') {
        throw new Error(
          'Supabase permission denied (42501) on custom_tshirt_products. Re-run docs/custom_tshirt_admin_schema.sql in Supabase Dashboard -> SQL Editor to apply role GRANTs.'
        );
      }
      throw new Error(error.message || 'Failed to load custom T-shirt products from Supabase.');
    }
    if (error && isMissingRelationError(error)) {
      const local = readLocalCustomTshirts();
      const filtered = publishedOnly ? local.filter((p) => p.status === 'published') : local;
      return { products: filtered, storageMode: 'local-fallback', schemaMissing: true };
    }
  }
  const local = readLocalCustomTshirts();
  const filtered = publishedOnly ? local.filter((p) => p.status === 'published') : local;
  return { products: filtered, storageMode: 'local-fallback', schemaMissing: !client };
}

async function getCustomTshirtById(id) {
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('custom_tshirt_products')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (!error && data) {
      return { product: mapDbCustomTshirtRow(data), storageMode: 'supabase', schemaMissing: false };
    }
    if (error && !isMissingRelationError(error)) {
      throw new Error(error.message);
    }
    if (!error && !data) {
      return { product: null, storageMode: 'supabase', schemaMissing: false };
    }
  }
  const local = readLocalCustomTshirts();
  return {
    product: local.find((p) => p.id === id) || null,
    storageMode: 'local-fallback',
    schemaMissing: true,
  };
}

async function upsertCustomTshirtInStore(product, { isNew = false } = {}) {
  if (supabaseAdmin) {
    const row = mapCustomTshirtToDbRow(product);
    const { data, error } = isNew
      ? await supabaseAdmin.from('custom_tshirt_products').insert(row).select('*').single()
      : await supabaseAdmin
          .from('custom_tshirt_products')
          .update(row)
          .eq('id', product.id)
          .select('*')
          .single();
    if (!error && data) {
      return { product: mapDbCustomTshirtRow(data), storageMode: 'supabase', schemaMissing: false };
    }
    if (error && !isMissingRelationError(error)) {
      if (error.code === '42501') {
        throw new Error(
          'Supabase permission denied (42501) on custom_tshirt_products. Re-run docs/custom_tshirt_admin_schema.sql in Supabase Dashboard -> SQL Editor to apply role GRANTs.'
        );
      }
      throw new Error(error.message || 'Failed to save custom T-shirt product to Supabase.');
    }
  }
  const local = readLocalCustomTshirts();
  const idx = local.findIndex((p) => p.id === product.id);
  if (idx >= 0) local[idx] = product;
  else local.unshift(product);
  writeLocalCustomTshirts(local);
  return { product, storageMode: 'local-fallback', schemaMissing: true };
}

async function deleteCustomTshirtFromStore(id) {
  if (supabaseAdmin) {
    const { error } = await supabaseAdmin.from('custom_tshirt_products').delete().eq('id', id);
    if (!error) return { storageMode: 'supabase', schemaMissing: false };
    if (!isMissingRelationError(error)) {
      if (error.code === '42501') {
        throw new Error(
          'Supabase permission denied (42501) on custom_tshirt_products. Re-run docs/custom_tshirt_admin_schema.sql in Supabase Dashboard -> SQL Editor to apply role GRANTs.'
        );
      }
      throw new Error(error.message || 'Failed to delete custom T-shirt product from Supabase.');
    }
  }
  const local = readLocalCustomTshirts().filter((p) => p.id !== id);
  writeLocalCustomTshirts(local);
  return { storageMode: 'local-fallback', schemaMissing: true };
}

async function uploadCustomTshirtAsset({ fileName, folder, contentType, buffer }) {
  if (supabaseAdmin) {
    const bucketName = 'custom-tshirts';
    const { data: buckets } = await supabaseAdmin.storage.listBuckets();
    if (!buckets?.some((b) => b.name === bucketName)) {
      await supabaseAdmin.storage.createBucket(bucketName, { public: true }).catch(() => null);
    }
    const objectPath = `${folder}/${Date.now()}-${fileName}`;
    const { error } = await supabaseAdmin.storage
      .from(bucketName)
      .upload(objectPath, buffer, { contentType, upsert: true });
    if (!error) {
      const { data: urlData } = supabaseAdmin.storage.from(bucketName).getPublicUrl(objectPath);
      if (urlData?.publicUrl) {
        return { url: urlData.publicUrl, storage: 'supabase-storage' };
      }
    }
  }

  // Fallback to local public/uploads/custom-tshirts/
  const uploadDir = path.join(ROOT_DIR, 'public', 'uploads', 'custom-tshirts', folder);
  fs.mkdirSync(uploadDir, { recursive: true });
  const safeName = `${Date.now()}-${fileName}`;
  fs.writeFileSync(path.join(uploadDir, safeName), buffer);
  return {
    url: `/uploads/custom-tshirts/${folder}/${safeName}`,
    storage: 'local-public',
  };
}

// ===================== CUSTOMER CUSTOM DESIGNS HELPERS =====================
const LOCAL_CUSTOMER_DESIGNS_FILE = path.join(__dirname, '.data', 'customer_custom_designs.json');
const VALID_DESIGN_STATUSES = [
  'Draft',
  'Saved',
  'Added to Bag',
  'Ordered',
  'Reviewed',
  'In Production',
  'Completed',
];

function readLocalCustomerDesigns() {
  try {
    if (!fs.existsSync(LOCAL_CUSTOMER_DESIGNS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(LOCAL_CUSTOMER_DESIGNS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalCustomerDesigns(items) {
  fs.mkdirSync(path.dirname(LOCAL_CUSTOMER_DESIGNS_FILE), { recursive: true });
  fs.writeFileSync(LOCAL_CUSTOMER_DESIGNS_FILE, JSON.stringify(items, null, 2), 'utf8');
}

async function uploadDesignDataUrl(designId, subPath, dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return { url: '', storagePath: '' };
  if (!dataUrl.startsWith('data:image/')) {
    return { url: dataUrl, storagePath: '' };
  }

  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return { url: dataUrl, storagePath: '' };
  const contentType = match[1];
  const ext = contentType.includes('svg')
    ? 'svg'
    : contentType.includes('jpeg') || contentType.includes('jpg')
    ? 'jpg'
    : contentType.includes('webp')
    ? 'webp'
    : 'png';
  const buffer = Buffer.from(match[2], 'base64');
  const objectPath = `${designId}/${subPath}.${ext}`;

  if (supabaseAdmin) {
    const bucketName = 'customer-designs';
    const { data: buckets } = await supabaseAdmin.storage.listBuckets();
    if (!buckets?.some((b) => b.name === bucketName)) {
      await supabaseAdmin.storage.createBucket(bucketName, { public: true }).catch(() => null);
    }
    const { error } = await supabaseAdmin.storage
      .from(bucketName)
      .upload(objectPath, buffer, { contentType, upsert: true });
    if (!error) {
      const { data: urlData } = supabaseAdmin.storage.from(bucketName).getPublicUrl(objectPath);
      if (urlData?.publicUrl) {
        return { url: urlData.publicUrl, storagePath: objectPath };
      }
    }
  }

  const localPath = path.join(ROOT_DIR, 'public', 'uploads', 'customer-designs', `${objectPath}`);
  fs.mkdirSync(path.dirname(localPath), { recursive: true });
  fs.writeFileSync(localPath, buffer);
  return { url: `/uploads/customer-designs/${objectPath}`, storagePath: objectPath };
}

function mapDbCustomerDesignRow(row, assets = []) {
  return {
    id: String(row.id),
    ownerKey: String(row.owner_key || ''),
    customerUserId: row.customer_user_id || undefined,
    customerName: String(row.customer_name || 'Guest Designer'),
    customerEmail: row.customer_email || undefined,
    customProductId: row.custom_product_id || undefined,
    customProductName: String(row.custom_product_name || 'STYLEHUB Custom T-Shirt'),
    colorName: String(row.color_name || 'White'),
    colorHex: String(row.color_hex || '#ffffff'),
    size: String(row.size || 'M'),
    frontElements: Array.isArray(row.front_elements) ? row.front_elements : [],
    backElements: Array.isArray(row.back_elements) ? row.back_elements : [],
    printSettings: row.print_settings && typeof row.print_settings === 'object' ? row.print_settings : {},
    frontPreviewUrl: String(row.front_preview_url || ''),
    backPreviewUrl: String(row.back_preview_url || ''),
    basePrice: Number(row.base_price ?? 0),
    customizationCharge: Number(row.customization_charge ?? 0),
    totalPrice: Number(row.total_price ?? 0),
    status: VALID_DESIGN_STATUSES.includes(row.status) ? row.status : 'Saved',
    orderId: row.order_id || undefined,
    adminNotes: row.admin_notes || undefined,
    assets,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

async function saveCustomerDesignToStore(body) {
  const existingId = String(body.id || '').trim();
  const designId =
    existingId ||
    `SHDES-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const isNew = !existingId;
  const now = new Date().toISOString();

  const uploadedAssets = [];
  const frontPreviewUpload = await uploadDesignDataUrl(
    designId,
    `front-preview-${Date.now()}`,
    body.frontPreviewDataUrl || body.frontPreviewUrl
  );
  if (frontPreviewUpload.url) {
    uploadedAssets.push({
      id: crypto.randomUUID(),
      designId,
      side: 'front',
      elementId: 'front-preview',
      assetType: 'front_preview',
      fileName: `${designId}-front-preview.png`,
      storagePath: frontPreviewUpload.storagePath,
      publicUrl: frontPreviewUpload.url,
      createdAt: now,
    });
  }

  const backPreviewUpload = await uploadDesignDataUrl(
    designId,
    `back-preview-${Date.now()}`,
    body.backPreviewDataUrl || body.backPreviewUrl
  );
  if (backPreviewUpload.url) {
    uploadedAssets.push({
      id: crypto.randomUUID(),
      designId,
      side: 'back',
      elementId: 'back-preview',
      assetType: 'back_preview',
      fileName: `${designId}-back-preview.png`,
      storagePath: backPreviewUpload.storagePath,
      publicUrl: backPreviewUpload.url,
      createdAt: now,
    });
  }

  const processSideElements = async (els, side) => {
    const out = [];
    for (const el of Array.isArray(els) ? els : []) {
      const cloned = { ...el, side };
      if (cloned.type === 'image') {
        if (cloned.originalSrc && cloned.originalSrc.startsWith('data:image/')) {
          const origUp = await uploadDesignDataUrl(
            designId,
            `assets/${side}-${cloned.id}-orig`,
            cloned.originalSrc
          );
          if (origUp.url) {
            cloned.originalSrc = origUp.url;
            uploadedAssets.push({
              id: crypto.randomUUID(),
              designId,
              side,
              elementId: cloned.id,
              assetType: 'original_image',
              fileName: cloned.fileName || `${cloned.id}-original.png`,
              storagePath: origUp.storagePath,
              publicUrl: origUp.url,
              createdAt: now,
            });
          }
        }
        if (cloned.src && cloned.src.startsWith('data:image/')) {
          const srcUp = await uploadDesignDataUrl(
            designId,
            `assets/${side}-${cloned.id}-applied`,
            cloned.src
          );
          if (srcUp.url) {
            cloned.src = srcUp.url;
            uploadedAssets.push({
              id: crypto.randomUUID(),
              designId,
              side,
              elementId: cloned.id,
              assetType: 'uploaded_image',
              fileName: cloned.fileName || `${cloned.id}-applied.png`,
              storagePath: srcUp.storagePath,
              publicUrl: srcUp.url,
              createdAt: now,
            });
          }
        } else if (cloned.src) {
          uploadedAssets.push({
            id: crypto.randomUUID(),
            designId,
            side,
            elementId: cloned.id,
            assetType: 'uploaded_image',
            fileName: cloned.fileName || `${cloned.id}.png`,
            storagePath: '',
            publicUrl: cloned.src,
            createdAt: now,
          });
        }
      }
      out.push(cloned);
    }
    return out;
  };

  const frontElements = await processSideElements(body.frontElements, 'front');
  const backElements = await processSideElements(body.backElements, 'back');

  const status = ['Draft', 'Saved', 'Added to Bag', 'Ordered'].includes(body.status)
    ? body.status
    : 'Saved';
  const designRecord = {
    id: designId,
    ownerKey: String(body.ownerKey),
    customerUserId: body.customerUserId ? String(body.customerUserId) : undefined,
    customerName: String(body.customerName || 'Guest Designer').trim(),
    customerEmail: body.customerEmail ? String(body.customerEmail).trim() : undefined,
    customProductId: body.customProductId ? String(body.customProductId) : undefined,
    customProductName: String(body.customProductName || 'STYLEHUB Custom T-Shirt').trim(),
    colorName: String(body.colorName || 'White'),
    colorHex: String(body.colorHex || '#ffffff'),
    size: String(body.size || 'M'),
    frontElements,
    backElements,
    printSettings: body.printSettings && typeof body.printSettings === 'object' ? body.printSettings : {},
    frontPreviewUrl: frontPreviewUpload.url || '',
    backPreviewUrl: backPreviewUpload.url || '',
    basePrice: round2(Number(body.basePrice ?? 0)),
    customizationCharge: round2(Number(body.customizationCharge ?? 0)),
    totalPrice: round2(Number(body.totalPrice ?? 0)),
    status,
    orderId: body.orderId ? String(body.orderId) : undefined,
    assets: uploadedAssets,
    createdAt: body.createdAt || now,
    updatedAt: now,
  };

  if (supabaseAdmin) {
    const dbRow = {
      id: designRecord.id,
      owner_key: designRecord.ownerKey,
      customer_user_id: designRecord.customerUserId || null,
      customer_name: designRecord.customerName,
      customer_email: designRecord.customerEmail || null,
      custom_product_id: designRecord.customProductId || null,
      custom_product_name: designRecord.customProductName,
      color_name: designRecord.colorName,
      color_hex: designRecord.colorHex,
      size: designRecord.size,
      front_elements: designRecord.frontElements,
      back_elements: designRecord.backElements,
      print_settings: designRecord.printSettings,
      front_preview_url: designRecord.frontPreviewUrl || null,
      back_preview_url: designRecord.backPreviewUrl || null,
      base_price: designRecord.basePrice,
      customization_charge: designRecord.customizationCharge,
      total_price: designRecord.totalPrice,
      status: designRecord.status,
      order_id: designRecord.orderId || null,
    };

    const { data, error } = await supabaseAdmin
      .from('customer_custom_designs')
      .upsert(dbRow, { onConflict: 'id' })
      .select('*')
      .single();

    if (!error && data) {
      if (uploadedAssets.length > 0) {
        await supabaseAdmin.from('customer_design_assets').delete().eq('design_id', designId);
        await supabaseAdmin.from('customer_design_assets').insert(
          uploadedAssets.map((a) => ({
            design_id: designId,
            side: a.side,
            element_id: a.elementId,
            asset_type: a.assetType,
            file_name: a.fileName || null,
            storage_path: a.storagePath || null,
            public_url: a.publicUrl,
          }))
        );
      }
      return {
        design: mapDbCustomerDesignRow(data, uploadedAssets),
        isNew,
        storageMode: 'supabase',
        schemaMissing: false,
      };
    }

    if (error && !isMissingRelationError(error)) {
      throw new Error(error.message || 'Failed to save customer design to Supabase.');
    }
  }

  const local = readLocalCustomerDesigns();
  const idx = local.findIndex((d) => d.id === designId);
  if (idx >= 0) local[idx] = { ...local[idx], ...designRecord };
  else local.unshift(designRecord);
  writeLocalCustomerDesigns(local);

  return { design: designRecord, isNew, storageMode: 'local-fallback', schemaMissing: true };
}

async function listCustomerDesignsFromStore({
  ownerKey = '',
  adminView = false,
  statusFilter = '',
  qFilter = '',
  dateFrom = '',
  dateTo = '',
} = {}) {
  const applyFilters = (items) => {
    return items.filter((d) => {
      if (!adminView && d.ownerKey !== ownerKey) return false;
      if (statusFilter && statusFilter !== 'All' && d.status !== statusFilter) return false;
      if (qFilter) {
        const q = qFilter.trim().toLowerCase();
        const hay = `${d.id} ${d.customerName} ${d.customerEmail || ''} ${d.customProductName} ${d.orderId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (dateFrom && d.createdAt.slice(0, 10) < dateFrom) return false;
      if (dateTo && d.createdAt.slice(0, 10) > dateTo) return false;
      return true;
    });
  };

  if (supabaseAdmin) {
    let query = supabaseAdmin
      .from('customer_custom_designs')
      .select('*')
      .order('updated_at', { ascending: false });
    if (!adminView && ownerKey) {
      query = query.eq('owner_key', ownerKey);
    }
    const { data, error } = await query;
    if (!error && Array.isArray(data)) {
      const ids = data.map((r) => r.id);
      let assetsByDesign = new Map();
      if (ids.length > 0) {
        const { data: assetRows } = await supabaseAdmin
          .from('customer_design_assets')
          .select('*')
          .in('design_id', ids);
        if (Array.isArray(assetRows)) {
          for (const ar of assetRows) {
            const list = assetsByDesign.get(ar.design_id) || [];
            list.push({
              id: String(ar.id),
              designId: String(ar.design_id),
              side: ar.side,
              elementId: ar.element_id,
              assetType: ar.asset_type,
              fileName: ar.file_name || undefined,
              storagePath: ar.storage_path || undefined,
              publicUrl: ar.public_url,
              createdAt: ar.created_at,
            });
            assetsByDesign.set(ar.design_id, list);
          }
        }
      }
      const mapped = data.map((r) => mapDbCustomerDesignRow(r, assetsByDesign.get(r.id) || []));
      return { designs: applyFilters(mapped), storageMode: 'supabase', schemaMissing: false };
    }
    if (error && !isMissingRelationError(error)) {
      throw new Error(error.message || 'Failed to load customer designs from Supabase.');
    }
  }

  const local = readLocalCustomerDesigns();
  return { designs: applyFilters(local), storageMode: 'local-fallback', schemaMissing: true };
}

async function getCustomerDesignById(designId) {
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('customer_custom_designs')
      .select('*')
      .eq('id', designId)
      .maybeSingle();
    if (!error && data) {
      const { data: assetRows } = await supabaseAdmin
        .from('customer_design_assets')
        .select('*')
        .eq('design_id', designId);
      const assets = Array.isArray(assetRows)
        ? assetRows.map((ar) => ({
            id: String(ar.id),
            designId: String(ar.design_id),
            side: ar.side,
            elementId: ar.element_id,
            assetType: ar.asset_type,
            fileName: ar.file_name || undefined,
            storagePath: ar.storage_path || undefined,
            publicUrl: ar.public_url,
            createdAt: ar.created_at,
          }))
        : [];
      return { design: mapDbCustomerDesignRow(data, assets), storageMode: 'supabase', schemaMissing: false };
    }
    if (!error && !data) {
      return { design: null, storageMode: 'supabase', schemaMissing: false };
    }
    if (error && !isMissingRelationError(error)) {
      throw new Error(error.message);
    }
  }

  const local = readLocalCustomerDesigns();
  return {
    design: local.find((d) => d.id === designId) || null,
    storageMode: 'local-fallback',
    schemaMissing: true,
  };
}

async function updateCustomerDesignAdmin(designId, body) {
  const patch = {};
  if (body.status && VALID_DESIGN_STATUSES.includes(body.status)) {
    patch.status = body.status;
  }
  if (body.adminNotes !== undefined) {
    patch.adminNotes = String(body.adminNotes || '');
  }

  if (supabaseAdmin) {
    const dbPatch = {};
    if (patch.status) dbPatch.status = patch.status;
    if (patch.adminNotes !== undefined) dbPatch.admin_notes = patch.adminNotes;

    const { data, error } = await supabaseAdmin
      .from('customer_custom_designs')
      .update(dbPatch)
      .eq('id', designId)
      .select('*')
      .maybeSingle();
    if (!error && data) {
      const full = await getCustomerDesignById(designId);
      return { design: full.design, storageMode: 'supabase', schemaMissing: false };
    }
    if (!error && !data) {
      return { design: null, storageMode: 'supabase', schemaMissing: false };
    }
    if (error && !isMissingRelationError(error)) {
      throw new Error(error.message || 'Failed to update customer design.');
    }
  }

  const local = readLocalCustomerDesigns();
  const idx = local.findIndex((d) => d.id === designId);
  if (idx < 0) return { design: null, storageMode: 'local-fallback', schemaMissing: true };
  local[idx] = { ...local[idx], ...patch, updatedAt: new Date().toISOString() };
  writeLocalCustomerDesigns(local);
  return { design: local[idx], storageMode: 'local-fallback', schemaMissing: true };
}

async function linkSavedDesignsToOrder(order) {
  if (!order || !Array.isArray(order.items)) return;
  const designIds = Array.from(
    new Set(order.items.map((it) => it?.savedDesignId).filter(Boolean))
  );
  if (designIds.length === 0) return;

  for (const designId of designIds) {
    if (supabaseAdmin) {
      const { error } = await supabaseAdmin
        .from('customer_custom_designs')
        .update({ status: 'Ordered', order_id: order.id })
        .eq('id', designId);
      if (!error) continue;
      if (error && !isMissingRelationError(error)) {
        console.warn('[payment-server] Failed to link design to order:', error.message);
        continue;
      }
    }
    const local = readLocalCustomerDesigns();
    const idx = local.findIndex((d) => d.id === designId);
    if (idx >= 0) {
      local[idx] = {
        ...local[idx],
        status: 'Ordered',
        orderId: order.id,
        updatedAt: new Date().toISOString(),
      };
      writeLocalCustomerDesigns(local);
    }
  }
}

// ===================== ADMIN ORDER MANAGEMENT & STOCK MANAGEMENT HELPERS =====================
const STOCK_LEDGER_FILE = path.join(__dirname, '.data', 'stock_ledger.json');
const VARIANT_STOCK_FILE = path.join(__dirname, '.data', 'variant_stock.json');
const VALID_ORDER_STATUSES = [
  'Pending Payment',
  'Confirmed',
  'Packed',
  'Shipped',
  'Delivered',
  'Cancelled',
];

function readJsonMapFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return {};
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeJsonMapFile(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function mapSupabaseOrderToAdmin(row) {
  const paymentMethod = String(row.payment_method || 'Online');
  const inferredPaymentStatus =
    row.payment_status ||
    (row.payment_id || row.razorpay_payment_id
      ? 'paid'
      : paymentMethod.toLowerCase().includes('cod') || paymentMethod.toLowerCase().includes('cash')
      ? 'cod_pending'
      : 'pending');
  return {
    id: String(row.id),
    date: row.created_at ? String(row.created_at).slice(0, 10) : new Date().toISOString().slice(0, 10),
    createdAt: row.created_at || new Date().toISOString(),
    status: row.order_status || row.status || 'Confirmed',
    customerName: row.customer_name || row.shipping_address?.fullName || row.address?.fullName || 'Customer',
    customerEmail: row.customer_email || undefined,
    customerPhone: row.customer_phone || row.shipping_address?.mobile || row.address?.mobile || '',
    items: Array.isArray(row.items) ? row.items : [],
    address: row.shipping_address || row.address || {},
    paymentMethod,
    paymentProvider: row.payment_provider || undefined,
    paymentStatus: inferredPaymentStatus,
    razorpayOrderId: row.razorpay_order_id || row.order_id || undefined,
    razorpayPaymentId: row.razorpay_payment_id || row.payment_id || undefined,
    subtotal: Number(row.subtotal ?? row.amount ?? 0),
    discount: Number(row.discount ?? 0),
    couponDiscount: Number(row.coupon_discount ?? 0),
    deliveryFee: Number(row.delivery_fee ?? 0),
    total: Number(row.total ?? row.amount ?? 0),
    estimatedDelivery: row.estimated_delivery || '',
  };
}

async function applyOrderStockDeduction(order) {
  if (!order || !order.id || !Array.isArray(order.items) || order.items.length === 0) return { deducted: false };
  if (order.status === 'Cancelled') return { deducted: false };

  const ledger = readJsonMapFile(STOCK_LEDGER_FILE);
  if (ledger[order.id]?.deducted && !ledger[order.id]?.restored) {
    return { deducted: true, duplicate: true };
  }

  const variantMap = readJsonMapFile(VARIANT_STOCK_FILE);
  const applied = [];

  for (const item of order.items) {
    const qty = Math.max(1, Number(item.quantity || 1));
    if (item.isCustom) {
      // Custom T-shirts deduct from custom_tshirt_products if customProductId is tracked
      if (supabaseAdmin && item.customProductId) {
        const { data: ct } = await supabaseAdmin
          .from('custom_tshirt_products')
          .select('id, stock_count')
          .eq('id', item.customProductId)
          .maybeSingle();
        if (ct) {
          const nextStock = Math.max(0, Number(ct.stock_count || 0) - qty);
          await supabaseAdmin
            .from('custom_tshirt_products')
            .update({ stock_count: nextStock, is_in_stock: nextStock > 0 })
            .eq('id', ct.id);
          applied.push({ table: 'custom_tshirt_products', id: ct.id, qty, variantKey: `${item.size}|${item.color}` });
        }
      }
      continue;
    }

    if (supabaseAdmin) {
      const { data: prod } = await supabaseAdmin
        .from('product')
        .select('id, name, stock')
        .ilike('name', String(item.name || '').trim())
        .maybeSingle();
      if (prod && prod.stock !== null && prod.stock !== undefined) {
        const nextStock = Math.max(0, Number(prod.stock) - qty);
        await supabaseAdmin
          .from('product')
          .update({ stock: nextStock })
          .eq('id', prod.id);
        const vKey = `${item.size || 'One Size'}|${item.color || 'Default'}`;
        if (variantMap[String(prod.id)] && typeof variantMap[String(prod.id)][vKey] === 'number') {
          variantMap[String(prod.id)][vKey] = Math.max(0, variantMap[String(prod.id)][vKey] - qty);
        }
        applied.push({ table: 'product', id: String(prod.id), qty, variantKey: vKey });
      }
    }
  }

  writeJsonMapFile(VARIANT_STOCK_FILE, variantMap);
  ledger[order.id] = {
    deducted: true,
    restored: false,
    items: applied,
    updatedAt: new Date().toISOString(),
  };
  writeJsonMapFile(STOCK_LEDGER_FILE, ledger);
  return { deducted: true, applied };
}

async function restoreOrderStock(order) {
  if (!order || !order.id) return { restored: false };
  const ledger = readJsonMapFile(STOCK_LEDGER_FILE);
  const entry = ledger[order.id];
  if (!entry || !entry.deducted || entry.restored) {
    return { restored: false };
  }

  const variantMap = readJsonMapFile(VARIANT_STOCK_FILE);
  for (const adj of entry.items || []) {
    const qty = Math.max(1, Number(adj.qty || 1));
    if (adj.table === 'custom_tshirt_products' && supabaseAdmin) {
      const { data: ct } = await supabaseAdmin
        .from('custom_tshirt_products')
        .select('id, stock_count')
        .eq('id', adj.id)
        .maybeSingle();
      if (ct) {
        const nextStock = Number(ct.stock_count || 0) + qty;
        await supabaseAdmin
          .from('custom_tshirt_products')
          .update({ stock_count: nextStock, is_in_stock: nextStock > 0 })
          .eq('id', ct.id);
      }
    } else if (adj.table === 'product' && supabaseAdmin) {
      const { data: prod } = await supabaseAdmin
        .from('product')
        .select('id, stock')
        .eq('id', adj.id)
        .maybeSingle();
      if (prod) {
        const nextStock = Number(prod.stock || 0) + qty;
        await supabaseAdmin.from('product').update({ stock: nextStock }).eq('id', prod.id);
        if (adj.variantKey && variantMap[String(prod.id)] && typeof variantMap[String(prod.id)][adj.variantKey] === 'number') {
          variantMap[String(prod.id)][adj.variantKey] += qty;
        }
      }
    }
  }

  writeJsonMapFile(VARIANT_STOCK_FILE, variantMap);
  ledger[order.id] = {
    ...entry,
    restored: true,
    restoredAt: new Date().toISOString(),
  };
  writeJsonMapFile(STOCK_LEDGER_FILE, ledger);
  return { restored: true };
}

async function listAdminOrdersFromStore({ status = '', paymentStatus = '', q = '' } = {}) {
  const byId = new Map();

  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && Array.isArray(data)) {
      for (const row of data) {
        const mapped = mapSupabaseOrderToAdmin(row);
        byId.set(mapped.id, mapped);
      }
    }
  }

  for (const regOrder of orderRegistry.values()) {
    if (!byId.has(regOrder.id)) {
      byId.set(regOrder.id, {
        ...regOrder,
        customerName: regOrder.address?.fullName || 'Customer',
        customerPhone: regOrder.address?.mobile || '',
        createdAt: regOrder.date || new Date().toISOString(),
      });
    }
  }

  const allOrders = Array.from(byId.values());
  const filtered = allOrders.filter((o) => {
    if (status && status !== 'All' && o.status !== status) return false;
    if (
      paymentStatus &&
      paymentStatus !== 'All' &&
      String(o.paymentStatus || '').toLowerCase() !== paymentStatus.toLowerCase()
    ) {
      return false;
    }
    if (q) {
      const needle = q.trim().toLowerCase();
      const itemNames = (o.items || []).map((i) => i.name).join(' ');
      const hay = `${o.id} ${o.customerName} ${o.customerEmail || ''} ${o.customerPhone} ${itemNames}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });

  const summary = {
    totalOrders: allOrders.length,
    confirmedCount: allOrders.filter((o) => ['Confirmed', 'Packed', 'Shipped', 'Delivered'].includes(o.status)).length,
    paidCount: allOrders.filter((o) => o.paymentStatus === 'paid').length,
    cancelledCount: allOrders.filter((o) => o.status === 'Cancelled').length,
  };

  return { orders: filtered, summary };
}

async function updateAdminOrderStatusInStore(orderId, nextStatus) {
  if (!orderId || !VALID_ORDER_STATUSES.includes(nextStatus)) {
    return { ok: false, statusCode: 400, error: 'Valid order ID and order status are required.' };
  }

  let existingOrder = null;
  let dbMatchCol = /^\d+$/.test(orderId) ? 'id' : 'order_id';
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('orders')
      .select('*')
      .eq(dbMatchCol, orderId)
      .maybeSingle();
    if (!error && data) {
      existingOrder = mapSupabaseOrderToAdmin(data);
    }
  }
  if (!existingOrder && orderRegistry.has(orderId)) {
    existingOrder = orderRegistry.get(orderId);
  }
  if (!existingOrder) {
    return { ok: false, statusCode: 404, error: 'Order not found.' };
  }

  const prevStatus = existingOrder.status;
  if (supabaseAdmin) {
    const { error } = await supabaseAdmin
      .from('orders')
      .update({ order_status: nextStatus })
      .eq(dbMatchCol, orderId);
    if (error) {
      const msg = String(error.message || '');
      if (msg.includes('order_status') || error.code === 'PGRST204') {
        const { error: statusErr } = await supabaseAdmin
          .from('orders')
          .update({ status: nextStatus })
          .eq(dbMatchCol, orderId);
        if (statusErr && statusErr.code !== '22P02' && !String(statusErr.message || '').includes('0 rows')) {
          return { ok: false, statusCode: 500, error: statusErr.message || 'Failed to update order status.' };
        }
      } else if (error.code !== '22P02') {
        return { ok: false, statusCode: 500, error: error.message || 'Failed to update order status.' };
      }
    }
  }
  if (orderRegistry.has(orderId)) {
    orderRegistry.set(orderId, { ...orderRegistry.get(orderId), status: nextStatus });
  }

  let stockRestored = false;
  let stockDeducted = false;
  if (nextStatus === 'Cancelled' && prevStatus !== 'Cancelled') {
    const res = await restoreOrderStock(existingOrder);
    stockRestored = Boolean(res.restored);
  } else if (prevStatus === 'Cancelled' && nextStatus !== 'Cancelled') {
    const res = await applyOrderStockDeduction({ ...existingOrder, status: nextStatus });
    stockDeducted = Boolean(res.deducted);
  }

  return {
    ok: true,
    order: { ...existingOrder, status: nextStatus },
    stockRestored,
    stockDeducted,
  };
}

async function listAdminInventory({ status = '', q = '' } = {}) {
  const soldByProductName = new Map();
  const soldByCustomId = new Map();

  const seenOrderIds = new Set();
  const processOrderForSold = (ord) => {
    if (!ord || (ord.id && seenOrderIds.has(ord.id))) return;
    if (ord.id) seenOrderIds.add(ord.id);
    const st = ord.order_status || ord.status;
    if (st === 'Cancelled') return;
    const items = Array.isArray(ord.items) ? ord.items : [];
    for (const it of items) {
      const qty = Math.max(1, Number(it?.quantity || 1));
      if (it?.customProductId) {
        soldByCustomId.set(it.customProductId, (soldByCustomId.get(it.customProductId) || 0) + qty);
      } else if (it?.name) {
        const key = String(it.name).trim().toLowerCase();
        soldByProductName.set(key, (soldByProductName.get(key) || 0) + qty);
      }
    }
  };

  if (supabaseAdmin) {
    const { data: orderRows } = await supabaseAdmin.from('orders').select('*');
    if (Array.isArray(orderRows)) {
      for (const ord of orderRows) {
        processOrderForSold(ord);
      }
    }
  }
  for (const regOrd of orderRegistry.values()) {
    processOrderForSold(regOrd);
  }

  const variantMap = readJsonMapFile(VARIANT_STOCK_FILE);
  const items = [];

  if (supabaseAdmin) {
    const { data: catRows } = await supabaseAdmin
      .from('product')
      .select('id, name, category, price, image_url, stock')
      .order('id', { ascending: true });
    if (Array.isArray(catRows)) {
      for (const row of catRows) {
        const remaining = Math.max(0, Number(row.stock ?? 0));
        const sold = soldByProductName.get(String(row.name || '').trim().toLowerCase()) || 0;
        const stockStatus =
          remaining === 0 ? 'Out of Stock' : remaining <= 10 ? 'Low Stock' : 'In Stock';
        items.push({
          id: `product:${row.id}`,
          rawId: String(row.id),
          source: 'catalog',
          name: String(row.name || ''),
          category: String(row.category || 'apparel'),
          imageUrl: row.image_url || '',
          price: Number(row.price ?? 0),
          remainingStock: remaining,
          soldQuantity: sold,
          totalStock: remaining + sold,
          status: stockStatus,
          variants: variantMap[String(row.id)] || {},
        });
      }
    }

    const { data: ctRows } = await supabaseAdmin
      .from('custom_tshirt_products')
      .select('id, name, base_price, front_image_url, stock_count, sizes, colors')
      .order('created_at', { ascending: false });
    if (Array.isArray(ctRows)) {
      for (const row of ctRows) {
        const remaining = Math.max(0, Number(row.stock_count ?? 0));
        const sold = soldByCustomId.get(String(row.id)) || 0;
        const stockStatus =
          remaining === 0 ? 'Out of Stock' : remaining <= 10 ? 'Low Stock' : 'In Stock';
        items.push({
          id: `custom:${row.id}`,
          rawId: String(row.id),
          source: 'custom_tshirt',
          name: String(row.name || ''),
          category: 'Custom T-Shirt',
          imageUrl: row.front_image_url || '/images/mockups/tshirt-front-studio.jpg',
          price: Number(row.base_price ?? 0),
          remainingStock: remaining,
          soldQuantity: sold,
          totalStock: remaining + sold,
          status: stockStatus,
          sizes: Array.isArray(row.sizes) ? row.sizes : [],
          colors: Array.isArray(row.colors) ? row.colors.map((c) => c.name) : [],
          variants: variantMap[String(row.id)] || {},
        });
      }
    }
  }

  const filtered = items.filter((it) => {
    if (status && status !== 'All' && it.status !== status) return false;
    if (q) {
      const needle = q.trim().toLowerCase();
      if (!`${it.name} ${it.category}`.toLowerCase().includes(needle)) return false;
    }
    return true;
  });

  const summary = {
    totalSkus: items.length,
    inStockCount: items.filter((i) => i.status === 'In Stock').length,
    lowStockCount: items.filter((i) => i.status === 'Low Stock').length,
    outOfStockCount: items.filter((i) => i.status === 'Out of Stock').length,
  };

  return { items: filtered, summary };
}

async function updateAdminInventoryStock(targetId, body) {
  const newStock = Math.max(0, Math.floor(Number(body.stock)));
  if (!Number.isFinite(newStock)) {
    return { ok: false, statusCode: 400, error: 'Valid stock quantity is required.' };
  }

  const [source, rawId] = targetId.includes(':') ? targetId.split(':') : ['catalog', targetId];
  if (!rawId) return { ok: false, statusCode: 400, error: 'Invalid inventory ID.' };

  if (source === 'custom' && supabaseAdmin) {
    const { error } = await supabaseAdmin
      .from('custom_tshirt_products')
      .update({ stock_count: newStock, is_in_stock: newStock > 0 })
      .eq('id', rawId);
    if (error) return { ok: false, statusCode: 500, error: error.message };
  } else if (supabaseAdmin) {
    const { error } = await supabaseAdmin
      .from('product')
      .update({ stock: newStock })
      .eq('id', rawId);
    if (error) return { ok: false, statusCode: 500, error: error.message };
  }

  if (body.variants && typeof body.variants === 'object') {
    const variantMap = readJsonMapFile(VARIANT_STOCK_FILE);
    variantMap[rawId] = body.variants;
    writeJsonMapFile(VARIANT_STOCK_FILE, variantMap);
  }

  return { ok: true, id: targetId, stock: newStock };
}

// ===================== PRODUCT REVIEWS HELPERS =====================
const LOCAL_REVIEWS_FILE = path.join(__dirname, '.data', 'product_reviews.json');

function readLocalReviews() {
  try {
    if (!fs.existsSync(LOCAL_REVIEWS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(LOCAL_REVIEWS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalReviews(items) {
  fs.mkdirSync(path.dirname(LOCAL_REVIEWS_FILE), { recursive: true });
  fs.writeFileSync(LOCAL_REVIEWS_FILE, JSON.stringify(items, null, 2), 'utf8');
}

function computeReviewStats(reviews) {
  const totalReviews = reviews.length;
  if (totalReviews === 0) return { averageRating: 0, totalReviews: 0 };
  const sum = reviews.reduce((acc, r) => acc + Number(r.rating || 0), 0);
  return {
    averageRating: Math.round((sum / totalReviews) * 10) / 10,
    totalReviews,
  };
}

function mapReviewRow(row) {
  return {
    id: String(row.id),
    productId: String(row.product_id || row.productId || ''),
    productSlug: String(row.product_slug || row.productSlug || ''),
    productName: String(row.product_name || row.productName || ''),
    author: String(row.customer_name || row.author || 'Verified Buyer'),
    customerEmail: row.customer_email || row.customerEmail || undefined,
    orderId: row.order_id || row.orderId || undefined,
    rating: Number(row.rating || 5),
    title: String(row.title || ''),
    comment: String(row.comment || ''),
    verified: Boolean(row.verified ?? true),
    date: row.created_at
      ? String(row.created_at).slice(0, 10)
      : row.date || new Date().toISOString().slice(0, 10),
  };
}

async function findVerifiedPurchaseOrder({ customerEmail, customerName, productId, productName }) {
  const emailNeedle = String(customerEmail || '').trim().toLowerCase();
  const nameNeedle = String(customerName || '').trim().toLowerCase();
  const pidNeedle = String(productId || '').trim().toLowerCase();
  const pnameNeedle = String(productName || '').trim().toLowerCase();

  const matchesOrder = (ord) => {
    if (!ord) return false;
    const status = String(ord.order_status || ord.status || '').trim();
    if (status === 'Cancelled' || status === 'Pending Payment') return false;
    const pStatus = String(ord.payment_status || '').trim().toLowerCase();
    if (pStatus === 'failed' || pStatus === 'cancelled') return false;

    const ordEmail = String(ord.customer_email || ord.customerEmail || '').trim().toLowerCase();
    const ordName = String(
      ord.customer_name || ord.shipping_address?.fullName || ord.address?.fullName || ''
    )
      .trim()
      .toLowerCase();

    const customerMatches =
      (emailNeedle && ordEmail && ordEmail === emailNeedle) ||
      (nameNeedle && ordName && ordName === nameNeedle);
    if (!customerMatches) return false;

    const items = Array.isArray(ord.items) ? ord.items : [];
    return items.some((it) => {
      const itId = String(it?.productId || '').trim().toLowerCase();
      const itName = String(it?.name || '').trim().toLowerCase();
      return (pidNeedle && itId === pidNeedle) || (pnameNeedle && itName === pnameNeedle);
    });
  };

  for (const regOrder of orderRegistry.values()) {
    if (matchesOrder(regOrder)) {
      return String(regOrder.id);
    }
  }

  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && Array.isArray(data)) {
      for (const row of data) {
        if (matchesOrder(row)) {
          return String(row.order_id || row.id);
        }
      }
    }
  }

  return null;
}

async function getReviewsSummaryFromStore() {
  let all = [];
  let schemaMissing = false;

  if (supabaseReader) {
    const { data, error } = await supabaseReader
      .from('product_reviews')
      .select('id, product_id, product_slug, rating');
    if (!error && Array.isArray(data)) {
      all = data.map(mapReviewRow);
    } else if (error && isMissingRelationError(error)) {
      schemaMissing = true;
      all = readLocalReviews().map(mapReviewRow);
    }
  } else {
    schemaMissing = true;
    all = readLocalReviews().map(mapReviewRow);
  }

  const grouped = new Map();
  for (const r of all) {
    if (!r.productId) continue;
    const list = grouped.get(r.productId) || [];
    list.push(r);
    grouped.set(r.productId, list);
  }

  const summary = {};
  for (const [pid, list] of grouped.entries()) {
    summary[pid] = computeReviewStats(list);
  }
  return { summary, schemaMissing };
}

async function listProductReviewsFromStore({ productId, productSlug, customerEmail }) {
  let reviews = [];
  let storageMode = 'supabase';
  let schemaMissing = false;

  if (supabaseReader) {
    const { data, error } = await supabaseReader
      .from('product_reviews')
      .select('*')
      .or(
        [
          productId ? `product_id.eq.${productId}` : '',
          productSlug ? `product_slug.eq.${productSlug}` : '',
        ]
          .filter(Boolean)
          .join(',')
      )
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      reviews = data.map(mapReviewRow);
    } else if (error && isMissingRelationError(error)) {
      schemaMissing = true;
      storageMode = 'local-fallback';
      reviews = readLocalReviews()
        .map(mapReviewRow)
        .filter(
          (r) =>
            (productId && r.productId === productId) ||
            (productSlug && r.productSlug === productSlug)
        );
    } else if (error) {
      throw new Error(error.message || 'Failed to load reviews.');
    }
  } else {
    schemaMissing = true;
    storageMode = 'local-fallback';
    reviews = readLocalReviews()
      .map(mapReviewRow)
      .filter(
        (r) =>
          (productId && r.productId === productId) ||
          (productSlug && r.productSlug === productSlug)
      );
  }

  const stats = computeReviewStats(reviews);
  return {
    reviews: reviews.map(({ customerEmail: _omit, ...safe }) => safe),
    ...stats,
    storageMode,
    schemaMissing,
    hasReviewed: customerEmail
      ? reviews.some(
          (r) =>
            String(r.customerEmail || '').toLowerCase() ===
            String(customerEmail).trim().toLowerCase()
        )
      : false,
  };
}

async function createVerifiedProductReview(body) {
  const productId = String(body?.productId || '').trim();
  const productSlug = String(body?.productSlug || '').trim();
  const productName = String(body?.productName || '').trim();
  const customerName = String(body?.customerName || '').trim();
  const customerEmail = String(body?.customerEmail || '').trim().toLowerCase();
  const rating = Number(body?.rating);
  const title = String(body?.title || '').trim();
  const comment = String(body?.comment || '').trim();

  if (!productId || !productSlug) {
    return { ok: false, statusCode: 400, error: 'Product information is required.' };
  }
  if (!customerName || !customerEmail || !customerEmail.includes('@')) {
    return { ok: false, statusCode: 400, error: 'Please sign in with your customer email to submit a review.' };
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, statusCode: 400, error: 'Please select a star rating between 1 and 5.' };
  }
  if (title.length < 3 || comment.length < 8) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Please enter a review title (min 3 chars) and comment (min 8 chars).',
    };
  }

  const verifiedOrderId = await findVerifiedPurchaseOrder({
    customerEmail,
    customerName,
    productId,
    productName,
  });

  if (!verifiedOrderId) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Only verified customers who purchased this product can submit a review.',
    };
  }

  if (supabaseAdmin) {
    const { data: existing } = await supabaseAdmin
      .from('product_reviews')
      .select('id')
      .eq('product_id', productId)
      .ilike('customer_email', customerEmail)
      .maybeSingle();
    if (existing) {
      return { ok: false, statusCode: 409, error: 'You have already reviewed this product.' };
    }

    const { data: inserted, error } = await supabaseAdmin
      .from('product_reviews')
      .insert({
        product_id: productId,
        product_slug: productSlug,
        product_name: productName || productSlug,
        customer_name: customerName,
        customer_email: customerEmail,
        order_id: verifiedOrderId,
        rating,
        title,
        comment,
        verified: true,
      })
      .select('*')
      .single();

    if (!error && inserted) {
      const updated = await listProductReviewsFromStore({ productId, productSlug });
      return {
        ok: true,
        review: mapReviewRow(inserted),
        averageRating: updated.averageRating,
        totalReviews: updated.totalReviews,
        storageMode: 'supabase',
        schemaMissing: false,
      };
    }

    if (error && !isMissingRelationError(error)) {
      return { ok: false, statusCode: 500, error: error.message || 'Failed to save review.' };
    }
  }

  const local = readLocalReviews();
  if (
    local.some(
      (r) =>
        r.productId === productId &&
        String(r.customerEmail || '').toLowerCase() === customerEmail
    )
  ) {
    return { ok: false, statusCode: 409, error: 'You have already reviewed this product.' };
  }

  const newReview = {
    id: crypto.randomUUID(),
    productId,
    productSlug,
    productName: productName || productSlug,
    customerName,
    customerEmail,
    orderId: verifiedOrderId,
    rating,
    title,
    comment,
    verified: true,
    createdAt: new Date().toISOString(),
  };
  local.unshift({
    ...newReview,
    customer_name: customerName,
    customer_email: customerEmail,
    product_id: productId,
    product_slug: productSlug,
    product_name: productName || productSlug,
    order_id: verifiedOrderId,
    created_at: newReview.createdAt,
  });
  writeLocalReviews(local);
  const updated = await listProductReviewsFromStore({ productId, productSlug });
  return {
    ok: true,
    review: mapReviewRow(local[0]),
    averageRating: updated.averageRating,
    totalReviews: updated.totalReviews,
    storageMode: 'local-fallback',
    schemaMissing: true,
  };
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
