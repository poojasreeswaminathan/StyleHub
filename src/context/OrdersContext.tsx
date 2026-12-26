import React, { createContext, useCallback, useContext, useEffect } from 'react';
import { Address, Order, OrderItem, OrderStatus, PaymentStatus } from '../types';
import { INITIAL_ORDERS } from '../data/initialOrders';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { getEstimatedDeliveryDate } from '../utils/formatters';
import { supabase } from '../lib/supabase';

interface SupabaseOrderRow {
  id: string;
  created_at?: string | null;
  order_status?: OrderStatus | null;
  items?: OrderItem[] | null;
  address?: Address | null;
  payment_method?: string | null;
  payment_provider?: 'razorpay' | 'cod' | null;
  payment_status?: PaymentStatus | null;
  razorpay_order_id?: string | null;
  razorpay_payment_id?: string | null;
  failure_reason?: string | null;
  subtotal?: number | string | null;
  discount?: number | string | null;
  coupon_discount?: number | string | null;
  delivery_fee?: number | string | null;
  total?: number | string | null;
  estimated_delivery?: string | null;
}

interface PlaceOrderInput {
  items: OrderItem[];
  address: Address;
  paymentMethod: string;
  paymentProvider?: 'razorpay' | 'cod';
  paymentStatus?: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  subtotal: number;
  discount: number;
  couponDiscount: number;
  deliveryFee: number;
  total: number;
}

interface OrdersContextValue {
  orders: Order[];
  placeOrder: (input: PlaceOrderInput) => Order;
  recordOrder: (order: Order) => void;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
}

const OrdersContext = createContext<OrdersContextValue | undefined>(undefined);

export const OrdersProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [orders, setOrders] = useLocalStorage<Order[]>('stylehub_orders_v1', INITIAL_ORDERS);

  // Sync persisted orders from Supabase public.orders when table is available
  useEffect(() => {
    let cancelled = false;

    async function loadSupabaseOrders() {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false });

      if (cancelled || error || !Array.isArray(data) || data.length === 0) {
        return;
      }

      const dbOrders: Order[] = (data as SupabaseOrderRow[]).map((row) => ({
        id: row.id,
        date: row.created_at ? row.created_at.slice(0, 10) : new Date().toISOString().slice(0, 10),
        status: row.order_status || 'Confirmed',
        items: Array.isArray(row.items) ? row.items : [],
        address: (row.address || {
          id: 'addr-db',
          fullName: 'Customer',
          mobile: '',
          pincode: '',
          city: '',
          state: '',
          addressLine: '',
          locality: '',
          type: 'Home',
        }) as Address,
        paymentMethod: row.payment_method || 'Online',
        paymentProvider: row.payment_provider || undefined,
        paymentStatus: row.payment_status || undefined,
        razorpayOrderId: row.razorpay_order_id || undefined,
        razorpayPaymentId: row.razorpay_payment_id || undefined,
        failureReason: row.failure_reason || undefined,
        subtotal: Number(row.subtotal || 0),
        discount: Number(row.discount || 0),
        couponDiscount: Number(row.coupon_discount || 0),
        deliveryFee: Number(row.delivery_fee || 0),
        total: Number(row.total || 0),
        estimatedDelivery: row.estimated_delivery || getEstimatedDeliveryDate(4),
      }));

      setOrders((prev) => {
        const dbIds = new Set(dbOrders.map((o) => o.id));
        const localOnly = prev.filter((o) => !dbIds.has(o.id));
        return [...dbOrders, ...localOnly];
      });
    }

    loadSupabaseOrders().catch(() => {
      // Silently keep local orders if table isn't created yet
    });

    return () => {
      cancelled = true;
    };
  }, [setOrders]);

  const placeOrder = useCallback(
    (input: PlaceOrderInput): Order => {
      const order: Order = {
        ...input,
        id: `SH-2026-${Math.floor(1000 + Math.random() * 9000)}`,
        date: new Date().toISOString().slice(0, 10),
        status: 'Confirmed',
        estimatedDelivery: getEstimatedDeliveryDate(4),
      };
      setOrders((prev) => [order, ...prev]);
      return order;
    },
    [setOrders]
  );

  const recordOrder = useCallback(
    (order: Order) => {
      setOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)]);
    },
    [setOrders]
  );

  const updateOrderStatus = useCallback(
    (orderId: string, status: OrderStatus) => {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status } : o))
      );
    },
    [setOrders]
  );

  return (
    <OrdersContext.Provider value={{ orders, placeOrder, recordOrder, updateOrderStatus }}>
      {children}
    </OrdersContext.Provider>
  );
};

export const useOrders = (): OrdersContextValue => {
  const ctx = useContext(OrdersContext);
  if (!ctx) throw new Error('useOrders must be used within OrdersProvider');
  return ctx;
};
