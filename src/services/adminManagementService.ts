import { OrderItem, OrderStatus, PaymentStatus } from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const apiUrl = (path: string) => `${API_BASE}${path}`;

export interface AdminManagedOrder {
  id: string;
  date: string;
  createdAt: string;
  status: OrderStatus;
  customerName: string;
  customerEmail?: string;
  customerPhone: string;
  items: OrderItem[];
  address: {
    fullName?: string;
    mobile?: string;
    pincode?: string;
    city?: string;
    state?: string;
    addressLine?: string;
    locality?: string;
  };
  paymentMethod: string;
  paymentProvider?: 'razorpay' | 'cod';
  paymentStatus: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  subtotal: number;
  discount: number;
  couponDiscount: number;
  deliveryFee: number;
  total: number;
  estimatedDelivery: string;
}

export interface AdminOrdersResponse {
  orders: AdminManagedOrder[];
  summary: {
    totalOrders: number;
    confirmedCount: number;
    paidCount: number;
    cancelledCount: number;
  };
}

export interface AdminInventoryItem {
  id: string;
  rawId: string;
  source: 'catalog' | 'custom_tshirt';
  name: string;
  category: string;
  imageUrl: string;
  price: number;
  remainingStock: number;
  soldQuantity: number;
  totalStock: number;
  status: 'In Stock' | 'Low Stock' | 'Out of Stock';
  sizes?: string[];
  colors?: string[];
  variants: Record<string, number>;
}

export interface AdminInventoryResponse {
  items: AdminInventoryItem[];
  summary: {
    totalSkus: number;
    inStockCount: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
}

export async function adminListOrders(
  token: string,
  filters?: { status?: string; paymentStatus?: string; q?: string }
): Promise<AdminOrdersResponse> {
  const params = new URLSearchParams();
  if (filters?.status && filters.status !== 'All') params.set('status', filters.status);
  if (filters?.paymentStatus && filters.paymentStatus !== 'All') {
    params.set('paymentStatus', filters.paymentStatus);
  }
  if (filters?.q) params.set('q', filters.q);
  const qs = params.toString();

  const res = await fetch(apiUrl(`/api/admin/orders${qs ? `?${qs}` : ''}`), {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Failed to load orders.');
  return {
    orders: Array.isArray(data.orders) ? data.orders : [],
    summary: data.summary || {
      totalOrders: 0,
      confirmedCount: 0,
      paidCount: 0,
      cancelledCount: 0,
    },
  };
}

export async function adminUpdateOrderStatus(
  token: string,
  orderId: string,
  status: OrderStatus
): Promise<{ order: AdminManagedOrder; stockRestored: boolean; stockDeducted: boolean }> {
  const res = await fetch(
    apiUrl(`/api/admin/orders/${encodeURIComponent(orderId)}/status`),
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Failed to update order status.');
  return data;
}

export async function adminListInventory(
  token: string,
  filters?: { status?: string; q?: string }
): Promise<AdminInventoryResponse> {
  const params = new URLSearchParams();
  if (filters?.status && filters.status !== 'All') params.set('status', filters.status);
  if (filters?.q) params.set('q', filters.q);
  const qs = params.toString();

  const res = await fetch(apiUrl(`/api/admin/inventory${qs ? `?${qs}` : ''}`), {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Failed to load inventory.');
  return {
    items: Array.isArray(data.items) ? data.items : [],
    summary: data.summary || {
      totalSkus: 0,
      inStockCount: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
    },
  };
}

export async function adminUpdateInventoryStock(
  token: string,
  id: string,
  stock: number,
  variants?: Record<string, number>
): Promise<void> {
  const res = await fetch(apiUrl(`/api/admin/inventory/${encodeURIComponent(id)}`), {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ stock, ...(variants ? { variants } : {}) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Failed to update stock.');
}
