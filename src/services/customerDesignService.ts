import { CustomDesignElement } from '../types';
import {
  CustomerCustomDesign,
  CustomerDesignPrintSettings,
  CustomerDesignStatus,
} from '../types/customerDesign';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const apiUrl = (path: string) => `${API_BASE}${path}`;
const OWNER_STORAGE_KEY = 'stylehub_design_owner_v1';

export function getOrCreateDesignOwnerKey(): string {
  try {
    const existing = localStorage.getItem(OWNER_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated = `owner-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(OWNER_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `owner-${Date.now()}`;
  }
}

export interface SaveCustomerDesignPayload {
  id?: string;
  customerUserId?: string;
  customerName: string;
  customerEmail?: string;
  customProductId?: string;
  customProductName: string;
  colorName: string;
  colorHex: string;
  size: string;
  frontElements: CustomDesignElement[];
  backElements: CustomDesignElement[];
  printSettings: CustomerDesignPrintSettings;
  frontPreviewDataUrl: string;
  backPreviewDataUrl: string;
  basePrice: number;
  customizationCharge: number;
  totalPrice: number;
  status: 'Draft' | 'Saved' | 'Added to Bag' | 'Ordered';
}

export async function saveCustomerDesign(
  payload: SaveCustomerDesignPayload
): Promise<CustomerCustomDesign> {
  const ownerKey = getOrCreateDesignOwnerKey();
  const res = await fetch(apiUrl('/api/customer-designs'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-design-owner-key': ownerKey,
    },
    body: JSON.stringify({ ...payload, ownerKey }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.design) {
    throw new Error(data?.error || 'Failed to save design.');
  }
  return data.design as CustomerCustomDesign;
}

export async function listMySavedDesigns(): Promise<CustomerCustomDesign[]> {
  try {
    const ownerKey = getOrCreateDesignOwnerKey();
    const res = await fetch(
      apiUrl(`/api/customer-designs?ownerKey=${encodeURIComponent(ownerKey)}`),
      {
        headers: { 'x-design-owner-key': ownerKey },
        cache: 'no-store',
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return [];
    return Array.isArray(data?.designs) ? (data.designs as CustomerCustomDesign[]) : [];
  } catch {
    return [];
  }
}

export async function getMySavedDesignById(id: string): Promise<CustomerCustomDesign | null> {
  try {
    const ownerKey = getOrCreateDesignOwnerKey();
    const res = await fetch(
      apiUrl(`/api/customer-designs/${encodeURIComponent(id)}?ownerKey=${encodeURIComponent(ownerKey)}`),
      {
        headers: { 'x-design-owner-key': ownerKey },
        cache: 'no-store',
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.design) return null;
    return data.design as CustomerCustomDesign;
  } catch {
    return null;
  }
}

export interface AdminCustomerDesignsResponse {
  designs: CustomerCustomDesign[];
  storageMode: 'supabase' | 'local-fallback';
  schemaMissing: boolean;
}

export async function adminListCustomerDesigns(
  token: string,
  filters?: { status?: string; q?: string; dateFrom?: string; dateTo?: string }
): Promise<AdminCustomerDesignsResponse> {
  const params = new URLSearchParams();
  if (filters?.status && filters.status !== 'All') params.set('status', filters.status);
  if (filters?.q) params.set('q', filters.q);
  if (filters?.dateFrom) params.set('dateFrom', filters.dateFrom);
  if (filters?.dateTo) params.set('dateTo', filters.dateTo);

  const qs = params.toString();
  const res = await fetch(apiUrl(`/api/admin/customer-designs${qs ? `?${qs}` : ''}`), {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to load customer designs.');
  }
  return {
    designs: Array.isArray(data.designs) ? data.designs : [],
    storageMode: data.storageMode || 'local-fallback',
    schemaMissing: Boolean(data.schemaMissing),
  };
}

export async function adminUpdateCustomerDesign(
  token: string,
  designId: string,
  updates: { status?: CustomerDesignStatus; adminNotes?: string }
): Promise<CustomerCustomDesign> {
  const res = await fetch(
    apiUrl(`/api/admin/customer-designs/${encodeURIComponent(designId)}`),
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updates),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.design) {
    throw new Error(data?.error || 'Failed to update customer design.');
  }
  return data.design as CustomerCustomDesign;
}
