-- STYLEHUB Product Seed Script
-- Source: src/data/products.ts (INITIAL_PRODUCTS — all 32 products)
-- Target table: public.product (existing table; does NOT create or alter tables)
-- Field mapping: name -> name, description -> description, price -> price,
--                department -> category, images[0] -> image_url, stockCount -> stock
-- Idempotent: skips any record where (name, category) already exists in public.product
-- Usage: Run this script in Supabase Dashboard -> SQL Editor

BEGIN;

INSERT INTO public.product (name, description, price, category, image_url, stock)
SELECT
  v.name,
  v.description,
  v.price,
  v.category,
  v.image_url,
  v.stock
FROM (VALUES
  ('Slim Fit Pure Linen Casual Shirt', 'Breathable 100% European flax linen tailored in a sharp slim silhouette with mother-of-pearl buttons and a curved hem. Effortless from weekday meetings to coastal weekends.', 1799, 'men', 'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=720&h=960&q=82', 48),
  ('Brushed Cotton Checked Casual Shirt', 'Soft brushed cotton shirt designed for easy layering over tees or worn solo with tailored denim. Features dual chest pockets and crisp single-button cuffs.', 1399, 'men', 'https://images.unsplash.com/photo-1589310243389-96a5483213a8?auto=format&fit=crop&w=720&h=960&q=82', 34),
  ('Single-Breasted Tailored Formal Blazer', 'Structured single-breasted blazer crafted from a refined wool-blend twill with notch lapels, double rear vents, and a silky Bemberg half-lining.', 4999, 'men', 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=720&h=960&q=82', 22),
  ('Matte Finish Moto Leather Jacket', 'Elevated biker silhouette made from supple vegan pebbled leather with brushed gunmetal zippers, quilted shoulder paneling, and breathable satin lining.', 3899, 'men', 'https://images.unsplash.com/photo-1521223890158-f9f7c3d5d504?auto=format&fit=crop&w=720&h=960&q=82', 19),
  ('Heavyweight Supima Cotton Crew T-Shirt', '220 GSM ultra-soft Supima cotton jersey with a reinforced ribbed collar that holds its shape wash after wash. A wardrobe cornerstone.', 799, 'men', 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=720&h=960&q=82', 120),
  ('Water-Resistant Hooded Utility Jacket', 'All-weather utility field jacket crafted with a water-resistant woven shell, concealed zip placket, adjustable drawcord hood, and deep flap pockets for everyday layering.', 2999, 'men', 'https://images.unsplash.com/photo-1548883354-94bcfe321cbb?auto=format&fit=crop&w=720&h=960&q=82', 41),
  ('Mid-Rise Tapered Comfort Stretch Jeans', 'Classic 5-pocket denim engineered with 2% elastane for all-day mobility without losing its authentic selvedge-inspired structure.', 1999, 'men', 'https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=720&h=960&q=82', 65),
  ('Minimalist Leather Court Sneakers', 'Low-top court sneakers crafted with full-grain synthetic leather uppers, memory-foam footbeds, and stitched rubber cupsoles for crisp all-day wear.', 2799, 'men', 'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=720&h=960&q=82', 38),
  ('Floral Georgette Pleated Midi Dress', 'Fluid midi dress crafted in airy pleated georgette with a flattering cinched waist, subtle bishop sleeves, and soft crepe lining for effortless movement.', 2499, 'women', 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=720&h=960&q=82', 54),
  ('Kanjeevaram Inspired Zari Border Silk Saree', 'Handloom-inspired lustrous silk blend saree woven with intricate antique gold zari pallu motifs. Comes with an unstitched matching brocade blouse piece (0.8m).', 3999, 'women', 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=720&h=960&q=82', 28),
  ('Chikankari Embroidered Cotton Kurta Set', 'Three-piece ethnic ensemble with fine floral embroidery across the yoke, paired with breathable straight palazzos and a scalloped organza dupatta.', 2199, 'women', 'https://images.unsplash.com/photo-1614251056798-0a63eda2bb25?auto=format&fit=crop&w=720&h=960&q=82', 62),
  ('Tailored Double-Breasted Power Blazer', 'Sharp modern blazer with softly padded shoulders, tortoiseshell buttons, and breathable stretch lining. Pairs effortlessly over satin camisoles or denim.', 3499, 'women', 'https://images.unsplash.com/photo-1548624313-0396c75e4b1a?auto=format&fit=crop&w=720&h=960&q=82', 27),
  ('Draped Satin Cowl Neck Blouse', 'Luminous bias-cut satin top with an understated draped neckline for instant desk-to-dinner polish.', 1299, 'women', 'https://images.unsplash.com/photo-1564257631407-4deb1f99d992?auto=format&fit=crop&w=720&h=960&q=82', 74),
  ('Structured Satin Evening Cocktail Dress', 'Statement evening dress designed with clean sculptural draping, subtle side slit, and concealed back zip for celebratory soirées.', 3299, 'women', 'https://images.unsplash.com/photo-1566174053879-31528523f8ae?auto=format&fit=crop&w=720&h=960&q=82', 16),
  ('Pleated High-Waist Wide Leg Trousers', 'Fluid front-pleated wide-leg trousers tailored with a lengthening high waist, deep side pockets, and crisp press crease.', 1699, 'women', 'https://images.unsplash.com/photo-1539008835657-9e8e9680c956?auto=format&fit=crop&w=720&h=960&q=82', 47),
  ('Strappy Metallic Block Heel Sandals', 'Cushioned 2.5-inch block heels built for festive dancing and effortless all-day elegance. Finished with a soft padded insole.', 1899, 'women', 'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?auto=format&fit=crop&w=720&h=960&q=82', 33),
  ('Girls Pastel Cotton Party Dress', 'Soft breathable cotton dress with delicate flutter sleeves, soft lining, and an easy back zip made for birthdays and sunny outings.', 1099, 'kids', 'https://images.unsplash.com/photo-1519238263530-99bdd11df2ea?auto=format&fit=crop&w=720&h=960&q=82', 40),
  ('Boys Washed Denim Outerwear Jacket', 'Kid-tough soft stretch denim jacket with snap buttons for easy dressing and double utility pockets for little adventures.', 1499, 'kids', 'https://images.unsplash.com/photo-1514090458221-65bb69cf63e6?auto=format&fit=crop&w=720&h=960&q=82', 29),
  ('Boys Colourblock Knit T-Shirt & Shorts', 'Coordinated everyday co-ord crafted in breathable combed cotton jersey with a soft elastic waistband for active play.', 899, 'kids', 'https://images.unsplash.com/photo-1522771930-78848d9293e8?auto=format&fit=crop&w=720&h=960&q=82', 58),
  ('Kids Festive Printed Cotton Kurta Set', 'Cheerful festive kurta paired with breathable cotton bottoms featuring zero-itch seams and delicate gold-foil accents.', 1599, 'kids', 'https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9?auto=format&fit=crop&w=720&h=960&q=82', 31),
  ('Cozy Fleece Pullover Sweatshirt', 'Ultra-soft brushed fleece sweatshirt with ribbed cuffs to keep kids cozy through crisp evenings and travel days.', 999, 'kids', 'https://images.unsplash.com/photo-1596870230751-ebdfce98ec42?auto=format&fit=crop&w=720&h=960&q=82', 44),
  ('Girls Pleated Weekend Dress', 'Playful twirl-ready dress finished with wooden button details and deep side pockets for little treasures.', 1199, 'kids', 'https://images.unsplash.com/photo-1503919545889-aef636e10ad4?auto=format&fit=crop&w=720&h=960&q=82', 36),
  ('Vitamin C + Niacinamide Radiance Serum (30ml)', 'Lightweight, fragrance-free 15% Vitamin C and Niacinamide elixir formulated for Indian skin tones to visibly brighten dullness and even texture.', 899, 'beauty', 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=720&h=960&q=82', 85),
  ('Velvet Cloud Longwear Matte Lipstick', 'One-stroke rich pigment infused with jojoba oil and vitamin E for a weightless, transfer-resistant soft matte finish lasting up to 12 hours.', 649, 'beauty', 'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=720&h=960&q=82', 112),
  ('Rose Oud & Bergamot Eau De Parfum (50ml)', 'Modern unisex floral-woody scent opening with crisp Italian bergamot, unfolding into Damask rose petals over warm amber and white oud.', 1999, 'beauty', 'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=720&h=960&q=82', 42),
  ('Ceramide + Hyaluronic Barrier Cream (50g)', 'Deeply replenishing yet non-greasy gel-cream powered by 5 essential ceramides and multi-weight hyaluronic acid for glass-skin hydration.', 749, 'beauty', 'https://images.unsplash.com/photo-1571781926291-c477ebfd024b?auto=format&fit=crop&w=720&h=960&q=82', 68),
  ('Everyday Glow Face Palette & Brushes', 'Curated travel-ready palette combining silky blush, champagne highlighter, and sun-kissed bronzer suited to light-to-deep Indian undertones.', 1299, 'beauty', 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=720&h=960&q=82', 51),
  ('Structured Pebbled Leather Work Tote', 'Spacious minimalist tote engineered to carry up to a 14-inch laptop with magnetic clasp closure, zip organizer pouch, and brushed gold hardware.', 2999, 'accessories', 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=720&h=960&q=82', 39),
  ('Minimalist Mesh Analog Wristwatch (38mm)', 'Ultra-thin 7mm stainless steel case housing a reliable Japanese quartz movement, sapphire-coated mineral glass, and water resistance up to 30m.', 3499, 'accessories', 'https://images.unsplash.com/photo-1524592094714-0f0654e20314?auto=format&fit=crop&w=720&h=960&q=82', 25),
  ('Polarized UV400 Acetate Sunglasses', 'Hand-polished bio-acetate frames fitted with glare-reducing polarized UV400 lenses. Includes hard leatherette case and microfiber cloth.', 1599, 'accessories', 'https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=720&h=960&q=82', 57),
  ('18K Gold Vermeil Sculpted Hoop Earrings', 'Featherlight hypoallergenic brass hoops plated with anti-tarnish 18K gold for effortless everyday shimmer.', 1299, 'accessories', 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=720&h=960&q=82', 82),
  ('Quilted Chain Strap Crossbody Bag', 'Compact evening crossbody finished with diamond quilting, gleaming chain shoulder strap, and dedicated card slots.', 2199, 'accessories', 'https://images.unsplash.com/photo-1566150905458-1bf1fc113f0d?auto=format&fit=crop&w=720&h=960&q=82', 46)
) AS v (name, description, price, category, image_url, stock)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.product p
  WHERE p.name = v.name
    AND p.category = v.category
);

COMMIT;

-- Verify inserted row count and per-category breakdown
SELECT COUNT(*) AS total_products FROM public.product;

SELECT category, COUNT(*) AS product_count
FROM public.product
GROUP BY category
ORDER BY category;
