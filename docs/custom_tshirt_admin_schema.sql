-- STYLEHUB Custom T-Shirt Admin Schema & RLS Policies
-- Run this in Supabase Dashboard -> SQL Editor -> New Query
-- Idempotent: safe to run multiple times without losing data.

-- 1. Authorized Admin Users Table
CREATE TABLE IF NOT EXISTS public.admin_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'super_admin')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read own admin_users row" ON public.admin_users;
CREATE POLICY "Admins can read own admin_users row"
  ON public.admin_users
  FOR SELECT
  TO authenticated
  USING (lower(email) = lower(auth.jwt() ->> 'email') AND is_active = true);

-- 2. Custom T-Shirt Products Table
CREATE TABLE IF NOT EXISTS public.custom_tshirt_products (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  base_price numeric(10, 2) NOT NULL CHECK (base_price >= 0),
  base_mrp numeric(10, 2) NOT NULL CHECK (base_mrp >= base_price),
  front_print_charge numeric(10, 2) NOT NULL DEFAULT 149 CHECK (front_print_charge >= 0),
  back_print_charge numeric(10, 2) NOT NULL DEFAULT 149 CHECK (back_print_charge >= 0),
  per_upload_charge numeric(10, 2) NOT NULL DEFAULT 50 CHECK (per_upload_charge >= 0),
  stock_count integer NOT NULL DEFAULT 50 CHECK (stock_count >= 0),
  is_in_stock boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'unpublished')),
  front_image_url text,
  back_image_url text,
  model_3d_url text DEFAULT '/models/tshirt.glb',
  colors jsonb NOT NULL DEFAULT '[]'::jsonb,
  sizes jsonb NOT NULL DEFAULT '["S","M","L","XL","XXL"]'::jsonb,
  front_print_area jsonb NOT NULL DEFAULT '{}'::jsonb,
  back_print_area jsonb NOT NULL DEFAULT '{}'::jsonb,
  customization_assets jsonb NOT NULL DEFAULT '{}'::jsonb,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_custom_tshirt_products_status
  ON public.custom_tshirt_products (status, display_order, created_at DESC);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.set_custom_tshirt_products_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_custom_tshirt_products_updated_at ON public.custom_tshirt_products;
CREATE TRIGGER trg_custom_tshirt_products_updated_at
  BEFORE UPDATE ON public.custom_tshirt_products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_custom_tshirt_products_updated_at();

-- Enable RLS:
-- Public (anon/authenticated) can ONLY read published products.
-- Only authorized admins in public.admin_users (or backend service_role) can write.
ALTER TABLE public.custom_tshirt_products ENABLE ROW LEVEL SECURITY;

-- Ensure Postgres role grants are present (required when tables are created via SQL Editor)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON TABLE public.admin_users TO service_role;
GRANT SELECT ON TABLE public.admin_users TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.custom_tshirt_products TO service_role;
GRANT SELECT ON TABLE public.custom_tshirt_products TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.custom_tshirt_products TO authenticated;

DROP POLICY IF EXISTS "Public can read published custom tshirts" ON public.custom_tshirt_products;
CREATE POLICY "Public can read published custom tshirts"
  ON public.custom_tshirt_products
  FOR SELECT
  TO anon, authenticated
  USING (status = 'published');

DROP POLICY IF EXISTS "Admins can read all custom tshirts" ON public.custom_tshirt_products;
CREATE POLICY "Admins can read all custom tshirts"
  ON public.custom_tshirt_products
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users a
      WHERE lower(a.email) = lower(auth.jwt() ->> 'email')
        AND a.is_active = true
    )
  );

DROP POLICY IF EXISTS "Admins can insert custom tshirts" ON public.custom_tshirt_products;
CREATE POLICY "Admins can insert custom tshirts"
  ON public.custom_tshirt_products
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users a
      WHERE lower(a.email) = lower(auth.jwt() ->> 'email')
        AND a.is_active = true
    )
  );

DROP POLICY IF EXISTS "Admins can update custom tshirts" ON public.custom_tshirt_products;
CREATE POLICY "Admins can update custom tshirts"
  ON public.custom_tshirt_products
  FOR UPDATE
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

DROP POLICY IF EXISTS "Admins can delete custom tshirts" ON public.custom_tshirt_products;
CREATE POLICY "Admins can delete custom tshirts"
  ON public.custom_tshirt_products
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users a
      WHERE lower(a.email) = lower(auth.jwt() ->> 'email')
        AND a.is_active = true
    )
  );

-- 3. Storage Bucket for Custom T-Shirt Base Images, 3D Models, and Stickers
INSERT INTO storage.buckets (id, name, public)
VALUES ('custom-tshirts', 'custom-tshirts', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read custom-tshirts bucket" ON storage.objects;
CREATE POLICY "Public read custom-tshirts bucket"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'custom-tshirts');

