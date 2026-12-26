import { BrandItem, CategoryTile, HeroSlide } from '../types';

const u = (id: string, w = 640, h = 820) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&h=${h}&q=82`;

export const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'hero-1',
    eyebrow: 'NEW SEASON · EDIT 2026',
    title: 'Modern Essentials. Elevated Daily.',
    subtitle:
      'Tailored linens, fluid silhouettes, and timeless layers curated for Men, Women & Kids across India.',
    ctaText: 'Shop Women',
    ctaLink: '/women',
    secondaryCtaText: 'Shop Men',
    secondaryCtaLink: '/men',
    image: '/images/hero/hero-editorial.jpg',
    offerTag: 'UP TO 50% OFF + EXTRA 20% WITH FIRST20',
    theme: 'light',
  },
  {
    id: 'hero-2',
    eyebrow: 'FESTIVE & ETHNIC EDIT',
    title: 'Grace Woven in Every Drape.',
    subtitle:
      'Handloom-inspired silk sarees, chikankari kurta sets, and contemporary festive ensembles.',
    ctaText: 'Explore Ethnic',
    ctaLink: '/search?q=Kurta',
    secondaryCtaText: 'View Sarees',
    secondaryCtaLink: '/women?sub=Sarees',
    image: '/images/hero/hero-festive.jpg',
    offerTag: 'FLAT 40–56% OFF FESTIVE COLLECTION',
    theme: 'blush',
  },
  {
    id: 'hero-3',
    eyebrow: 'BEAUTY & LUXE ACCESSORIES',
    title: 'The Finishing Touch.',
    subtitle:
      'Structured leather totes, rose-gold timepieces, artisanal fragrances, and clean skincare icons.',
    ctaText: 'Shop Accessories',
    ctaLink: '/accessories',
    secondaryCtaText: 'Shop Beauty',
    secondaryCtaLink: '/beauty',
    image: '/images/hero/hero-accessories.jpg',
    offerTag: 'FREE EXPRESS SHIPPING ABOVE ₹999',
    theme: 'warm',
  },
];

export const CATEGORY_TILES: CategoryTile[] = [
  {
    id: 'cat-men',
    label: 'Men',
    offer: '40–60% OFF',
    image: '/images/categories/men/men-cat.jpg',
    link: '/men',
    department: 'men',
  },
  {
    id: 'cat-women',
    label: 'Women',
    offer: 'UP TO 55% OFF',
    image: '/images/categories/women/women-cat.jpg',
    link: '/women',
    department: 'women',
  },
  {
    id: 'cat-kids',
    label: 'Kids',
    offer: 'MIN 40% OFF',
    image: u('1519238263530-99bdd11df2ea'),
    link: '/kids',
    department: 'kids',
  },
  {
    id: 'cat-beauty',
    label: 'Beauty',
    offer: 'UP TO 40% OFF',
    image: u('1620916566398-39f1143ab7be'),
    link: '/beauty',
    department: 'beauty',
  },
  {
    id: 'cat-accessories',
    label: 'Accessories',
    offer: 'FLAT 45% OFF',
    image: '/images/categories/accessories/accessories-cat.jpg',
    link: '/accessories',
    department: 'accessories',
  },
];

export const TOP_BRANDS: BrandItem[] = [
  {
    name: 'ATELIER ROSA',
    tagline: 'Contemporary Western & Resort Wear',
    offer: 'Up to 50% Off',
    image: u('1595777457583-95e059d581b8', 560, 680),
    link: '/search?q=ATELIER+ROSA',
  },
  {
    name: 'MAISON NOIR',
    tagline: 'Refined Linens & Smart Casuals',
    offer: 'Min 40% Off',
    image: u('1602810318383-e386cc2a3ccf', 560, 680),
    link: '/search?q=MAISON+NOIR',
  },
  {
    name: 'ZARI HOUSE',
    tagline: 'Heirloom Silks & Festive Drapes',
    offer: 'Flat 56% Off',
    image: u('1610030469983-98e550d6193c', 560, 680),
    link: '/search?q=ZARI+HOUSE',
  },
  {
    name: 'SIENNA',
    tagline: 'Structured Bags & Leather Goods',
    offer: 'Up to 45% Off',
    image: u('1584917865442-de89df76afd3', 560, 680),
    link: '/search?q=SIENNA',
  },
  {
    name: 'KRONOS',
    tagline: 'Minimalist Precision Timepieces',
    offer: 'Flat 46% Off',
    image: u('1524592094714-0f0654e20314', 560, 680),
    link: '/search?q=KRONOS',
  },
  {
    name: 'LUMIERE BOTANICS',
    tagline: 'Clean Clinical Skincare',
    offer: 'Up to 40% Off',
    image: u('1620916566398-39f1143ab7be', 560, 680),
    link: '/search?q=LUMIERE+BOTANICS',
  },
];

export const DISCOUNT_OFFERS = [
  {
    id: 'offer-1',
    tag: 'BANK & APP DEAL',
    title: 'Flat 20% Off First Order',
    desc: 'Save up to ₹1,000 on orders above ₹1,499.',
    code: 'FIRST20',
    accent: '#ff3f6c',
    link: '/shop?sort=popularity',
  },
  {
    id: 'offer-2',
    tag: 'SEASON SPECIAL',
    title: 'Flat ₹500 Instant Off',
    desc: 'Valid across Men, Women, Kids & Accessories above ₹2,999.',
    code: 'STYLE500',
    accent: '#1a1d24',
    link: '/shop?sort=discount',
  },
  {
    id: 'offer-3',
    tag: 'FESTIVE BONUS',
    title: 'Extra 15% Off Ethnic Edit',
    desc: 'Use on kurtas, sarees & party wear above ₹2,499.',
    code: 'FESTIVE15',
    accent: '#b45309',
    link: '/search?q=Kurta',
  },
];
