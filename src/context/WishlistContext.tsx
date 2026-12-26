import React, { createContext, useCallback, useContext } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';

interface WishlistContextValue {
  productIds: string[];
  wishlistCount: number;
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (productId: string) => boolean; // returns true if added
  removeFromWishlist: (productId: string) => void;
  clearWishlist: () => void;
}

const WishlistContext = createContext<WishlistContextValue | undefined>(undefined);

export const WishlistProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [productIds, setProductIds] = useLocalStorage<string[]>('stylehub_wishlist_v1', []);

  const isWishlisted = useCallback(
    (productId: string) => productIds.includes(productId),
    [productIds]
  );

  const toggleWishlist = useCallback(
    (productId: string) => {
      let added = false;
      setProductIds((prev) => {
        if (prev.includes(productId)) {
          added = false;
          return prev.filter((id) => id !== productId);
        }
        added = true;
        return [productId, ...prev];
      });
      return added;
    },
    [setProductIds]
  );

  const removeFromWishlist = useCallback(
    (productId: string) => {
      setProductIds((prev) => prev.filter((id) => id !== productId));
    },
    [setProductIds]
  );

  const clearWishlist = useCallback(() => setProductIds([]), [setProductIds]);

  return (
    <WishlistContext.Provider
      value={{
        productIds,
        wishlistCount: productIds.length,
        isWishlisted,
        toggleWishlist,
        removeFromWishlist,
        clearWishlist,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
};

export const useWishlist = (): WishlistContextValue => {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider');
  return ctx;
};
