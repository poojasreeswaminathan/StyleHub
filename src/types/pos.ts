export type PosPaymentMethod =
  | 'Cash at Counter'
  | 'Cash'
  | 'UPI Manual'
  | 'Card Demo'
  | 'UPI'
  | 'Card'
  | 'Razorpay';
export type PosPaymentStatus = 'pending' | 'paid' | 'failed' | 'cancelled';
export type PosDiscountType = 'flat' | 'percent';
export type PosGstMode = 'exclusive' | 'inclusive';
export type PosPaperWidth = '58mm' | '80mm';

export interface PosCartItem {
  key: string; // `${productId}__${size}`
  productId: string;
  name: string;
  brand: string;
  category: string;
  sku: string;
  barcode: string;
  image: string;
  size: string;
  unitPrice: number;
  maxStock: number;
  quantity: number;
  discountType: PosDiscountType;
  discountValue: number;
}

export interface PosBillItem {
  productId: string;
  name: string;
  brand: string;
  category: string;
  sku: string;
  size: string;
  quantity: number;
  unitPrice: number;
  lineSubtotal: number;
  discountType: PosDiscountType;
  discountValue: number;
  discountAmount: number;
  lineTotal: number;
}

export interface PosTaxSettings {
  gstRate: number; // e.g., 0, 5, 12, 18, 28
  gstMode: PosGstMode;
  storeName: string;
  storeAddress: string;
  storePhone: string;
  storeGstin: string;
}

export interface PosBillTotals {
  subtotal: number;
  itemDiscountTotal: number;
  afterItemDiscounts: number;
  overallDiscountAmount: number;
  totalDiscount: number;
  taxableAmount: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  rawTotal: number;
  roundOff: number;
  grandTotal: number;
}

export interface PosBill {
  id: string;
  billNumber: string;
  idempotencyKey?: string;
  customerName: string;
  customerPhone?: string;
  items: PosBillItem[];
  subtotal: number;
  itemDiscountTotal: number;
  overallDiscountType: PosDiscountType;
  overallDiscountValue: number;
  overallDiscountAmount: number;
  totalDiscount: number;
  taxableAmount: number;
  gstRate: number;
  gstMode: PosGstMode;
  gstAmount: number;
  roundOff: number;
  grandTotal: number;
  paymentMethod: PosPaymentMethod;
  paymentStatus: PosPaymentStatus;
  isDemo?: boolean;
  amountReceived?: number;
  balanceAmount?: number;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  paperWidth: PosPaperWidth;
  stockDeducted: boolean;
  createdBy?: string;
  notes?: string;
  paidAt?: string;
  createdAt: string;
}
