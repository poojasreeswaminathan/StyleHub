/**
 * Minimal, branded SVG fallback image displayed ONLY when a product image fails to load.
 * Never replaces valid images.
 */
export const FALLBACK_PRODUCT_IMAGE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='720' height='960' viewBox='0 0 720 960'%3E%3Crect width='720' height='960' fill='%23f5f5f7'/%3E%3Crect x='260' y='370' width='200' height='150' rx='14' fill='none' stroke='%23d1d5db' stroke-width='6'/%3E%3Ccircle cx='320' cy='425' r='16' fill='%23d1d5db'/%3E%3Cpath d='M280 500l55-55 40 38 30-28 35 45H280z' fill='%23d1d5db'/%3E%3Ctext x='360' y='565' text-anchor='middle' font-family='Inter,Arial,sans-serif' font-size='26' font-weight='700' letter-spacing='3' fill='%23ff3f6c'%3ESTYLEHUB%3C/text%3E%3Ctext x='360' y='600' text-anchor='middle' font-family='Inter,Arial,sans-serif' font-size='18' fill='%238c93a3'%3EImage unavailable%3C/text%3E%3C/svg%3E";

/**
 * React onError handler that swaps a broken <img> src to the branded fallback once
 * without causing infinite error loops.
 */
export const handleImageError = (e: React.SyntheticEvent<HTMLImageElement>) => {
  const img = e.currentTarget;
  if (img.dataset.fallbackApplied === 'true') return;
  img.dataset.fallbackApplied = 'true';
  img.src = FALLBACK_PRODUCT_IMAGE;
};
