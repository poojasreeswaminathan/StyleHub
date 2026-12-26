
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
    };
  }

  // Fallback for products not found in INITIAL_PRODUCTS.
  const image = row.image_url ? [row.image_url] : [];

  return {
    id: String(row.id),
    slug: slugify(row.name),
    name: row.name,
    brand: 'STYLEHUB',
    department,
    subCategory: department,
    price,
    mrp: price,
    discountPercent: 0,
    rating: 0,
    reviewCount: 0,
    images: image,
    sizes: [],
    colors: [],
    description: row.description ?? '',
    fabric: '',
    fit: '',
    care: '',
    countryOfOrigin: 'India',
    tags: [],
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
}

const CatalogContext = createContext<
  CatalogContextValue | undefined
>(undefined);

export const CatalogProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [products, setProducts] = useLocalStorage<Product[]>(
    'stylehub_catalog_v2',
    INITIAL_PRODUCTS
  );

  // Fetch products from Supabase.
  useEffect(() => {
    let cancelled = false;

    async function fetchProducts() {
      const { data, error } = await supabase
        .from('product')
        .select('*');

      if (cancelled) return;

      if (error) {
        console.error(
          'Supabase product fetch error:',
          error.message
        );
        return;
      }

      if (Array.isArray(data) && data.length > 0) {
        const mappedProducts = (
          data as SupabaseProductRow[]
        ).map(mapSupabaseRowToProduct);

        setProducts(mappedProducts);

        console.log(
          'STYLEHUB products loaded from Supabase:',
          mappedProducts.length
        );
      }
    }

    fetchProducts().catch((err: unknown) => {
      if (!cancelled) {
        console.error(
          'Unexpected Supabase fetch error:',
          err
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [setProducts]);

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
