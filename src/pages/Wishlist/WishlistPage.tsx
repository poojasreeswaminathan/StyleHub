import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShoppingBag, X } from 'lucide-react';
import { useWishlist } from '../../context/WishlistContext';
import { useCatalog } from '../../context/CatalogContext';
import { useCart } from '../../context/CartContext';
import { useUI } from '../../context/UIContext';
import { formatINR } from '../../utils/formatters';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import './WishlistPage.css';

export const WishlistPage: React.FC = () => {
  const { productIds, removeFromWishlist } = useWishlist();
  const { products } = useCatalog();
  const { addToCart } = useCart();
  const { showToast } = useUI();

  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});

  const savedProducts = productIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const handleMoveToBag = (productId: string) => {
    const product = savedProducts.find((p) => p.id === productId);
    if (!product || !product.inStock) return;
    const size = selectedSizes[productId] || product.sizes[0] || 'One Size';
    const color = product.colors[0]?.name || 'Default';
    addToCart(product.id, size, color, 1);
    removeFromWishlist(product.id);
    showToast(`Moved ${product.name} (${size}) to bag`, 'success', {
      label: 'Go to Bag',
      path: '/bag',
    });
  };

  return (
    <div className="container wishlist-page">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Wishlist' }]} />

      {savedProducts.length === 0 ? (
        <EmptyState
          icon={<Heart size={34} />}
          title="Your Wishlist is empty"
          description="Save your favourite outfits, footwear & accessories here so you never lose track of them."
          ctaLabel="Explore Fashion"
          ctaTo="/shop"
        />
      ) : (
        <>
          <div className="wishlist-header">
            <h1 className="wishlist-title">
              My Wishlist
              <span className="wishlist-count tabular-nums">({savedProducts.length} items)</span>
            </h1>
          </div>

          <div className="wishlist-grid">
            {savedProducts.map((product) => (
              <article key={product.id} className="wishlist-card">
                <Link to={`/product/${product.slug}`} className="wishlist-card-media">
                  <img src={product.images[0]} alt={product.name} />
                  <button
                    type="button"
                    className="wishlist-remove-btn"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      removeFromWishlist(product.id);
                      showToast('Removed from wishlist', 'info');
                    }}
                    aria-label="Remove from wishlist"
                  >
                    <X size={15} />
                  </button>
                </Link>

                <div className="wishlist-card-body">
                  <div className="wishlist-card-brand">{product.brand}</div>
                  <Link to={`/product/${product.slug}`} className="wishlist-card-name">
                    {product.name}
                  </Link>
                  <div className="wishlist-card-prices tabular-nums">
                    <span className="product-card-price">{formatINR(product.price)}</span>
                    {product.mrp > product.price && (
                      <>
                        <span className="product-card-mrp">{formatINR(product.mrp)}</span>
                        <span className="product-card-discount">({product.discountPercent}% OFF)</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="wishlist-card-footer">
                  {product.sizes.length > 1 && (
                    <select
                      className="wishlist-size-select"
                      value={selectedSizes[product.id] || product.sizes[0]}
                      onChange={(e) =>
                        setSelectedSizes((prev) => ({
                          ...prev,
                          [product.id]: e.target.value,
                        }))
                      }
                      aria-label={`Select size for ${product.name}`}
                    >
                      {product.sizes.map((sz) => (
                        <option key={sz} value={sz}>
                          Size: {sz}
                        </option>
                      ))}
                    </select>
                  )}
                  <Button
                    variant="outline-primary"
                    size="sm"
                    fullWidth
                    disabled={!product.inStock}
                    leftIcon={<ShoppingBag size={14} />}
                    onClick={() => handleMoveToBag(product.id)}
                  >
                    {product.inStock ? 'Move to Bag' : 'Out of Stock'}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
