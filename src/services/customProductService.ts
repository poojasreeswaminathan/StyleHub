import {
  CUSTOM_TSHIRT_COLORS,
  CUSTOM_TSHIRT_PRICING,
  CUSTOM_TSHIRT_SIZES,
  FONT_OPTIONS,
} from '../data/customTshirt';
import { supabase } from '../lib/supabase';
import { CustomTshirtProduct, PrintAreaConfig } from '../types/customProduct';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const apiUrl = (path: string) => `${API_BASE}${path}`;

export const DEFAULT_FRONT_PRINT_AREA: PrintAreaConfig = {
  leftPct: 26,
  topPct: 22,
  widthPct: 48,
  heightPct: 46,
  maxWidthCmBySize: { S: 26, M: 28, L: 30, XL: 32, XXL: 34 },
  allowedPositions: [
    'Center Chest',
    'Upper Left Chest',
    'Upper Right Chest',
    'Full Front',
    'Lower Front',
  ],
  printingMethods: ['DTG (Direct to Garment)', 'Screen Print', 'Vinyl Heat Transfer'],
};

export const DEFAULT_BACK_PRINT_AREA: PrintAreaConfig = {
  leftPct: 26,
  topPct: 20,
  widthPct: 48,
  heightPct: 48,
  maxWidthCmBySize: { S: 26, M: 28, L: 30, XL: 32, XXL: 34 },
  allowedPositions: ['Center Back', 'Upper Back', 'Full Back', 'Lower Back'],
  printingMethods: ['DTG (Direct to Garment)', 'Screen Print', 'Vinyl Heat Transfer'],
};

export function buildDefaultCustomTshirtDraft(): Omit<
  CustomTshirtProduct,
  'id' | 'slug' | 'createdAt' | 'updatedAt'
> {
  return {
    name: '',
    description:
      '240 GSM 100% combed cotton unisex crewneck T-shirt engineered for crisp custom printing.',
    basePrice: CUSTOM_TSHIRT_PRICING.basePrice,
    baseMrp: CUSTOM_TSHIRT_PRICING.baseMrp,
    frontPrintCharge: CUSTOM_TSHIRT_PRICING.frontPrintCharge,
    backPrintCharge: CUSTOM_TSHIRT_PRICING.backPrintCharge,
    perUploadCharge: CUSTOM_TSHIRT_PRICING.perUploadCharge,
    stockCount: 50,
    isInStock: true,
    status: 'draft',
    frontImageUrl: '/images/mockups/tshirt-front-studio.jpg',
    backImageUrl: '/images/mockups/tshirt-back-studio.jpg',
    model3dUrl: '/models/tshirt.glb',
    colors: CUSTOM_TSHIRT_COLORS.map((c) => ({ ...c })),
    sizes: [...CUSTOM_TSHIRT_SIZES],
    frontPrintArea: {
      ...DEFAULT_FRONT_PRINT_AREA,
      maxWidthCmBySize: { ...DEFAULT_FRONT_PRINT_AREA.maxWidthCmBySize },
      allowedPositions: [...DEFAULT_FRONT_PRINT_AREA.allowedPositions],
      printingMethods: [...DEFAULT_FRONT_PRINT_AREA.printingMethods],
    },
    backPrintArea: {
      ...DEFAULT_BACK_PRINT_AREA,
      maxWidthCmBySize: { ...DEFAULT_BACK_PRINT_AREA.maxWidthCmBySize },
      allowedPositions: [...DEFAULT_BACK_PRINT_AREA.allowedPositions],
      printingMethods: [...DEFAULT_BACK_PRINT_AREA.printingMethods],
    },
    customizationAssets: {
      allowText: true,
      allowImageUpload: true,
      allowStickers: true,
      allowBgRemoval: true,
      maxElementsPerSide: 8,
      maxUploadMb: 5,
      allowedFonts: FONT_OPTIONS.map((f) => ({ label: f.label, value: f.value })),
      enabledBuiltInStickerIds: [],
      stickers: [],
      templates: [],
    },
  };
}

