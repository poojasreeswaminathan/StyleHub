import React, { createContext, useCallback, useContext, useMemo } from 'react';
import { CartItem, Coupon, CustomTshirtData } from '../types';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { INITIAL_COUPONS } from '../data/coupons';

export interface AppliedCoupon {
  coupon: Coupon;
  discount: number;
}

interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  appliedCouponCode: string | null;
  addToCart: (productId: string, size: string, color: string, quantity?: number) => void;
  addCustomToCart: (size: string, color: string, quantity: number, custom: CustomTshirtData) => void;
  attachSavedDesignId: (customId: string, savedDesignId: string) => void;
  updateQuantity: (productId: string, size: string, color: string, quantity: number) => void;
  updateSize: (productId: string, oldSize: string, color: string, newSize: string) => void;
  removeFromCart: (productId: string, size: string, color: string) => void;
  clearCart: () => void;
  applyCoupon: (code: string, bagSubtotal: number) => { ok: boolean; message: string; discount: number };
  removeCoupon: () => void;
  getCouponDiscount: (code: string | null, bagSubtotal: number) => AppliedCoupon | null;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

const makeKey = (id: string, size: string, color: string) => `${id}__${size}__${color}`;

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useLocalStorage<CartItem[]>('stylehub_cart_v1', []);
  const [appliedCouponCode, setAppliedCouponCode] = useLocalStorage<string | null>(
    'stylehub_coupon_v1',
    null
  );

  const addToCart = useCallback(
    (productId: string, size: string, color: string, quantity = 1) => {
      setItems((prev) => {
        const key = makeKey(productId, size, color);
        const existingIdx = prev.findIndex(
          (i) => makeKey(i.productId, i.size, i.color) === key
        );
        if (existingIdx >= 0) {
          return prev.map((item, idx) =>
            idx === existingIdx
              ? { ...item, quantity: Math.min(10, item.quantity + quantity) }
              : item
          );
        }
        return [...prev, { productId, size, color, quantity: Math.min(10, quantity) }];
      });
    },
    [setItems]
  );

  const addCustomToCart = useCallback(
    (size: string, color: string, quantity: number, custom: CustomTshirtData) => {
      setItems((prev) => [
        ...prev,
        {
          productId: custom.customId,
          size,
          color,
          quantity: Math.min(10, Math.max(1, quantity)),
          custom,
        },
      ]);
    },
    [setItems]
  );

  const updateQuantity = useCallback(
    (productId: string, size: string, color: string, quantity: number) => {
      if (quantity <= 0) {
        setItems((prev) =>
          prev.filter(
            (i) => makeKey(i.productId, i.size, i.color) !== makeKey(productId, size, color)
          )
        );
        return;
      }
      setItems((prev) =>
        prev.map((i) =>
          makeKey(i.productId, i.size, i.color) === makeKey(productId, size, color)
            ? { ...i, quantity: Math.min(10, quantity) }
            : i
        )
      );
    },
    [setItems]
  );

  const updateSize = useCallback(
    (productId: string, oldSize: string, color: string, newSize: string) => {
      if (oldSize === newSize) return;
      setItems((prev) => {
        const oldKey = makeKey(productId, oldSize, color);
        const newKey = makeKey(productId, newSize, color);
        const oldItem = prev.find((i) => makeKey(i.productId, i.size, i.color) === oldKey);
        if (!oldItem) return prev;
        const targetItem = prev.find((i) => makeKey(i.productId, i.size, i.color) === newKey);
        if (targetItem) {
          return prev
            .filter((i) => makeKey(i.productId, i.size, i.color) !== oldKey)
            .map((i) =>
              makeKey(i.productId, i.size, i.color) === newKey
                ? { ...i, quantity: Math.min(10, i.quantity + oldItem.quantity) }
                : i
            );
        }
        return prev.map((i) =>
          makeKey(i.productId, i.size, i.color) === oldKey ? { ...i, size: newSize } : i
        );
      });
    },
    [setItems]
  );

  const removeFromCart = useCallback(
    (productId: string, size: string, color: string) => {
      setItems((prev) =>
        prev.filter(
          (i) => makeKey(i.productId, i.size, i.color) !== makeKey(productId, size, color)
        )
      );
    },
    [setItems]
  );

  const clearCart = useCallback(() => {
    setItems([]);
    setAppliedCouponCode(null);
  }, [setItems, setAppliedCouponCode]);

  const getCouponDiscount = useCallback(
    (code: string | null, bagSubtotal: number): AppliedCoupon | null => {
      if (!code) return null;
      const coupon = INITIAL_COUPONS.find((c) => c.code.toUpperCase() === code.toUpperCase());
      if (!coupon || bagSubtotal < coupon.minOrder) return null;
      const rawDiscount =
        coupon.type === 'percent' ? (bagSubtotal * coupon.value) / 100 : coupon.value;
      const capped = coupon.maxDiscount ? Math.min(rawDiscount, coupon.maxDiscount) : rawDiscount;
      return { coupon, discount: Math.round(capped) };
    },
    []
  );

  const applyCoupon = useCallback(
    (code: string, bagSubtotal: number) => {
      const trimmed = code.trim().toUpperCase();
      const coupon = INITIAL_COUPONS.find((c) => c.code.toUpperCase() === trimmed);
      if (!coupon) {
        return { ok: false, message: 'Invalid coupon code. Try STYLE500 or FIRST20.', discount: 0 };
      }
      if (bagSubtotal < coupon.minOrder) {
        return {
          ok: false,
          message: `Add ₹${coupon.minOrder - bagSubtotal} more to unlock ${coupon.code}.`,
          discount: 0,
        };
      }
      setAppliedCouponCode(coupon.code);
      const calc = getCouponDiscount(coupon.code, bagSubtotal);
      return {
        ok: true,
        message: `${coupon.code} applied! You saved ₹${calc?.discount ?? 0}.`,
        discount: calc?.discount ?? 0,
      };
    },
    [getCouponDiscount, setAppliedCouponCode]
  );

  const removeCoupon = useCallback(() => setAppliedCouponCode(null), [setAppliedCouponCode]);

  const attachSavedDesignId = useCallback(
    (customId: string, savedDesignId: string) => {
      setItems((prev) =>
        prev.map((i) =>
          i.custom && i.custom.customId === customId
            ? { ...i, custom: { ...i.custom, savedDesignId } }
            : i
        )
      );
    },
    [setItems]
  );

  const itemCount = useMemo(() => items.reduce((sum, i) => sum + i.quantity, 0), [items]);

  return (
    <CartContext.Provider
      value={{
        items,
        itemCount,
        appliedCouponCode,
        addToCart,
        addCustomToCart,
        attachSavedDesignId,
        updateQuantity,
        updateSize,
        removeFromCart,
        clearCart,
        applyCoupon,
        removeCoupon,
        getCouponDiscount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = (): CartContextValue => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
};
