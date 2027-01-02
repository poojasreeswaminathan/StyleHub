import { CartItem, CustomDesignElement, Product } from '../types';

export interface TShirtColorOption {
  id: string;
  name: string;
  hex: string;
  shade: string;
  highlight: string;
  stroke: string;
  isLight: boolean;
  defaultTextColor: string;
}

export const CUSTOM_TSHIRT_COLORS: TShirtColorOption[] = [
  {
    id: 'white',
    name: 'White',
    hex: '#ffffff',
    shade: '#e9ebef',
    highlight: '#ffffff',
    stroke: '#d0d5dd',
    isLight: true,
    defaultTextColor: '#1a1d24',
  },
  {
    id: 'black',
    name: 'Black',
    hex: '#1c1f26',
    shade: '#111318',
    highlight: '#2f3440',
    stroke: '#0d0f14',
    isLight: false,
    defaultTextColor: '#ffffff',
  },
  {
    id: 'pink',
    name: 'Pink',
    hex: '#ff6f96',
    shade: '#e04c75',
    highlight: '#ff96b3',
    stroke: '#d93d68',
    isLight: false,
    defaultTextColor: '#ffffff',
  },
  {
    id: 'blue',
    name: 'Blue',
    hex: '#2b5ea8',
    shade: '#1e447d',
    highlight: '#477bc7',
    stroke: '#1a3b6b',
    isLight: false,
    defaultTextColor: '#ffffff',
  },
  {
    id: 'grey',
    name: 'Grey',
    hex: '#9ca3af',
    shade: '#7c8492',
    highlight: '#bcc2cc',
    stroke: '#6b7280',
    isLight: true,
    defaultTextColor: '#1a1d24',
  },
];

export const CUSTOM_TSHIRT_SIZES = ['S', 'M', 'L', 'XL', 'XXL'] as const;

export const CUSTOM_TSHIRT_PRICING = {
  basePrice: 499,
  baseMrp: 899,
  frontPrintCharge: 149,
  backPrintCharge: 149,
  perUploadCharge: 50,
} as const;

export const FONT_OPTIONS = [
  { label: 'Modern Sans', value: "'Plus Jakarta Sans', 'Inter', sans-serif" },
  { label: 'Editorial Serif', value: "Georgia, 'Times New Roman', serif" },
  { label: 'Bold Display', value: "Impact, 'Arial Black', sans-serif" },
  { label: 'Minimal Mono', value: "'Courier New', monospace" },
  { label: 'Script Vibe', value: "'Brush Script MT', 'Segoe Script', cursive" },
  { label: 'Classic Clean', value: "'Inter', Arial, sans-serif" },
] as const;

export const TEXT_COLOR_SWATCHES = [
  { name: 'Jet Black', hex: '#1a1d24' },
  { name: 'Pure White', hex: '#ffffff' },
  { name: 'Rose Pink', hex: '#ff3f6c' },
  { name: 'Crimson', hex: '#c81e1e' },
  { name: 'Royal Blue', hex: '#2563eb' },
  { name: 'Navy', hex: '#1e293b' },
  { name: 'Emerald', hex: '#0d9468' },
  { name: 'Gold', hex: '#d4a017' },
  { name: 'Sunset Orange', hex: '#ea580c' },
  { name: 'Lavender', hex: '#7c3aed' },
  { name: 'Blush', hex: '#fda4af' },
  { name: 'Slate', hex: '#64748b' },
] as const;

export interface StickerDefinition {
  id: string;
  label: string;
  svgInner: string;
  defaultColor: string;
}

