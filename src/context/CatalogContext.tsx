
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
} from 'react';

import { Department, Product } from '../types';
import { INITIAL_PRODUCTS } from '../data/products';
import { useLocalStorage } from '../hooks/useLocalStorage';
import {
  calcDiscountPercent,
  slugify,
} from '../utils/formatters';
import { supabase } from '../lib/supabase';
import { fetchReviewsSummary } from '../services/reviewsService';

interface SupabaseProductRow {
  id: string | number;
  name: string;
  description?: string | null;
  price: number | string;
  category?: string | null;
  image_url?: string | null;
  stock?: number | string | null;
  created_at?: string | null;
}

const VALID_DEPARTMENTS: Department[] = [
  'men',
  'women',
  'kids',
  'beauty',
  'accessories',
];

const normalizeDepartment = (
  category?: string | null,
  fallback: Department = 'women'
): Department => {
  const value = category?.trim().toLowerCase() as Department | undefined;

  return value && VALID_DEPARTMENTS.includes(value)
    ? value
    : fallback;
};

// Match Supabase products with existing products by name.
const INITIAL_BY_NAME = new Map<string, Product>(
  INITIAL_PRODUCTS.map((product) => [
    product.name.trim().toLowerCase(),
    product,
  ])
);

const mapSupabaseRowToProduct = (
  row: SupabaseProductRow
): Product => {
  const matched = INITIAL_BY_NAME.get(
    row.name.trim().toLowerCase()
  );

  const priceValue = Number(row.price);

  const price = Number.isFinite(priceValue)
    ? priceValue
    : matched?.price ?? 0;

  const stockValue =
    row.stock !== null && row.stock !== undefined
      ? Number(row.stock)
      : matched?.stockCount ?? 0;

  const stockCount = Number.isFinite(stockValue)
    ? Math.max(0, stockValue)
    : 0;

  const department = normalizeDepartment(
    row.category,
    matched?.department ?? 'women'
  );

  // Preserve original product data and images when matched.
  if (matched) {
    const mrp = Math.max(matched.mrp, price);

    return {
      ...matched,
      name: row.name,
      description: row.description ?? matched.description,
      price,
      mrp,
      discountPercent: calcDiscountPercent(mrp, price),
      department,
      stockCount,
      inStock: stockCount > 0,
      images: matched.images,
      rating: 0,
      reviewCount: 0,
      reviews: [],
    };
  }

  // Derive rich metadata for Supabase-only products so filters, sizes, colors, and PDP work seamlessly.
  const image = row.image_url ? [row.image_url] : [];
  const lower = `${row.name} ${row.description ?? ''}`.toLowerCase();

  const deriveSubCategory = (): string => {
    if (lower.includes('kurta') || lower.includes('sherwani')) return 'Kurtas & Ethnic';
    if (lower.includes('saree')) return 'Sarees';
    if (lower.includes('lehenga')) return 'Ethnic Wear';
    if (lower.includes('blazer') || lower.includes('suit')) return 'Blazers & Suits';
    if (lower.includes('jacket') || lower.includes('hoodie') || lower.includes('sweatshirt') || lower.includes('sweater') || lower.includes('cardigan')) return 'Outerwear';
    if (lower.includes('shirt') && !lower.includes('t-shirt') && !lower.includes('tee')) return 'Shirts';
    if (lower.includes('t-shirt') || lower.includes('polo') || lower.includes('tee')) return 'T-Shirts';
    if (lower.includes('jean') || lower.includes('denim')) return 'Jeans';
    if (lower.includes('trouser') || lower.includes('chino') || lower.includes('pant') || lower.includes('jogger') || lower.includes('legging') || lower.includes('palazzo')) return 'Trousers & Bottoms';
    if (lower.includes('dress') || lower.includes('gown') || lower.includes('jumpsuit')) return 'Dresses';
    if (lower.includes('top') || lower.includes('blouse') || lower.includes('tunic') || lower.includes('camisole')) return 'Tops & Blouses';
    if (lower.includes('sneaker') || lower.includes('shoe') || lower.includes('loafer') || lower.includes('boot') || lower.includes('heel') || lower.includes('sandal') || lower.includes('flat')) return 'Footwear';
    if (lower.includes('serum') || lower.includes('cream') || lower.includes('moisturizer') || lower.includes('cleanser') || lower.includes('sunscreen') || lower.includes('toner') || lower.includes('mask')) return 'Skincare';
    if (lower.includes('lipstick') || lower.includes('mascara') || lower.includes('foundation') || lower.includes('eyeshadow') || lower.includes('blush') || lower.includes('lip') || lower.includes('eyeliner') || lower.includes('palette')) return 'Makeup';
    if (lower.includes('parfum') || lower.includes('perfume') || lower.includes('mist') || lower.includes('cologne')) return 'Fragrance';
    if (lower.includes('watch')) return 'Watches';
    if (lower.includes('bag') || lower.includes('tote') || lower.includes('backpack') || lower.includes('clutch') || lower.includes('wallet')) return 'Bags & Wallets';
    if (lower.includes('sunglass')) return 'Sunglasses';
    if (lower.includes('earring') || lower.includes('necklace') || lower.includes('bracelet') || lower.includes('ring') || lower.includes('jewel')) return 'Jewellery';
    if (lower.includes('belt') || lower.includes('cap') || lower.includes('scarf') || lower.includes('tie')) return 'Belts & Accents';
    if (department === 'kids') return lower.includes('girl') ? 'Girls Wear' : 'Boys Wear';
    return department.charAt(0).toUpperCase() + department.slice(1);
  };

  const deriveSizes = (): string[] => {
    if (department === 'beauty' || department === 'accessories') {
      if (lower.includes('belt')) return ['30', '32', '34', '36'];
      if (lower.includes('ring')) return ['6', '7', '8', '9'];
      return ['One Size'];
    }
    if (lower.includes('sneaker') || lower.includes('shoe') || lower.includes('loafer') || lower.includes('boot') || lower.includes('heel') || lower.includes('sandal') || lower.includes('flat')) {
      return department === 'kids'
        ? ['UK 1', 'UK 2', 'UK 3', 'UK 4']
        : ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10'];
    }
    if (lower.includes('saree')) return ['Free Size'];
    if (department === 'kids') return ['2-3Y', '4-5Y', '6-7Y', '8-9Y', '10-12Y'];
    return ['S', 'M', 'L', 'XL', 'XXL'];
  };

  const deriveColors = (): Product['colors'] => {
    const palette: Array<[string, string, string]> = [
      ['black', 'Jet Black', '#1a1d24'],
      ['white', 'Pure White', '#f8fafc'],
      ['navy', 'Midnight Navy', '#1e293b'],
      ['blue', 'Ocean Blue', '#2563eb'],
      ['olive', 'Olive Green', '#4d6b53'],
      ['green', 'Emerald', '#0d9468'],
      ['pink', 'Blush Pink', '#ff6f96'],
      ['rose', 'Rose Gold', '#e11d48'],
      ['red', 'Crimson', '#b91c1c'],
      ['maroon', 'Wine Maroon', '#7f1d1d'],
      ['beige', 'Sand Beige', '#d6c6b2'],
      ['brown', 'Cognac Brown', '#7c4a2d'],
      ['grey', 'Charcoal Grey', '#4b5563'],
      ['gold', 'Antique Gold', '#d4a017'],
      ['lavender', 'Soft Lavender', '#a78bfa'],
    ];
    const found = palette
      .filter(([kw]) => lower.includes(kw))
      .map(([, name, hex]) => ({ name, hex }));
    if (found.length > 0) return found;
    return [
      { name: 'Signature', hex: '#1a1d24' },
      { name: 'Ivory', hex: '#f5f5f4' },
    ];
  };

  const brandPool: Record<Department, string[]> = {
    men: ['MAISON NOIR', 'URBANE', 'RAW THEORY', 'NORTHBOUND', 'ATELIER V'],
    women: ['AURELIA STUDIO', 'KANYA SILKS', 'VERVE WOMAN', 'SATORI', 'RIVIERA'],
    kids: ['LITTLE LOOM', 'TINY TRAILS', 'SUNNY SPROUT', 'PLAYKRAFT'],
    beauty: ['BOTANICA LAB', 'VELVET HUE', 'LUMIERE PARIS', 'PURE DEW'],
    accessories: ['ATELIER HIDE', 'CHRONO STUDIO', 'SOLSTICE', 'AURUM'],
  };
  const brands = brandPool[department] || ['STYLEHUB'];
  const idNum = Math.abs(Number(row.id) || row.name.length);
  const brand = brands[idNum % brands.length];
  const mrp = Math.round(price * 1.35);

  return {
    id: String(row.id),
    slug: slugify(`${brand}-${row.name}-${row.id}`),
    name: row.name,
    brand,
    department,
    subCategory: deriveSubCategory(),
    price,
    mrp,
    discountPercent: calcDiscountPercent(mrp, price),
    rating: 0,
    reviewCount: 0,
    images: image,
    sizes: deriveSizes(),
    colors: deriveColors(),
    description: row.description ?? '',
    fabric:
      department === 'beauty'
        ? 'Dermatologically Tested Formula'
        : department === 'accessories'
        ? 'Premium Craftsmanship'
        : '100% Breathable Cotton Blend',
    fit:
      department === 'beauty' || department === 'accessories'
        ? 'Standard'
        : 'Regular Fit',
    care:
      department === 'beauty'
        ? 'Store in a cool, dry place'
        : department === 'accessories'
        ? 'Wipe with dry soft cloth'
        : 'Machine wash cold, gentle cycle',
    countryOfOrigin: 'India',
    tags: stockCount === 0 ? [] : idNum % 3 === 0 ? ['new'] : ['trending'],
    inStock: stockCount > 0,
    stockCount,
    sku: `SH-${String(row.id).slice(0, 8).toUpperCase()}`,
    createdAt: row.created_at
      ? row.created_at.slice(0, 10)
      : new Date().toISOString().slice(0, 10),
    reviews: [],
  } as Product;
};

