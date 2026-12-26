export type Department = 'men' | 'women' | 'kids' | 'beauty' | 'accessories';

export interface ProductColor {
  name: string;
  hex: string;
}

export interface ProductReview {
  id: string;
  author: string;
  rating: number;
  date: string;
  title: string;
  comment: string;
  verified: boolean;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  brand: string;
  department: Department;
  subCategory: string;
  price: number;        // selling price in INR
  mrp: number;          // original MRP in INR
  discountPercent: number;
  rating: number;
  reviewCount: number;
  images: string[];
  sizes: string[];
  colors: ProductColor[];
  description: string;
  fabric: string;
  fit: string;
  care: string;
  countryOfOrigin: string;
  tags: Array<'trending' | 'bestseller' | 'new' | 'featured' | 'deal'>;
  inStock: boolean;
  stockCount: number;
  sku: string;
  createdAt: string;
  reviews?: ProductReview[];
}

export interface CartItem {
  productId: string;
  size: string;
  color: string;
  quantity: number;
}

export interface Address {
  id: string;
  fullName: string;
  mobile: string;
  pincode: string;
  state: string;
  city: string;
  addressLine: string;
  locality: string;
  type: 'Home' | 'Work';
  isDefault?: boolean;
}

export type OrderStatus =
  | 'Pending Payment'
  | 'Confirmed'
  | 'Packed'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'cancelled' | 'cod_pending';

export type PaymentOptionId = 'upi' | 'gpay' | 'phonepe' | 'card' | 'netbanking' | 'cod';

export interface OrderItem {
  productId: string;
  name: string;
  brand: string;
  image: string;
  size: string;
  color: string;
  quantity: number;
  price: number;
  mrp: number;
}

export interface Order {
  id: string;
  date: string;
  status: OrderStatus;
  items: OrderItem[];
  address: Address;
  paymentMethod: string;
  paymentProvider?: 'razorpay' | 'cod';
  paymentStatus?: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  failureReason?: string;
  subtotal: number;
  discount: number;
  couponDiscount: number;
  deliveryFee: number;
  total: number;
  estimatedDelivery: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  memberSince: string;
  gender?: 'Men' | 'Women' | 'Prefer not to say';
}

export interface Coupon {
  code: string;
  title: string;
  description: string;
  type: 'percent' | 'flat';
  value: number;
  minOrder: number;
  maxDiscount?: number;
}

export interface FilterState {
  subCategories: string[];
  brands: string[];
  sizes: string[];
  colors: string[];
  priceRange: [number, number];
  minDiscount: number;
  minRating: number;
}

export type SortOption = 'popularity' | 'price-asc' | 'price-desc' | 'discount' | 'newest';

export interface HeroSlide {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaText: string;
  ctaLink: string;
  secondaryCtaText?: string;
  secondaryCtaLink?: string;
  image: string;
  offerTag: string;
  theme?: 'light' | 'warm' | 'blush';
}

export interface CategoryTile {
  id: string;
  label: string;
  offer: string;
  image: string;
  link: string;
  department: Department;
}

export interface BrandItem {
  name: string;
  tagline: string;
  offer: string;
  image: string;
  link: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
  actionLabel?: string;
  actionPath?: string;
}
