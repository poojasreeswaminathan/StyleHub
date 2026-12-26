import { Address, Order, OrderItem, PaymentOptionId, PaymentStatus } from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

const apiUrl = (path: string) => `${API_BASE}${path}`;

export interface PaymentHealth {
  ok: boolean;
  razorpayConfigured: boolean;
  mode: 'test' | 'live';
  supabaseOrdersConfigured: boolean;
  webhookConfigured: boolean;
}

export interface CreateOrderRequest {
  items: OrderItem[];
  address: Address;
  paymentOption: Exclude<PaymentOptionId, 'cod'>;
  couponCode?: string | null;
  customerEmail?: string;
}

export interface CreateOrderResponse {
  orderId: string;
  razorpayOrderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
  mode: 'test' | 'live';
  paymentOption: Exclude<PaymentOptionId, 'cod'>;
  paymentMethodLabel: string;
  estimatedDelivery: string;
  breakdown: {
    subtotal: number;
    discount: number;
    couponCode: string | null;
    couponDiscount: number;
    deliveryFee: number;
    total: number;
    amountPaise: number;
  };
  supabaseSaved: boolean;
  supabaseWarning?: string;
}

export interface VerifyPaymentRequest {
  orderId: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface VerifyPaymentResponse {
  verified: boolean;
  order?: Order;
  supabaseSaved?: boolean;
  supabaseWarning?: string;
  error?: string;
}

export interface CodOrderRequest {
  items: OrderItem[];
  address: Address;
  couponCode?: string | null;
  customerEmail?: string;
}

export interface CodOrderResponse {
  ok: boolean;
  order: Order;
  supabaseSaved: boolean;
  supabaseWarning?: string;
}

interface RazorpayHandlerResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayFailureResponse {
  error?: {
    code?: string;
    description?: string;
    source?: string;
    step?: string;
    reason?: string;
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: 'payment.failed', cb: (res: RazorpayFailureResponse) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let razorpayScriptPromise: Promise<boolean> | null = null;

export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => {
        razorpayScriptPromise = null;
        resolve(false);
      };
      document.body.appendChild(script);
    });
  }
  return razorpayScriptPromise;
}

async function parseApiResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `Payment server error (HTTP ${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export async function getPaymentHealth(): Promise<PaymentHealth | null> {
  try {
    const res = await fetch(apiUrl('/api/health'));
    if (!res.ok) return null;
    return (await res.json()) as PaymentHealth;
  } catch {
    return null;
  }
}

export async function createRazorpayOrder(
  payload: CreateOrderRequest
): Promise<CreateOrderResponse> {
  const res = await fetch(apiUrl('/api/payments/create-order'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<CreateOrderResponse>(res);
}

export async function verifyRazorpayPayment(
  payload: VerifyPaymentRequest
): Promise<VerifyPaymentResponse> {
  const res = await fetch(apiUrl('/api/payments/verify'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<VerifyPaymentResponse>(res);
}

export async function reportPaymentOutcome(
  orderId: string,
  status: Extract<PaymentStatus, 'failed' | 'cancelled'>,
  reason?: string
): Promise<void> {
  try {
    await fetch(apiUrl('/api/payments/status'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, status, reason }),
    });
  } catch {
    // Non-fatal best-effort reporting for failed/cancelled attempts
  }
}

export async function createCodOrder(payload: CodOrderRequest): Promise<CodOrderResponse> {
  const res = await fetch(apiUrl('/api/orders/cod'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<CodOrderResponse>(res);
}

interface LaunchRazorpayParams {
  order: CreateOrderResponse;
  customer: {
    name: string;
    email?: string;
    contact: string;
  };
  onSuccess: (response: RazorpayHandlerResponse) => Promise<void>;
  onFailure: (reason: string) => void;
  onCancel: () => void;
}

function buildMethodConfig(option: Exclude<PaymentOptionId, 'cod'>) {
  if (option === 'upi' || option === 'gpay' || option === 'phonepe') {
    return {
      blocks: {
        preferred: {
          name:
            option === 'gpay'
              ? 'Pay using Google Pay / UPI'
              : option === 'phonepe'
                ? 'Pay using PhonePe / UPI'
                : 'Pay using UPI',
          instruments: [{ method: 'upi' }],
        },
        other: {
          name: 'Other Payment Methods',
          instruments: [{ method: 'card' }, { method: 'netbanking' }],
        },
      },
      sequence: ['block.preferred', 'block.other'],
      preferences: { show_default_blocks: false },
    };
  }
  if (option === 'card') {
    return {
      blocks: {
        preferred: {
          name: 'Credit / Debit Cards',
          instruments: [{ method: 'card' }],
        },
        other: {
          name: 'UPI & Net Banking',
          instruments: [{ method: 'upi' }, { method: 'netbanking' }],
        },
      },
      sequence: ['block.preferred', 'block.other'],
      preferences: { show_default_blocks: false },
    };
  }
  return {
    blocks: {
      preferred: {
        name: 'Net Banking',
        instruments: [{ method: 'netbanking' }],
      },
      other: {
        name: 'UPI & Cards',
        instruments: [{ method: 'upi' }, { method: 'card' }],
      },
    },
    sequence: ['block.preferred', 'block.other'],
    preferences: { show_default_blocks: false },
  };
}

export async function openRazorpayCheckout({
  order,
  customer,
  onSuccess,
  onFailure,
  onCancel,
}: LaunchRazorpayParams): Promise<void> {
  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    throw new Error('Unable to load Razorpay Checkout. Please check your internet connection.');
  }

  let handled = false;

  const rzp = new window.Razorpay({
    key: order.keyId,
    amount: order.amountPaise,
    currency: order.currency,
    name: 'STYLEHUB',
    description: `Order ${order.orderId}`,
    order_id: order.razorpayOrderId,
    image: '/assets/stylehub-logo.jpg',
    prefill: {
      name: customer.name,
      email: customer.email || '',
      contact: customer.contact,
    },
    config: {
      display: buildMethodConfig(order.paymentOption),
    },
    theme: {
      color: '#ff3f6c',
    },
    modal: {
      ondismiss: () => {
        if (!handled) {
          handled = true;
          onCancel();
        }
      },
    },
    handler: async (response: RazorpayHandlerResponse) => {
      handled = true;
      await onSuccess(response);
    },
  });

  rzp.on('payment.failed', (res: RazorpayFailureResponse) => {
    if (!handled) {
      handled = true;
      const reason =
        res?.error?.description || res?.error?.reason || 'Payment failed. Please try again.';
      onFailure(reason);
    }
  });

  rzp.open();
}
