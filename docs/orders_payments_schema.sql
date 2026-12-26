-- STYLEHUB Orders & Razorpay Payments Schema
-- Run this in Supabase Dashboard -> SQL Editor
-- Idempotent: safe to run multiple times without losing data

CREATE TABLE IF NOT EXISTS public.orders (
  id text PRIMARY KEY,
  customer_name text NOT NULL,
  customer_email text,
  customer_phone text NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  address jsonb NOT NULL DEFAULT '{}'::jsonb,
  payment_method text NOT NULL,
  payment_provider text NOT NULL CHECK (payment_provider IN ('razorpay', 'cod')),
  payment_status text NOT NULL CHECK (
    payment_status IN ('pending', 'paid', 'failed', 'cancelled', 'cod_pending')
  ),
  order_status text NOT NULL DEFAULT 'Pending Payment' CHECK (
    order_status IN ('Pending Payment', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled')
  ),
  razorpay_order_id text,
  razorpay_payment_id text,
  razorpay_signature text,
  subtotal numeric(12, 2) NOT NULL DEFAULT 0,
  discount numeric(12, 2) NOT NULL DEFAULT 0,
  coupon_code text,
  coupon_discount numeric(12, 2) NOT NULL DEFAULT 0,
  delivery_fee numeric(12, 2) NOT NULL DEFAULT 0,
  total numeric(12, 2) NOT NULL CHECK (total >= 0),
  currency text NOT NULL DEFAULT 'INR',
  estimated_delivery text,
  failure_reason text,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Ensure unique Razorpay order/payment references when present
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_razorpay_order_id
  ON public.orders (razorpay_order_id)
  WHERE razorpay_order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_razorpay_payment_id
  ON public.orders (razorpay_payment_id)
  WHERE razorpay_payment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_created_at
  ON public.orders (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_payment_status
  ON public.orders (payment_status);

-- Keep updated_at current automatically
CREATE OR REPLACE FUNCTION public.set_orders_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_orders_updated_at();

-- Enable Row Level Security (RLS)
-- Writes and payment status updates MUST happen from the backend using SUPABASE_SERVICE_ROLE_KEY.
-- Service role bypasses RLS automatically; anon/authenticated clients cannot forge paid orders.
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read orders for dashboard demo" ON public.orders;
CREATE POLICY "Allow read orders for dashboard demo"
  ON public.orders
  FOR SELECT
  TO anon, authenticated
  USING (true);
