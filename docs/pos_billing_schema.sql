-- STYLEHUB Thermal POS Billing Schema (Demo Mode + Normalized Bill Items)
-- Run this in Supabase Dashboard -> SQL Editor -> New Query
-- Does NOT modify existing public.product rows or break existing e-commerce tables.
-- Idempotent: safe to run multiple times.

CREATE TABLE IF NOT EXISTS public.pos_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_number text NOT NULL UNIQUE,
  idempotency_key text UNIQUE,
  customer_name text NOT NULL DEFAULT 'Walk-in Customer',
  customer_phone text,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal numeric(12, 2) NOT NULL CHECK (subtotal >= 0),
  item_discount_total numeric(12, 2) NOT NULL DEFAULT 0 CHECK (item_discount_total >= 0),
  overall_discount_type text NOT NULL DEFAULT 'flat' CHECK (overall_discount_type IN ('flat', 'percent')),
  overall_discount_value numeric(12, 2) NOT NULL DEFAULT 0 CHECK (overall_discount_value >= 0),
  overall_discount_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (overall_discount_amount >= 0),
  total_discount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (total_discount >= 0),
  taxable_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (taxable_amount >= 0),
  gst_rate numeric(5, 2) NOT NULL DEFAULT 12 CHECK (gst_rate >= 0 AND gst_rate <= 28),
  gst_mode text NOT NULL DEFAULT 'exclusive' CHECK (gst_mode IN ('exclusive', 'inclusive')),
  gst_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (gst_amount >= 0),
  round_off numeric(6, 2) NOT NULL DEFAULT 0,
  grand_total numeric(12, 2) NOT NULL CHECK (grand_total >= 0),
  payment_method text NOT NULL CHECK (
    payment_method IN ('Cash at Counter', 'Cash', 'UPI Manual', 'Card Demo', 'UPI', 'Card', 'Razorpay')
  ),
  payment_status text NOT NULL CHECK (payment_status IN ('pending', 'paid', 'failed', 'cancelled')),
  is_demo boolean NOT NULL DEFAULT false,
  amount_received numeric(12, 2),
  balance_amount numeric(12, 2),
  razorpay_order_id text,
  razorpay_payment_id text,
  paper_width text NOT NULL DEFAULT '80mm' CHECK (paper_width IN ('58mm', '80mm')),
  stock_deducted boolean NOT NULL DEFAULT false,
  created_by text,
  notes text,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Normalized line-items table linked to public.pos_bills
CREATE TABLE IF NOT EXISTS public.pos_bill_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id uuid NOT NULL REFERENCES public.pos_bills(id) ON DELETE CASCADE,
  bill_number text NOT NULL,
  product_id text NOT NULL,
  product_name text NOT NULL,
  sku text,
  size text,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(12, 2) NOT NULL CHECK (unit_price >= 0),
  discount_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  line_total numeric(12, 2) NOT NULL CHECK (line_total >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pos_bills_created_at
  ON public.pos_bills (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pos_bills_payment_method
  ON public.pos_bills (payment_method);

CREATE INDEX IF NOT EXISTS idx_pos_bills_payment_status
  ON public.pos_bills (payment_status);

CREATE INDEX IF NOT EXISTS idx_pos_bill_items_bill_id
  ON public.pos_bill_items (bill_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_pos_bills_razorpay_order_id
  ON public.pos_bills (razorpay_order_id)
  WHERE razorpay_order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_pos_bills_razorpay_payment_id
  ON public.pos_bills (razorpay_payment_id)
  WHERE razorpay_payment_id IS NOT NULL;

-- Atomic stock check & decrement function (executed only by backend service_role after confirmed payment)
CREATE OR REPLACE FUNCTION public.decrement_product_stock(
  p_product_id bigint,
  p_qty integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_new_stock integer;
BEGIN
  IF p_qty <= 0 THEN
    RAISE EXCEPTION 'Quantity must be positive';
  END IF;

  UPDATE public.product
  SET stock = stock - p_qty
  WHERE id = p_product_id
    AND stock >= p_qty
  RETURNING stock INTO v_new_stock;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Insufficient stock for product id %', p_product_id;
  END IF;

  RETURN v_new_stock;
END;
$$;

-- Restrict RPC so anonymous browser clients cannot modify stock directly
REVOKE ALL ON FUNCTION public.decrement_product_stock(bigint, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decrement_product_stock(bigint, integer) TO service_role;

-- Row Level Security: allow reading bills in Admin Billing History;
-- ALL writes, payment status updates, and stock reductions happen strictly on the backend using SUPABASE_SERVICE_ROLE_KEY.
ALTER TABLE public.pos_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_bill_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read pos_bills for admin demo" ON public.pos_bills;
CREATE POLICY "Allow read pos_bills for admin demo"
  ON public.pos_bills
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow read pos_bill_items for admin demo" ON public.pos_bill_items;
CREATE POLICY "Allow read pos_bill_items for admin demo"
  ON public.pos_bill_items
  FOR SELECT
  TO anon, authenticated
  USING (true);
