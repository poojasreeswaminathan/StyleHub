import { ProductReview } from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const apiUrl = (path: string) => `${API_BASE}${path}`;

export interface ProductReviewsResponse {
  reviews: ProductReview[];
  averageRating: number;
  totalReviews: number;
  hasReviewed: boolean;
  schemaMissing?: boolean;
}

export async function fetchProductReviews(
  productId: string,
  productSlug: string,
  customerEmail?: string
): Promise<ProductReviewsResponse> {
  try {
    const params = new URLSearchParams({ productId, productSlug });
    if (customerEmail) params.set('customerEmail', customerEmail);
    const res = await fetch(apiUrl(`/api/reviews?${params.toString()}`), {
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { reviews: [], averageRating: 0, totalReviews: 0, hasReviewed: false };
    }
    return {
      reviews: Array.isArray(data.reviews) ? data.reviews : [],
      averageRating: Number(data.averageRating || 0),
      totalReviews: Number(data.totalReviews || 0),
      hasReviewed: Boolean(data.hasReviewed),
      schemaMissing: Boolean(data.schemaMissing),
    };
  } catch {
    return { reviews: [], averageRating: 0, totalReviews: 0, hasReviewed: false };
  }
}

export async function fetchReviewsSummary(): Promise<
  Record<string, { averageRating: number; totalReviews: number }>
> {
  try {
    const res = await fetch(apiUrl('/api/reviews/summary'), { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.summary) return {};
    return data.summary;
  } catch {
    return {};
  }
}

export interface SubmitReviewPayload {
  productId: string;
  productSlug: string;
  productName: string;
  customerName: string;
  customerEmail: string;
  rating: number;
  title: string;
  comment: string;
}

export async function submitProductReview(payload: SubmitReviewPayload): Promise<{
  ok: boolean;
  review?: ProductReview;
  averageRating?: number;
  totalReviews?: number;
  error?: string;
}> {
  const res = await fetch(apiUrl('/api/reviews'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    return { ok: false, error: data?.error || 'Unable to submit review.' };
  }
  return {
    ok: true,
    review: data.review,
    averageRating: Number(data.averageRating || 0),
    totalReviews: Number(data.totalReviews || 0),
  };
}
