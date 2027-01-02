import React from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShoppingBag } from 'lucide-react';
import { Product } from '../../types';
import { formatINR } from '../../utils/formatters';
import { useWishlist } from '../../context/WishlistContext';
import { useCart } from '../../context/CartContext';
import { useUI } from '../../context/UIContext';
import { RatingChip } from '../common/RatingStars';
import { Badge } from '../common/Badge';
import './ProductCard.css';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { addToCart } = useCart();
  const { showToast } = useUI();

  const wishlisted = isWishlisted(product.id);

  const handleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const added = toggleWishlist(product.id);
    showToast(
      added ? `${product.brand} added to wishlist` : `Removed from wishlist`,
      added ? 'success' : 'info',
      added ? { label: 'View', path: '/wishlist' } : undefined
    );
  };

  const isOutOfStock = !product.inStock || product.stockCount <= 0;

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock) return;
    const defaultSize = product.sizes[0] ?? 'One Size';
    const defaultColor = product.colors[0]?.name ?? 'Default';
    addToCart(product.id, defaultSize, defaultColor, 1);
    showToast(`Added ${product.name} (${defaultSize}) to bag`, 'success', {
      label: 'Go to Bag',
      path: '/bag',
    });
  };

  const isNew = product.tags.includes('new');
  const isBestseller = product.tags.includes('bestseller');

  return (
    <article className="product-card">
      <Link to={`/product/${product.slug}`} className="product-card-media">
        <img
          src={product.images[0]}
          alt={`${product.brand} ${product.name}`}
          className="product-card-img"
          loading="lazy"
        />

        <div className="product-card-badges">
          {isOutOfStock && <Badge variant="dark">OUT OF STOCK</Badge>}
          {!isOutOfStock && isNew && <Badge variant="solid-primary">New</Badge>}
          {!isOutOfStock && !isNew && isBestseller && <Badge variant="dark">Bestseller</Badge>}
        </div>

        <button
          type="button"
          className={`product-card-wishlist ${wishlisted ? 'is-active' : ''}`}
          onClick={handleWishlist}
          aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
        >
          <Heart size={16} fill={wishlisted ? '#ff3f6c' : 'none'} />
        </button>

        <div className="product-card-rating">
          <RatingChip rating={product.rating} count={product.reviewCount} />
        </div>

        <div className="product-card-quick">
          <button
            type="button"
            className="product-quick-bag-btn"
            onClick={handleQuickAdd}
            disabled={isOutOfStock}
          >
            <ShoppingBag size={13} />
            {isOutOfStock ? 'OUT OF STOCK' : 'Quick Add to Bag'}
          </button>
        </div>
      </Link>

      <Link to={`/product/${product.slug}`} className="product-card-body">
        <span className="product-card-brand">{product.brand}</span>
        <span className="product-card-name">{product.name}</span>

        <div className="product-card-prices tabular-nums">
          <span className="product-card-price">{formatINR(product.price)}</span>
          {product.mrp > product.price && (
            <>
              <span className="product-card-mrp">{formatINR(product.mrp)}</span>
              <span className="product-card-discount">({product.discountPercent}% OFF)</span>
            </>
          )}
        </div>

        {product.colors.length > 1 && (
          <div className="product-card-swatches" aria-label="Available colors">
            {product.colors.slice(0, 4).map((color) => (
              <span
                key={color.name}
                className="product-swatch-dot"
                style={{ backgroundColor: color.hex }}
                title={color.name}
              />
            ))}
          </div>
        )}
      </Link>
    </article>
  );
};
