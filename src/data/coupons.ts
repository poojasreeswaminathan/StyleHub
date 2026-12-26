import { Coupon } from '../types';

export const INITIAL_COUPONS: Coupon[] = [
  {
    code: 'FIRST20',
    title: 'Flat 20% Off on First Order',
    description: 'Save up to ₹1,000 on orders above ₹1,499.',
    type: 'percent',
    value: 20,
    minOrder: 1499,
    maxDiscount: 1000,
  },
  {
    code: 'STYLE500',
    title: 'Flat ₹500 Off',
    description: 'Applicable on orders worth ₹2,999 and above.',
    type: 'flat',
    value: 500,
    minOrder: 2999,
  },
  {
    code: 'FESTIVE15',
    title: '15% Festive Season Discount',
    description: 'Extra 15% off up to ₹1,500 on orders above ₹2,499.',
    type: 'percent',
    value: 15,
    minOrder: 2499,
    maxDiscount: 1500,
  },
  {
    code: 'SHIPFREE',
    title: '₹199 Instant Savings',
    description: 'Extra ₹199 off on orders above ₹999.',
    type: 'flat',
    value: 199,
    minOrder: 999,
  },
];