interface CatalogContextValue {
  products: Product[];
  getProductById: (id: string) => Product | undefined;
  getProductBySlug: (slug: string) => Product | undefined;
  addProduct: (
    input: Omit<
      Product,
      'id' | 'slug' | 'discountPercent' | 'createdAt'
    >
  ) => Product;
  updateProduct: (id: string, updates: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  resetCatalog: () => void;
  refreshCatalog: () => Promise<void>;
}

const CatalogContext = createContext<
  CatalogContextValue | undefined
>(undefined);

export const CatalogProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [products, setProducts] = useLocalStorage<Product[]>(
    'stylehub_catalog_v3',
    INITIAL_PRODUCTS.map((p) => ({ ...p, rating: 0, reviewCount: 0, reviews: [] }))
  );

  const lastRefreshRef = React.useRef<number>(0);

  const refreshCatalog = useCallback(async () => {
    const now = Date.now();
    if (now - lastRefreshRef.current < 3000) return;
    lastRefreshRef.current = now;

    const [{ data, error }, reviewSummary] = await Promise.all([
      supabase.from('product').select('*'),
      fetchReviewsSummary(),
    ]);
    if (error) {
      console.error('Supabase product fetch error:', error.message);
      return;
    }
    if (Array.isArray(data) && data.length > 0) {
      const mappedProducts = (data as SupabaseProductRow[]).map((row) => {
        const mapped = mapSupabaseRowToProduct(row);
        const stats = reviewSummary[mapped.id];
        return stats
          ? { ...mapped, rating: stats.averageRating, reviewCount: stats.totalReviews }
          : mapped;
      });
      setProducts(mappedProducts);
    }
  }, [setProducts]);

