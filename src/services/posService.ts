import {
  PosBill,
  PosCartItem,
  PosDiscountType,
  PosGstMode,
  PosPaperWidth,
  PosPaymentMethod,
} from '../types/pos';
import { loadRazorpayScript } from './paymentService';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const apiUrl = (path: string) => `${API_BASE}${path}`;

const LOCAL_BILLS_KEY = 'stylehub_pos_bills_v1';

export interface PosBillRequestPayload {
  idempotencyKey: string;
  customerName: string;
  customerPhone?: string;
  items: PosCartItem[];
  overallDiscountType: PosDiscountType;
  overallDiscountValue: number;
  gstRate: number;
  gstMode: PosGstMode;
  paymentMethod: PosPaymentMethod;
  amountReceived?: number;
  simulateCardResult?: 'success' | 'failed';
  paperWidth: PosPaperWidth;
  createdBy?: string;
  notes?: string;
}

export interface PosBillResponse {
  ok: boolean;
  duplicate?: boolean;
  bill: PosBill;
  stockUpdated?: boolean;
  stockUpdates?: { id: string | number; name: string; newStock: number }[];
  stockWarning?: string;
  supabaseSaved: boolean;
  supabaseWarning?: string;
}

export interface PosBillsListResponse {
  bills: PosBill[];
  supabaseConnected: boolean;
  supabaseWarning?: string;
}

export interface PosRazorpayOrderResponse {
  billId: string;
  billNumber: string;
  razorpayOrderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
  mode: 'test' | 'live';
  supabaseSaved: boolean;
  supabaseWarning?: string;
}

export interface PosRazorpayVerifyResponse {
  verified: boolean;
  bill?: PosBill;
  duplicate?: boolean;
  stockUpdated?: boolean;
  stockUpdates?: { id: string | number; name: string; newStock: number }[];
  stockWarning?: string;
  supabaseSaved?: boolean;
  supabaseWarning?: string;
  error?: string;
}

export function loadLocalPosBills(): PosBill[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_BILLS_KEY);
    return raw ? (JSON.parse(raw) as PosBill[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalPosBill(bill: PosBill): void {
  try {
    const existing = loadLocalPosBills().filter((b) => b.billNumber !== bill.billNumber);
    window.localStorage.setItem(LOCAL_BILLS_KEY, JSON.stringify([bill, ...existing].slice(0, 200)));
  } catch {
    // Ignore storage quota errors
  }
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      (data && typeof data.error === 'string' && data.error) ||
        `POS server error (HTTP ${res.status})`
    );
  }
  return data as T;
}

export function createIdempotencyKey(): string {
  return `pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function fetchPosBills(params?: {
  q?: string;
  date?: string;
}): Promise<PosBillsListResponse> {
  const search = new URLSearchParams();
  if (params?.q) search.set('q', params.q);
  if (params?.date) search.set('date', params.date);
  const qs = search.toString();

  const res = await fetch(apiUrl(`/api/pos/bills${qs ? `?${qs}` : ''}`));
  const data = await parseJson<PosBillsListResponse>(res);

  // Merge any cached local bills so history never loses items before DB migration
  const local = loadLocalPosBills();
  const seen = new Set(data.bills.map((b) => b.billNumber));
  const merged = [...data.bills];
  for (const b of local) {
    if (!seen.has(b.billNumber)) {
      if (params?.q) {
        const ql = params.q.toLowerCase();
        if (
          !b.billNumber.toLowerCase().includes(ql) &&
          !b.customerName.toLowerCase().includes(ql) &&
          !(b.customerPhone || '').includes(ql)
        ) {
          continue;
        }
      }
      if (params?.date && b.createdAt.slice(0, 10) !== params.date) continue;
      merged.push(b);
    }
  }
  merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return { ...data, bills: merged };
}

export async function createPosBill(payload: PosBillRequestPayload): Promise<PosBillResponse> {
  const res = await fetch(apiUrl('/api/pos/bills'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<PosBillResponse>(res);
  saveLocalPosBill(data.bill);
  return data;
}

export async function createPosRazorpayOrder(
  payload: PosBillRequestPayload
): Promise<PosRazorpayOrderResponse> {
  const res = await fetch(apiUrl('/api/pos/razorpay/create-order'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<PosRazorpayOrderResponse>(res);
}

export async function verifyPosRazorpayPayment(payload: {
  billNumber: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<PosRazorpayVerifyResponse> {
  const res = await fetch(apiUrl('/api/pos/razorpay/verify'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<PosRazorpayVerifyResponse>(res);
  if (data.verified && data.bill) {
    saveLocalPosBill(data.bill);
  }
  return data;
}

export async function openPosRazorpayModal(params: {
  order: PosRazorpayOrderResponse;
  customerName: string;
  customerPhone?: string;
  onSuccess: (res: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) => Promise<void>;
  onFailure: (reason: string) => void;
  onCancel: () => void;
}): Promise<void> {
  const ok = await loadRazorpayScript();
  if (!ok || !window.Razorpay) {
    throw new Error('Could not load Razorpay Checkout script. Check your internet connection.');
  }

  let settled = false;
  const rzp = new window.Razorpay({
    key: params.order.keyId,
    amount: params.order.amountPaise,
    currency: params.order.currency,
    name: 'STYLEHUB POS',
    description: `Bill ${params.order.billNumber}`,
    order_id: params.order.razorpayOrderId,
    image: '/assets/stylehub-logo.jpg',
    prefill: {
      name: params.customerName || 'Walk-in Customer',
      contact: params.customerPhone || '',
    },
    theme: { color: '#ff3f6c' },
    modal: {
      ondismiss: () => {
        if (!settled) {
          settled = true;
          params.onCancel();
        }
      },
    },
    handler: async (res: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }) => {
      settled = true;
      await params.onSuccess(res);
    },
  });

  rzp.on('payment.failed', (res) => {
    if (!settled) {
      settled = true;
      params.onFailure(res?.error?.description || res?.error?.reason || 'Payment failed.');
    }
  });

  rzp.open();
}