export const DESIGN_STICKERS: StickerDefinition[] = [
  {
    id: 'crown',
    label: 'Crown',
    defaultColor: '#d4a017',
    svgInner:
      '<path d="M12 68L6 24l22 18 22-28 22 28 22-18-6 44H12z" fill="CURRENT" stroke="rgba(0,0,0,0.12)" stroke-width="2" stroke-linejoin="round"/><rect x="12" y="72" width="76" height="10" rx="4" fill="CURRENT"/>',
  },
  {
    id: 'heart',
    label: 'Heart',
    defaultColor: '#ff3f6c',
    svgInner:
      '<path d="M50 86C50 86 12 62 12 34c0-12 9.5-21 21-21 7.5 0 13.8 4 17 10 3.2-6 9.5-10 17-10 11.5 0 21 9 21 21 0 28-38 52-38 52z" fill="CURRENT"/>',
  },
  {
    id: 'star',
    label: 'Star',
    defaultColor: '#f59e0b',
    svgInner:
      '<polygon points="50,8 62,36 92,38 69,58 76,88 50,72 24,88 31,58 8,38 38,36" fill="CURRENT" stroke="rgba(0,0,0,0.1)" stroke-width="2" stroke-linejoin="round"/>',
  },
  {
    id: 'bolt',
    label: 'Lightning',
    defaultColor: '#facc15',
    svgInner:
      '<polygon points="58,6 18,54 46,54 38,94 82,42 54,42" fill="CURRENT" stroke="rgba(0,0,0,0.15)" stroke-width="2" stroke-linejoin="round"/>',
  },
  {
    id: 'flame',
    label: 'Flame',
    defaultColor: '#ef4444',
    svgInner:
      '<path d="M52 8c2 18-10 24-10 38 0 6 4 10 8 10s10-5 10-14c12 10 18 22 18 32 0 16-12 22-28 22S22 88 22 70c0-18 16-30 22-46 2-5 5-11 8-16z" fill="CURRENT"/>',
  },
  {
    id: 'smile',
    label: 'Good Vibes',
    defaultColor: '#facc15',
    svgInner:
      '<circle cx="50" cy="50" r="40" fill="CURRENT" stroke="#1a1d24" stroke-width="4"/><circle cx="36" cy="40" r="5" fill="#1a1d24"/><circle cx="64" cy="40" r="5" fill="#1a1d24"/><path d="M31 58c5 12 33 12 38 0" fill="none" stroke="#1a1d24" stroke-width="4.5" stroke-linecap="round"/>',
  },
  {
    id: 'diamond',
    label: 'Diamond',
    defaultColor: '#38bdf8',
    svgInner:
      '<polygon points="24,18 76,18 92,40 50,86 8,40" fill="CURRENT" stroke="rgba(0,0,0,0.15)" stroke-width="2.5" stroke-linejoin="round"/><polyline points="8,40 92,40" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="2"/><polyline points="24,18 38,40 50,86 62,40 76,18" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="2"/>',
  },
  {
    id: 'mountain',
    label: 'Explore',
    defaultColor: '#0d9468',
    svgInner:
      '<circle cx="72" cy="26" r="10" fill="CURRENT" opacity="0.5"/><polygon points="8,80 38,28 58,60 68,46 92,80" fill="CURRENT"/><polygon points="38,28 48,45 40,42 35,47 28,45" fill="rgba(255,255,255,0.75)"/>',
  },
  {
    id: 'wings',
    label: 'SH Crest',
    defaultColor: '#ff3f6c',
    svgInner:
      '<rect x="12" y="12" width="76" height="76" rx="20" fill="CURRENT"/><text x="50" y="61" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="38" fill="#ffffff" letter-spacing="-1">SH</text>',
  },
  {
    id: 'music',
    label: 'Beats',
    defaultColor: '#8b5cf6',
    svgInner:
      '<path d="M40 70V22l38-10v48" fill="none" stroke="CURRENT" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="30" cy="72" r="12" fill="CURRENT"/><circle cx="68" cy="62" r="12" fill="CURRENT"/>',
  },
  {
    id: 'butterfly',
    label: 'Blossom',
    defaultColor: '#ec4899',
    svgInner:
      '<ellipse cx="30" cy="36" rx="18" ry="22" transform="rotate(-24 30 36)" fill="CURRENT"/><ellipse cx="70" cy="36" rx="18" ry="22" transform="rotate(24 70 36)" fill="CURRENT"/><ellipse cx="34" cy="64" rx="13" ry="15" transform="rotate(18 34 64)" fill="CURRENT" opacity="0.88"/><ellipse cx="66" cy="64" rx="13" ry="15" transform="rotate(-18 66 64)" fill="CURRENT" opacity="0.88"/><rect x="47" y="26" width="6" height="46" rx="3" fill="#1a1d24"/>',
  },
  {
    id: 'globe',
    label: 'Studio',
    defaultColor: '#1a1d24',
    svgInner:
      '<circle cx="50" cy="50" r="38" fill="none" stroke="CURRENT" stroke-width="5"/><ellipse cx="50" cy="50" rx="18" ry="38" fill="none" stroke="CURRENT" stroke-width="4"/><line x1="12" y1="50" x2="88" y2="50" stroke="CURRENT" stroke-width="4"/><line x1="18" y1="30" x2="82" y2="30" stroke="CURRENT" stroke-width="3"/><line x1="18" y1="70" x2="82" y2="70" stroke="CURRENT" stroke-width="3"/>',
  },
];

