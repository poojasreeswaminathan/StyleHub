-- STYLEHUB Real Customer Product Reviews Schema & RLS Policies
-- Run this in Supabase Dashboard -> SQL Editor -> New Query
-- Idempotent: safe to run multiple times without losing data.

CREATE TABLE IF NOT EXISTS public.product_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id text NOT NULL,
  product_slug text NOT NULL,
  product_name text NOT NULL,
  customer_name text NOT NULL,
  customer_email text NOT NULL,
  order_id text,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  title text NOT NULL,
  comment text NOT NULL,
  verified boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_reviews_product_id
  ON public.product_reviews (product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_product_reviews_product_slug
  ON public.product_reviews (product_slug, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_product_reviews_unique_buyer
  ON public.product_reviews (product_id, lower(customer_email));

ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON TABLE public.product_reviews TO service_role;
GRANT SELECT ON TABLE public.product_reviews TO anon, authenticated;
GRANT INSERT ON TABLE public.product_reviews TO authenticated;

DROP POLICY IF EXISTS "Public can read product reviews" ON public.product_reviews;
CREATE POLICY "Public can read product reviews"
  ON public.product_reviews
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Authenticated buyers can insert own reviews" ON public.product_reviews;
CREATE POLICY "Authenticated buyers can insert own reviews"
  ON public.product_reviews
  FOR INSERT
  TO authenticated
  WITH CHECK (lower(customer_email) = lower(auth.jwt() ->> 'email'));