function mapSupabaseRow(row: Record<string, unknown>): CustomTshirtProduct {
  return {
    id: String(row.id),
    slug: String(row.slug || row.id),
    name: String(row.name || ''),
    description: String(row.description || ''),
    basePrice: Number(row.base_price ?? 499),
    baseMrp: Number(row.base_mrp ?? 899),
    frontPrintCharge: Number(row.front_print_charge ?? 149),
    backPrintCharge: Number(row.back_print_charge ?? 149),
    perUploadCharge: Number(row.per_upload_charge ?? 50),
    stockCount: Number(row.stock_count ?? 0),
    isInStock: Boolean(row.is_in_stock ?? Number(row.stock_count ?? 0) > 0),
    status: (row.status as CustomTshirtProduct['status']) || 'published',
    frontImageUrl: String(row.front_image_url || '/images/mockups/tshirt-front-studio.jpg'),
    backImageUrl: String(row.back_image_url || '/images/mockups/tshirt-back-studio.jpg'),
    model3dUrl: String(row.model_3d_url || '/models/tshirt.glb'),
    colors: Array.isArray(row.colors) ? row.colors : [],
    sizes: Array.isArray(row.sizes) ? row.sizes : ['S', 'M', 'L', 'XL', 'XXL'],
    frontPrintArea:
      (row.front_print_area as PrintAreaConfig) || DEFAULT_FRONT_PRINT_AREA,
    backPrintArea:
      (row.back_print_area as PrintAreaConfig) || DEFAULT_BACK_PRINT_AREA,
    customizationAssets:
      (row.customization_assets as CustomTshirtProduct['customizationAssets']) ||
      buildDefaultCustomTshirtDraft().customizationAssets,
    displayOrder: Number(row.display_order ?? 0),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

/**
 * Public storefront fetch: reads published products via backend API
 * (or directly from Supabase anon RLS policy if backend isn't running).
 */
export async function fetchPublishedCustomTshirts(): Promise<CustomTshirtProduct[]> {
  const normalizePublished = (list: CustomTshirtProduct[]) => {
    const map = new Map<string, CustomTshirtProduct>();
    for (const p of list) {
      if (p && p.id && p.status === 'published' && !map.has(p.id)) {
        map.set(p.id, p);
      }
    }
    return Array.from(map.values());
  };

  try {
    const res = await fetch(apiUrl('/api/custom-tshirts'), { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.products)) {
        return normalizePublished(data.products);
      }
    }
  } catch {
    // Fallback to direct Supabase anon read (enforces status='published' via RLS)
  }

  try {
    const { data, error } = await supabase
      .from('custom_tshirt_products')
      .select('*')
      .eq('status', 'published')
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      return normalizePublished(data.map((r) => mapSupabaseRow(r as Record<string, unknown>)));
    }
  } catch {
    // Ignore if table not yet provisioned
  }

  return [];
}

export interface AdminListResponse {
  products: CustomTshirtProduct[];
  storageMode: 'supabase' | 'local-fallback';
  schemaMissing: boolean;
}

function authHeaders(token: string) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function adminListCustomTshirts(token: string): Promise<AdminListResponse> {
  const res = await fetch(apiUrl('/api/admin/custom-tshirts'), {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to load custom T-shirts.');
  }
  return {
    products: Array.isArray(data.products) ? data.products : [],
    storageMode: data.storageMode || 'local-fallback',
    schemaMissing: Boolean(data.schemaMissing),
  };
}

export async function adminCreateCustomTshirt(
  token: string,
  payload: Omit<CustomTshirtProduct, 'id' | 'slug' | 'createdAt' | 'updatedAt'>
): Promise<{ product: CustomTshirtProduct; storageMode: string; schemaMissing: boolean }> {
  const res = await fetch(apiUrl('/api/admin/custom-tshirts'), {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to create custom T-shirt.');
  }
  return data;
}

export async function adminUpdateCustomTshirt(
  token: string,
  id: string,
  payload: Partial<CustomTshirtProduct>
): Promise<{ product: CustomTshirtProduct; storageMode: string; schemaMissing: boolean }> {
  const res = await fetch(apiUrl(`/api/admin/custom-tshirts/${encodeURIComponent(id)}`), {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to update custom T-shirt.');
  }
  return data;
}

export async function adminDeleteCustomTshirt(token: string, id: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/admin/custom-tshirts/${encodeURIComponent(id)}`), {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to delete custom T-shirt.');
  }
}

export async function adminUploadCustomAsset(
  token: string,
  file: File,
  folder: 'models' | 'base-images' | 'stickers'
): Promise<string> {
  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });

  const res = await fetch(apiUrl('/api/admin/upload-asset'), {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type || 'application/octet-stream',
      folder,
      base64Data,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.url) {
    throw new Error(data?.error || 'Failed to upload asset.');
  }
  return String(data.url);
}