export function buildStickerSvgMarkup(stickerId: string, color?: string): string {
  const def = DESIGN_STICKERS.find((s) => s.id === stickerId);
  if (!def) return '';
  const fill = color || def.defaultColor;
  const inner = def.svgInner.replace(/CURRENT/g, fill);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${inner}</svg>`;
}

export function buildStickerDataUrl(stickerId: string, color?: string): string {
  const svg = buildStickerSvgMarkup(stickerId, color);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export interface CustomPricingRates {
  basePrice: number;
  baseMrp: number;
  frontPrintCharge: number;
  backPrintCharge: number;
  perUploadCharge: number;
}

export function calculateCustomPriceBreakdown(
  frontElements: CustomDesignElement[],
  backElements: CustomDesignElement[],
  quantity: number,
  pricing: CustomPricingRates = CUSTOM_TSHIRT_PRICING
) {
  const hasFront = frontElements.length > 0;
  const hasBack = backElements.length > 0;
  const uploadCount = [...frontElements, ...backElements].filter(
    (el) => el.type === 'image'
  ).length;

  const frontCharge = hasFront ? pricing.frontPrintCharge : 0;
  const backCharge = hasBack ? pricing.backPrintCharge : 0;
  const uploadCharge = uploadCount * pricing.perUploadCharge;
  const customizationCharge = frontCharge + backCharge + uploadCharge;
  const unitPrice = pricing.basePrice + customizationCharge;
  const unitMrp = Math.max(unitPrice, pricing.baseMrp + customizationCharge);
  const totalPrice = unitPrice * quantity;
  const totalMrp = unitMrp * quantity;

  return {
    basePrice: pricing.basePrice,
    frontCharge,
    backCharge,
    uploadCount,
    uploadCharge,
    customizationCharge,
    unitPrice,
    unitMrp,
    totalPrice,
    totalMrp,
  };
}

export function summarizeCustomElements(
  frontElements: CustomDesignElement[],
  backElements: CustomDesignElement[]
): string {
  const parts: string[] = [];
  const describeSide = (label: string, els: CustomDesignElement[]) => {
    if (els.length === 0) return;
    const texts = els.filter((e) => e.type === 'text').map((e) => `"${(e.text || '').trim()}"`);
    const stickers = els.filter((e) => e.type === 'sticker').map((e) => e.stickerLabel || 'Sticker');
    const uploads = els.filter((e) => e.type === 'image').length;
    const bits: string[] = [];
    if (texts.length) bits.push(`Text: ${texts.join(', ')}`);
    if (stickers.length) bits.push(`Stickers: ${stickers.join(', ')}`);
    if (uploads > 0) bits.push(`${uploads} Uploaded Image${uploads > 1 ? 's' : ''}`);
    parts.push(`${label} (${bits.join(' · ')})`);
  };
  describeSide('Front', frontElements);
  describeSide('Back', backElements);
  return parts.join(' | ');
}

/**
 * Resolves either a standard catalog product OR a customized T-shirt cart item
 * into a display-ready Product object without modifying CatalogContext.
 */
export function resolveCartProduct(item: CartItem, products: Product[]): Product | null {
  if (item.custom) {
    const c = item.custom;
    return {
      id: c.customId,
      slug: 'customize',
      name: c.customProductName
        ? `${c.customProductName} (${c.colorName})`
        : `Custom Printed T-Shirt (${c.colorName})`,
      brand: 'STYLEHUB STUDIO',
      department: 'men',
      subCategory: 'T-Shirts',
      price: c.unitPrice,
      mrp: c.mrp,
      discountPercent: Math.round(((c.mrp - c.unitPrice) / c.mrp) * 100),
      rating: 4.9,
      reviewCount: 0,
      images: [c.previewDataUrl],
      sizes: [...CUSTOM_TSHIRT_SIZES],
      colors: [{ name: c.colorName, hex: c.colorHex }],
      description: c.elementsSummary,
      fabric: '100% Combed Cotton (240 GSM)',
      fit: 'Unisex Regular Fit',
      care: 'Wash inside out, cold gentle cycle',
      countryOfOrigin: 'India',
      tags: ['new'],
      inStock: true,
      stockCount: 99,
      sku: 'SH-CUSTOM-TEE',
      createdAt: c.createdAt.slice(0, 10),
    };
  }
  return products.find((p) => p.id === item.productId) ?? null;
}
