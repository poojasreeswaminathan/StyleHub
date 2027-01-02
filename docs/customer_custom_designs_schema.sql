-- STYLEHUB Customer T-Shirt Customization Management Schema & RLS Policies
-- Run this in Supabase Dashboard -> SQL Editor -> New Query
-- Prerequisite: docs/orders_payments_schema.sql (for public.orders) and docs/custom_tshirt_admin_schema.sql (for public.admin_users)
-- Idempotent: safe to run multiple times without losing data.

-- 1. Customer Custom Designs Table
CREATE TABLE IF NOT EXISTS public.customer_custom_designs (
  id text PRIMARY KEY,
  owner_key text NOT NULL,
  customer_user_id text,
  customer_name text NOT NULL DEFAULT 'Guest Designer',
  customer_email text,
  custom_product_id text,
  custom_product_name text NOT NULL DEFAULT 'STYLEHUB Custom T-Shirt',
  color_name text NOT NULL,
  color_hex text NOT NULL,
  size text NOT NULL,
  front_elements jsonb NOT NULL DEFAULT '[]'::jsonb,
  back_elements jsonb NOT NULL DEFAULT '[]'::jsonb,
  print_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  front_preview_url text,
  back_preview_url text,
  base_price numeric(10, 2) NOT NULL DEFAULT 0 CHECK (base_price >= 0),
  customization_charge numeric(10, 2) NOT NULL DEFAULT 0 CHECK (customization_charge >= 0),
  total_price numeric(10, 2) NOT NULL DEFAULT 0 CHECK (total_price >= 0),
  status text NOT NULL DEFAULT 'Saved' CHECK (
    status IN ('Draft', 'Saved', 'Added to Bag', 'Ordered', 'Reviewed', 'In Production', 'Completed')
  ),
  order_id text REFERENCES public.orders(id) ON DELETE SET NULL,
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customer_custom_designs_owner
  ON public.customer_custom_designs (owner_key, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_customer_custom_designs_status
  ON public.customer_custom_designs (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_customer_custom_designs_order_id
  ON public.customer_custom_designs (order_id)
  WHERE order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_customer_custom_designs_customer_email
  ON public.customer_custom_designs (lower(customer_email))
  WHERE customer_email IS NOT NULL;

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.set_customer_custom_designs_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_customer_custom_designs_updated_at ON public.customer_custom_designs;
CREATE TRIGGER trg_customer_custom_designs_updated_at
  BEFORE UPDATE ON public.customer_custom_designs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_customer_custom_designs_updated_at();

-- 2. Customer Design Assets Table (Front/Back previews + Original uploaded artwork)
CREATE TABLE IF NOT EXISTS public.customer_design_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  design_id text NOT NULL REFERENCES public.customer_custom_designs(id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('front', 'back')),
  element_id text NOT NULL,
  asset_type text NOT NULL CHECK (
    asset_type IN ('uploaded_image', 'original_image', 'sticker', 'front_preview', 'back_preview')
  ),
  file_name text,
  storage_path text,
  public_url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customer_design_assets_design_id
  ON public.customer_design_assets (design_id);

-- 3. Row Level Security Policies
ALTER TABLE public.customer_custom_designs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_design_assets ENABLE ROW LEVEL SECURITY;

-- Ensure Postgres role grants are present
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON TABLE public.customer_custom_designs TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.customer_design_assets TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.customer_custom_designs TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.customer_design_assets TO authenticated;
GRANT SELECT ON TABLE public.customer_design_assets TO anon;

-- Customers can only read their own private designs (matched by x-design-owner-key header or authenticated email)
DROP POLICY IF EXISTS "Customers can read own designs" ON public.customer_custom_designs;
CREATE POLICY "Customers can read own designs"
  ON public.customer_custom_designs
  FOR SELECT
  TO anon, authenticated
  USING (
    owner_key = coalesce((current_setting('request.headers', true)::json ->> 'x-design-owner-key'), '')
    OR (
      auth.role() = 'authenticated'
      AND customer_email IS NOT NULL
      AND lower(customer_email) = lower(auth.jwt() ->> 'email')
    )
  );

DROP POLICY IF EXISTS "Customers can insert own designs" ON public.customer_custom_designs;
CREATE POLICY "Customers can insert own designs"
  ON public.customer_custom_designs
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    owner_key = coalesce((current_setting('request.headers', true)::json ->> 'x-design-owner-key'), '')
  );

DROP POLICY IF EXISTS "Customers can update own designs" ON public.customer_custom_designs;
CREATE POLICY "Customers can update own designs"
  ON public.customer_custom_designs
  FOR UPDATE
  TO anon, authenticated
  USING (
    owner_key = coalesce((current_setting('request.headers', true)::json ->> 'x-design-owner-key'), '')
  )
  WITH CHECK (
    owner_key = coalesce((current_setting('request.headers', true)::json ->> 'x-design-owner-key'), '')
  );

-- Admins can read and manage all customer designs
DROP POLICY IF EXISTS "Admins can manage all customer designs" ON public.customer_custom_designs;
CREATE POLICY "Admins can manage all customer designs"
  ON public.customer_custom_designs
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users a
      WHERE lower(a.email) = lower(auth.jwt() ->> 'email')
        AND a.is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users a
      WHERE lower(a.email) = lower(auth.jwt() ->> 'email')
        AND a.is_active = true
    )
  );

-- Assets RLS: owner or admin can read
DROP POLICY IF EXISTS "Customers can read own design assets" ON public.customer_design_assets;
CREATE POLICY "Customers can read own design assets"
  ON public.customer_design_assets
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.customer_custom_designs d
      WHERE d.id = design_id
        AND d.owner_key = coalesce((current_setting('request.headers', true)::json ->> 'x-design-owner-key'), '')
    )
  );

DROP POLICY IF EXISTS "Admins can manage all customer design assets" ON public.customer_design_assets;
CREATE POLICY "Admins can manage all customer design assets"
  ON public.customer_design_assets
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users a
      WHERE lower(a.email) = lower(auth.jwt() ->> 'email')
        AND a.is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users a
      WHERE lower(a.email) = lower(auth.jwt() ->> 'email')
        AND a.is_active = true
    )
  );

-- 4. Storage Bucket for Customer Design Previews & Original Artwork
INSERT INTO storage.buckets (id, name, public)
VALUES ('customer-designs', 'customer-designs', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read customer-designs bucket" ON storage.objects;
CREATE POLICY "Public read customer-designs bucket"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'customer-designs');
