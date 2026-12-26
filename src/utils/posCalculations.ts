import {
  PosBillItem,
  PosBillTotals,
  PosCartItem,
  PosDiscountType,
  PosGstMode,
  PosTaxSettings,
} from '../types/pos';

export const DEFAULT_POS_SETTINGS: PosTaxSettings = {
  gstRate: 12,
  gstMode: 'exclusive',
  storeName: 'STYLEHUB',
  storeAddress: '16th Road, Bandra West, Mumbai, Maharashtra 400050',
  storePhone: '+91 22 4000 5050',
  storeGstin: '27AABCS1429B1Z5',
};

export const GST_RATE_OPTIONS = [0, 5, 12, 18, 28];

const round2 = (n: number): number => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/**
 * Generates a deterministic retail barcode from SKU so every product is searchable by barcode
 * without duplicating product data.
 */
export const getProductBarcode = (sku: string, id: string): string => {
  const seed = `${sku || id}`.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 99999999;
  }
  return `890${String(Math.abs(hash)).padStart(8, '0')}0`;
};

export const generateBillNumber = (): string => {
  const d = new Date();
  const y = d.getFullYear().toString().slice(-2);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `SHPOS-${y}${m}${day}-${rand}`;
};

export const calculateLineDiscount = (
  lineSubtotal: number,
  discountType: PosDiscountType,
  discountValue: number
): number => {
  const safeVal = Number.isFinite(discountValue) ? Math.max(0, discountValue) : 0;
  if (lineSubtotal <= 0 || safeVal <= 0) return 0;
  if (discountType === 'percent') {
    const pct = Math.min(100, safeVal);
    return round2((lineSubtotal * pct) / 100);
  }
  return round2(Math.min(lineSubtotal, safeVal));
};

export const buildPosBillItems = (cartItems: PosCartItem[]): PosBillItem[] => {
  return cartItems.map((item) => {
    const qty = Math.max(0, Math.floor(item.quantity));
    const unitPrice = round2(Math.max(0, item.unitPrice));
    const lineSubtotal = round2(unitPrice * qty);
    const discountAmount = calculateLineDiscount(
      lineSubtotal,
      item.discountType,
      item.discountValue
    );
    const lineTotal = round2(Math.max(0, lineSubtotal - discountAmount));

    return {
      productId: item.productId,
      name: item.name,
      brand: item.brand,
      category: item.category,
      sku: item.sku,
      size: item.size,
      quantity: qty,
      unitPrice,
      lineSubtotal,
      discountType: item.discountType,
      discountValue: Math.max(0, Number(item.discountValue) || 0),
      discountAmount,
      lineTotal,
    };
  });
};

export const calculatePosTotals = (
  cartItems: PosCartItem[],
  overallDiscountType: PosDiscountType,
  overallDiscountValue: number,
  gstRate: number,
  gstMode: PosGstMode
): PosBillTotals => {
  const lines = buildPosBillItems(cartItems);
  const subtotal = round2(lines.reduce((s, l) => s + l.lineSubtotal, 0));
  const itemDiscountTotal = round2(lines.reduce((s, l) => s + l.discountAmount, 0));
  const afterItemDiscounts = round2(Math.max(0, subtotal - itemDiscountTotal));

  const overallDiscountAmount = calculateLineDiscount(
    afterItemDiscounts,
    overallDiscountType,
    overallDiscountValue
  );
  const totalDiscount = round2(itemDiscountTotal + overallDiscountAmount);
  const netAfterDiscount = round2(Math.max(0, afterItemDiscounts - overallDiscountAmount));

  const safeGstRate = Number.isFinite(gstRate) ? Math.min(28, Math.max(0, gstRate)) : 0;

  let taxableAmount = netAfterDiscount;
  let gstAmount = 0;
  let rawTotal = netAfterDiscount;

  if (safeGstRate > 0 && netAfterDiscount > 0) {
    if (gstMode === 'inclusive') {
      taxableAmount = round2(netAfterDiscount / (1 + safeGstRate / 100));
      gstAmount = round2(netAfterDiscount - taxableAmount);
      rawTotal = netAfterDiscount;
    } else {
      taxableAmount = netAfterDiscount;
      gstAmount = round2((taxableAmount * safeGstRate) / 100);
      rawTotal = round2(taxableAmount + gstAmount);
    }
  }

  const cgstAmount = round2(gstAmount / 2);
  const sgstAmount = round2(gstAmount - cgstAmount);
  const grandTotal = Math.round(rawTotal);
  const roundOff = round2(grandTotal - rawTotal);

  return {
    subtotal,
    itemDiscountTotal,
    afterItemDiscounts,
    overallDiscountAmount,
    totalDiscount,
    taxableAmount,
    gstAmount,
    cgstAmount,
    sgstAmount,
    rawTotal,
    roundOff,
    grandTotal,
  };
};

export const validateCartStock = (
  cartItems: PosCartItem[]
): { ok: boolean; errors: string[] } => {
  const errors: string[] = [];
  if (cartItems.length === 0) {
    return { ok: false, errors: ['Add at least one product to the billing cart.'] };
  }

  // Group quantities by productId across sizes to prevent overselling total product stock
  const byProduct = new Map<string, { name: string; qty: number; maxStock: number }>();
  for (const item of cartItems) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      errors.push(`Invalid quantity for "${item.name}".`);
      continue;
    }
    const existing = byProduct.get(item.productId);
    if (existing) {
      existing.qty += item.quantity;
    } else {
      byProduct.set(item.productId, {
        name: item.name,
        qty: item.quantity,
        maxStock: item.maxStock,
      });
    }
  }

  for (const entry of byProduct.values()) {
    if (entry.maxStock <= 0) {
      errors.push(`"${entry.name}" is out of stock.`);
    } else if (entry.qty > entry.maxStock) {
      errors.push(
        `Insufficient stock for "${entry.name}" (requested ${entry.qty}, available ${entry.maxStock}).`
      );
    }
  }

  return { ok: errors.length === 0, errors };
};