DROP POLICY IF EXISTS "Admins can upload to custom-tshirts bucket" ON storage.objects;
CREATE POLICY "Admins can upload to custom-tshirts bucket"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'custom-tshirts'
    AND EXISTS (
      SELECT 1 FROM public.admin_users a
      WHERE lower(a.email) = lower(auth.jwt() ->> 'email')
        AND a.is_active = true
    )
  );

DROP POLICY IF EXISTS "Admins can delete from custom-tshirts bucket" ON storage.objects;
CREATE POLICY "Admins can delete from custom-tshirts bucket"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'custom-tshirts'
    AND EXISTS (
      SELECT 1 FROM public.admin_users a
      WHERE lower(a.email) = lower(auth.jwt() ->> 'email')
        AND a.is_active = true
    )
  );

-- 4. Seed Default Published Custom T-Shirt (idempotent)
INSERT INTO public.custom_tshirt_products (
  id,
  slug,
  name,
  description,
  base_price,
  base_mrp,
  front_print_charge,
  back_print_charge,
  per_upload_charge,
  stock_count,
  is_in_stock,
  status,
  front_image_url,
  back_image_url,
  model_3d_url,
  colors,
  sizes,
  front_print_area,
  back_print_area,
  customization_assets,
  display_order
)
VALUES (
  'ctee-stylehub-classic',
  'stylehub-studio-combed-cotton-tee',
  'STYLEHUB Studio Combed Cotton Tee',
  '240 GSM 100% combed cotton unisex crewneck T-shirt engineered for crisp DTG, Screen, and Vinyl custom printing.',
  499,
  899,
  149,
  149,
  50,
  120,
  true,
  'published',
  '/images/mockups/tshirt-front-studio.jpg',
  '/images/mockups/tshirt-back-studio.jpg',
  '/models/tshirt.glb',
  '[
    {"id":"white","name":"White","hex":"#ffffff","shade":"#e9ebef","highlight":"#ffffff","stroke":"#d0d5dd","isLight":true,"defaultTextColor":"#1a1d24"},
    {"id":"black","name":"Black","hex":"#1c1f26","shade":"#111318","highlight":"#2f3440","stroke":"#0d0f14","isLight":false,"defaultTextColor":"#ffffff"},
    {"id":"pink","name":"Pink","hex":"#ff6f96","shade":"#e04c75","highlight":"#ff96b3","stroke":"#d93d68","isLight":false,"defaultTextColor":"#ffffff"},
    {"id":"blue","name":"Blue","hex":"#2b5ea8","shade":"#1e447d","highlight":"#477bc7","stroke":"#1a3b6b","isLight":false,"defaultTextColor":"#ffffff"},
    {"id":"grey","name":"Grey","hex":"#9ca3af","shade":"#7c8492","highlight":"#bcc2cc","stroke":"#6b7280","isLight":true,"defaultTextColor":"#1a1d24"}
  ]'::jsonb,
  '["S","M","L","XL","XXL"]'::jsonb,
  '{
    "leftPct": 26,
    "topPct": 22,
    "widthPct": 48,
    "heightPct": 46,
    "maxWidthCmBySize": {"S":26,"M":28,"L":30,"XL":32,"XXL":34},
    "allowedPositions": ["Center Chest","Upper Left Chest","Upper Right Chest","Full Front","Lower Front"],
    "printingMethods": ["DTG (Direct to Garment)","Screen Print","Vinyl Heat Transfer"]
  }'::jsonb,
  '{
    "leftPct": 26,
    "topPct": 20,
    "widthPct": 48,
    "heightPct": 48,
    "maxWidthCmBySize": {"S":26,"M":28,"L":30,"XL":32,"XXL":34},
    "allowedPositions": ["Center Back","Upper Back","Full Back","Lower Back"],
    "printingMethods": ["DTG (Direct to Garment)","Screen Print","Vinyl Heat Transfer"]
  }'::jsonb,
  '{
    "allowText": true,
    "allowImageUpload": true,
    "allowStickers": true,
    "allowBgRemoval": true,
    "maxElementsPerSide": 8,
    "maxUploadMb": 5,
    "allowedFonts": [
      {"label":"Modern Sans","value":"''Plus Jakarta Sans'', ''Inter'', sans-serif"},
      {"label":"Editorial Serif","value":"Georgia, ''Times New Roman'', serif"},
      {"label":"Bold Display","value":"Impact, ''Arial Black'', sans-serif"},
      {"label":"Minimal Mono","value":"''Courier New'', monospace"},
      {"label":"Script Vibe","value":"''Brush Script MT'', ''Segoe Script'', cursive"},
      {"label":"Classic Clean","value":"''Inter'', Arial, sans-serif"}
    ],
    "stickers": [],
    "templates": []
  }'::jsonb,
  0
)
ON CONFLICT (id) DO NOTHING;