  // Fetch products from Supabase on mount and when tab regains focus.
  useEffect(() => {
    refreshCatalog().catch((err: unknown) => {
      console.error('Unexpected Supabase fetch error:', err);
    });

    const onFocus = () => {
      refreshCatalog().catch(() => {});
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshCatalog().catch(() => {});
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshCatalog]);

  const getProductById = useCallback(
    (id: string) => products.find((p) => p.id === id),
    [products]
  );

  const getProductBySlug = useCallback(
    (slug: string) => products.find((p) => p.slug === slug),
    [products]
  );

  const addProduct = useCallback(
    (
      input: Omit<
        Product,
        'id' | 'slug' | 'discountPercent' | 'createdAt'
      >
    ): Product => {
      const newProduct: Product = {
        ...input,
        id: Date.now().toString(),
        slug: slugify(input.name),
        discountPercent: calcDiscountPercent(
          input.mrp,
          input.price
        ),
        createdAt: new Date().toISOString().slice(0, 10),
      };

      setProducts((current) => [
        newProduct,
        ...current,
      ]);

      return newProduct;
    },
    [setProducts]
  );

  const updateProduct = useCallback(
    (id: string, updates: Partial<Product>) => {
      setProducts((current) =>
        current.map((product) => {
          if (product.id !== id) return product;

          const updated = {
            ...product,
            ...updates,
          };

          return {
            ...updated,
            discountPercent: calcDiscountPercent(
              updated.mrp,
              updated.price
            ),
          };
        })
      );
    },
    [setProducts]
  );

  const deleteProduct = useCallback(
    (id: string) => {
      setProducts((current) =>
        current.filter((product) => product.id !== id)
      );
    },
    [setProducts]
  );

  const resetCatalog = useCallback(() => {
    setProducts(INITIAL_PRODUCTS);
  }, [setProducts]);

  const ctx: CatalogContextValue = {
    products,
    getProductById,
    getProductBySlug,
    addProduct,
    updateProduct,
    deleteProduct,
    resetCatalog,
    refreshCatalog,
  };

  return (
    <CatalogContext.Provider value={ctx}>
      {children}
    </CatalogContext.Provider>
  );
};

export const useCatalog = (): CatalogContextValue => {
  const context = useContext(CatalogContext);

  if (!context) {
    throw new Error(
      'useCatalog must be used inside CatalogProvider'
    );
  }

  return context;
};
