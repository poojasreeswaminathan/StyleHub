import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Heart,
  ShoppingBag,
  Star,
  Ruler,
  Truck,
  RotateCcw,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Tag,
} from 'lucide-react';
import { useCatalog } from '../../context/CatalogContext';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { ProductReview } from '../../types';
import {
  fetchProductReviews,
  submitProductReview,
} from '../../services/reviewsService';
import {
  DEPARTMENT_LABELS,
  formatDateIN,
  formatINR,
  getEstimatedDeliveryDate,
} from '../../utils/formatters';
import { lookupPincodeRegion } from '../../utils/validators';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { RatingStars } from '../../components/common/RatingStars';
import { ProductGrid } from '../../components/product/ProductGrid';
import { EmptyState } from '../../components/common/EmptyState';
import { INITIAL_COUPONS } from '../../data/coupons';
import './ProductDetailPage.css';

export const ProductDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { products, getProductBySlug, refreshCatalog } = useCatalog();
  const { addToCart } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { user } = useAuth();
  const { showToast } = useUI();

  const product = slug ? getProductBySlug(slug) : undefined;

  const [activeImage, setActiveImage] = useState(0);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [sizeError, setSizeError] = useState('');
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  const [pincode, setPincode] = useState('');
  const [pincodeResult, setPincodeResult] = useState<ReturnType<typeof lookupPincodeRegion> | null>(
    null
  );

  // Real Supabase-backed reviews state
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [averageRating, setAverageRating] = useState<number>(0);
  const [totalReviews, setTotalReviews] = useState<number>(0);
  const [reviewsLoading, setReviewsLoading] = useState<boolean>(false);
  const [hasReviewed, setHasReviewed] = useState<boolean>(false);
  const [reviewFormOpen, setReviewFormOpen] = useState<boolean>(false);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewTitle, setReviewTitle] = useState<string>('');
  const [reviewComment, setReviewComment] = useState<string>('');
  const [reviewError, setReviewError] = useState<string>('');
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setActiveImage(0);
    setSelectedSize(product?.sizes.length === 1 ? product.sizes[0] : '');
    setSelectedColor(product?.colors[0]?.name ?? '');
    setSizeError('');
    setPincodeResult(null);
    setReviewFormOpen(false);
    setReviewError('');
  }, [slug, product?.id]);

  useEffect(() => {
    if (!product) return;
    let cancelled = false;
    setReviewsLoading(true);
    fetchProductReviews(product.id, product.slug, user?.email)
      .then((res) => {
        if (cancelled) return;
        setReviews(res.reviews);
        setAverageRating(res.averageRating);
        setTotalReviews(res.totalReviews);
        setHasReviewed(res.hasReviewed);
      })
      .finally(() => {
        if (!cancelled) setReviewsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [product?.id, product?.slug, user?.email]);

  const similarProducts = useMemo(() => {
    if (!product) return [];
    const sameSub = products.filter(
      (p) => p.id !== product.id && p.subCategory === product.subCategory
    );
    const sameDept = products.filter(
      (p) =>
        p.id !== product.id &&
        p.department === product.department &&
        p.subCategory !== product.subCategory
    );
    return [...sameSub, ...sameDept].slice(0, 4);
  }, [product, products]);

  if (!product) {
    return (
      <div className="container">
        <EmptyState
          icon={<ShoppingBag size={34} />}
          title="Product not found"
          description="This style may have sold out or been moved."
          ctaLabel="Continue Shopping"
          ctaTo="/shop"
        />
      </div>
    );
  }

  const wishlisted = isWishlisted(product.id);
  const isOutOfStock = !product.inStock || product.stockCount <= 0;

  const handleAddToBag = () => {
    if (isOutOfStock) return;
    if (!selectedSize) {
      setSizeError('Please select a size before adding to bag.');
      return;
    }
    setSizeError('');
    addToCart(product.id, selectedSize, selectedColor || 'Default', 1);
    showToast(`Added ${product.name} (${selectedSize}) to bag`, 'success', {
      label: 'Go to Bag',
      path: '/bag',
    });
  };

  const handleWishlist = () => {
    const added = toggleWishlist(product.id);
    showToast(
      added ? `${product.brand} saved to wishlist` : 'Removed from wishlist',
      added ? 'success' : 'info',
      added ? { label: 'View Wishlist', path: '/wishlist' } : undefined
    );
  };

  const handlePincodeCheck = (e: React.FormEvent) => {
    e.preventDefault();
    setPincodeResult(lookupPincodeRegion(pincode));
  };

  return (
    <div className="container pdp-page">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: DEPARTMENT_LABELS[product.department], to: `/${product.department}` },
          { label: product.subCategory, to: `/${product.department}?sub=${encodeURIComponent(product.subCategory)}` },
          { label: product.name },
        ]}
      />

      <div className="pdp-grid">
        {/* Gallery */}
        <div className="pdp-gallery">
          <div className="pdp-thumbs">
            {product.images.map((img, idx) => (
              <button
                key={`${img}-${idx}`}
                type="button"
                className={`pdp-thumb ${activeImage === idx ? 'is-active' : ''}`}
                onClick={() => setActiveImage(idx)}
                aria-label={`View image ${idx + 1}`}
              >
                <img src={img} alt={`${product.name} view ${idx + 1}`} />
              </button>
            ))}
          </div>
          <div className="pdp-main-img-wrap">
            <img
              src={product.images[activeImage] ?? product.images[0]}
              alt={product.name}
              className="pdp-main-img"
            />
          </div>
        </div>

        {/* Info */}
        <div>
          <h1 className="pdp-brand">{product.brand}</h1>
          <p className="pdp-name">{product.name}</p>

          <div className="pdp-rating-row">
            <span className="pdp-rating-val">
              {averageRating.toFixed(1)}
              <Star size={13} fill="#0d9468" color="#0d9468" />
            </span>
            <span style={{ color: 'var(--color-border-strong)' }}>|</span>
            <span style={{ color: 'var(--color-ink-secondary)' }}>
              {totalReviews.toLocaleString('en-IN')} Verified Ratings
            </span>
          </div>

          <div className="pdp-price-block">
            <div className="pdp-prices tabular-nums">
              <span className="pdp-price">{formatINR(product.price)}</span>
              {product.mrp > product.price && (
                <>
                  <span className="pdp-mrp">MRP {formatINR(product.mrp)}</span>
                  <span className="pdp-discount">({product.discountPercent}% OFF)</span>
                </>
              )}
            </div>
            <p className="pdp-tax-note">Inclusive of all taxes</p>
          </div>

          {/* Color Selector */}
          {product.colors.length > 0 && (
            <div className="pdp-option-block">
              <div className="pdp-option-header">
                <span className="pdp-option-label">Color: {selectedColor}</span>
              </div>
              <div className="pdp-colors">
                {product.colors.map((color) => (
                  <button
                    key={color.name}
                    type="button"
                    className={`pdp-color-btn ${selectedColor === color.name ? 'is-active' : ''}`}
                    onClick={() => setSelectedColor(color.name)}
                  >
                    <span
                      className="pdp-color-swatch"
                      style={{ backgroundColor: color.hex }}
                    />
                    {color.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Size Selector */}
          <div className="pdp-option-block">
            <div className="pdp-option-header">
              <span className="pdp-option-label">Select Size</span>
              <button
                type="button"
                className="pdp-size-chart-btn"
                onClick={() => setSizeGuideOpen(true)}
              >
                <Ruler size={14} /> Size Chart
              </button>
            </div>
            <div className="pdp-sizes">
              {product.sizes.map((size) => (
                <button
                  key={size}
                  type="button"
                  className={`pdp-size-btn ${selectedSize === size ? 'is-active' : ''}`}
                  onClick={() => {
                    setSelectedSize(size);
                    setSizeError('');
                  }}
                >
                  {size}
                </button>
              ))}
            </div>
            {sizeError && <p className="pdp-size-error">{sizeError}</p>}
          </div>

          {/* Actions */}
          {isOutOfStock && (
            <p
              style={{
                fontSize: 'var(--text-xs)',
                fontWeight: 800,
                color: 'var(--color-danger)',
                marginBottom: '0.5rem',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
              role="status"
            >
              Out of Stock
            </p>
          )}
          <div className="pdp-actions">
            <Button
              size="lg"
              fullWidth
              disabled={isOutOfStock}
              leftIcon={<ShoppingBag size={18} />}
              onClick={handleAddToBag}
            >
              {isOutOfStock ? 'Out of Stock' : 'Add to Bag'}
            </Button>
            <Button
              size="lg"
              variant={wishlisted ? 'outline-primary' : 'outline'}
              fullWidth
              leftIcon={
                <Heart size={18} fill={wishlisted ? '#ff3f6c' : 'none'} />
              }
              onClick={handleWishlist}
            >
              {wishlisted ? 'Wishlisted' : 'Wishlist'}
            </Button>
          </div>

          {/* Delivery & Pincode Checker */}
          <div className="pdp-delivery-box">
            <div className="pdp-option-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Truck size={15} color="#ff3f6c" /> Delivery Options (India)
            </div>
            <form className="pdp-pincode-form" onSubmit={handlePincodeCheck}>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                className="form-input"
                placeholder="Enter 6-digit pincode (e.g. 400050)"
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <Button type="submit" variant="secondary">
                Check
              </Button>
            </form>
            {pincodeResult && (
              <div
                className="pdp-pincode-result"
                style={{
                  color: pincodeResult.valid ? 'var(--color-success)' : 'var(--color-danger)',
                }}
              >
                {pincodeResult.valid ? (
                  <>
                    <CheckCircle2 size={15} />
                    <span>
                      Delivery to {pincodeResult.city} by{' '}
                      <strong>{getEstimatedDeliveryDate(pincodeResult.deliveryDays)}</strong>
                      {pincodeResult.codAvailable ? ' · COD Available' : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <AlertCircle size={15} />
                    <span>Please enter a valid 6-digit Indian pincode.</span>
                  </>
                )}
              </div>
            )}

            <div className="pdp-delivery-perks">
              <div className="pdp-perk">
                <ShieldCheck size={16} color="#1a1d24" />
                <span>100% Original Products</span>
              </div>
              <div className="pdp-perk">
                <RotateCcw size={16} color="#1a1d24" />
                <span>Easy 14-day returns</span>
              </div>
              <div className="pdp-perk">
                <Tag size={16} color="#ff3f6c" />
                <span>Best offer: <strong>FIRST20</strong></span>
              </div>
            </div>
          </div>

          {/* Product Details */}
          <div className="pdp-specs">
            <h3 className="pdp-option-label">Product Details</h3>
            <p style={{ color: 'var(--color-ink-secondary)', marginTop: '0.6rem', lineHeight: 1.65 }}>
              {product.description}
            </p>
            <div className="pdp-specs-grid">
              <div className="pdp-spec-item">
                <span>Fabric / Material</span>
                <strong>{product.fabric}</strong>
              </div>
              <div className="pdp-spec-item">
                <span>Fit / Dimension</span>
                <strong>{product.fit}</strong>
              </div>
              <div className="pdp-spec-item">
                <span>Care Instructions</span>
                <strong>{product.care}</strong>
              </div>
              <div className="pdp-spec-item">
                <span>Country of Origin</span>
                <strong>{product.countryOfOrigin}</strong>
              </div>
              <div className="pdp-spec-item">
                <span>SKU Code</span>
                <strong>{product.sku}</strong>
              </div>
              <div className="pdp-spec-item">
                <span>Availability</span>
                <strong style={{ color: product.inStock ? 'var(--color-success)' : 'var(--color-danger)' }}>
                  {product.inStock ? `In Stock (${product.stockCount} left)` : 'Out of Stock'}
                </strong>
              </div>
            </div>
          </div>

          {/* Available Coupons */}
          <div className="pdp-specs">
            <h3 className="pdp-option-label">Best Offers</h3>
            <ul style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {INITIAL_COUPONS.slice(0, 2).map((c) => (
                <li key={c.code} style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-secondary)' }}>
                  <strong style={{ color: 'var(--color-primary)' }}>{c.code}</strong> — {c.description}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Reviews */}
      <section className="pdp-reviews-section">
        <div className="section-header" style={{ marginBottom: '1rem' }}>
          <div>
            <h2 className="section-title">Ratings & Reviews</h2>
            <p className="section-subtitle">
              Average {averageRating.toFixed(1)}/5 based on{' '}
              {totalReviews.toLocaleString('en-IN')} buyer ratings
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {!hasReviewed && (
              <Button
                variant="outline"
                onClick={() => {
                  setReviewError('');
                  setReviewFormOpen((v) => !v);
                }}
              >
                {reviewFormOpen ? 'Cancel Review' : 'Write a Review'}
              </Button>
            )}
            <Button variant="outline" onClick={() => navigate('/profile?tab=orders')}>
              View My Orders
            </Button>
          </div>
        </div>

        {reviewFormOpen && (
          <form
            className="pdp-review-card"
            style={{ marginBottom: '1rem' }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!product) return;
              setReviewError('');
              if (!user?.email) {
                setReviewError('Please sign in with your customer account to submit a review.');
                return;
              }
              setSubmittingReview(true);
              const res = await submitProductReview({
                productId: product.id,
                productSlug: product.slug,
                productName: product.name,
                customerName: user.name,
                customerEmail: user.email,
                rating: reviewRating,
                title: reviewTitle.trim(),
                comment: reviewComment.trim(),
              });
              setSubmittingReview(false);
              if (!res.ok || !res.review) {
                setReviewError(res.error || 'Unable to submit review.');
                return;
              }
              setReviews((prev) => [res.review!, ...prev]);
              setAverageRating(res.averageRating ?? reviewRating);
              setTotalReviews(res.totalReviews ?? totalReviews + 1);
              setHasReviewed(true);
              setReviewFormOpen(false);
              setReviewTitle('');
              setReviewComment('');
              refreshCatalog().catch(() => {});
              showToast('Thank you! Your verified review has been saved.', 'success');
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
              <strong style={{ fontSize: 'var(--text-sm)' }}>Write a Verified Buyer Review</strong>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    aria-label={`Rate ${star} stars`}
                    style={{ padding: 2 }}
                  >
                    <Star
                      size={18}
                      fill={star <= reviewRating ? '#f59e0b' : 'none'}
                      color={star <= reviewRating ? '#f59e0b' : '#cbd5e1'}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input
                type="text"
                className="form-input"
                placeholder="Review headline (e.g., Great fabric & fit)"
                maxLength={100}
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                required
              />
              <textarea
                rows={3}
                className="form-textarea"
                placeholder="Share your experience with this product..."
                maxLength={600}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                required
              />
              {reviewError && (
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-danger)', fontWeight: 600 }} role="alert">
                  {reviewError}
                </p>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button type="submit" disabled={submittingReview}>
                  {submittingReview ? 'Submitting...' : 'Submit Review'}
                </Button>
              </div>
            </div>
          </form>
        )}

        {reviewsLoading ? (
          <div className="pdp-review-card">
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink-muted)' }}>
              Loading customer reviews...
            </p>
          </div>
        ) : reviews.length === 0 ? (
          <div className="pdp-review-card">
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink-muted)' }}>
              No reviews yet. Be the first to review this product!
            </p>
          </div>
        ) : (
          reviews.map((rev) => (
            <div key={rev.id} className="pdp-review-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <RatingStars rating={rev.rating} />
                  <strong style={{ fontSize: 'var(--text-sm)' }}>{rev.title}</strong>
                </div>
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-muted)' }}>
                  {formatDateIN(rev.date)}
                </span>
              </div>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink-secondary)' }}>
                {rev.comment}
              </p>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-muted)', marginTop: 6 }}>
                {rev.author} {rev.verified && '· Verified Buyer'}
              </p>
            </div>
          ))
        )}
      </section>

      {/* Similar Products */}
      {similarProducts.length > 0 && (
        <section className="pdp-similar">
          <div className="section-header">
            <div>
              <p className="section-eyebrow">You May Also Like</p>
              <h2 className="section-title">Similar Styles</h2>
            </div>
            <Link to={`/${product.department}`} className="section-link">
              View All {DEPARTMENT_LABELS[product.department]}
            </Link>
          </div>
          <ProductGrid products={similarProducts} />
        </section>
      )}

      {/* Size Guide Modal */}
      <Modal
        isOpen={sizeGuideOpen}
        onClose={() => setSizeGuideOpen(false)}
        title="Indian Standard Size Guide (in inches)"
        size="md"
      >
        <table className="size-table">
          <thead>
            <tr>
              <th>Size</th>
              <th>Chest / Bust</th>
              <th>Waist</th>
              <th>Hip</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>XS</td><td>34–35"</td><td>26–28"</td><td>35–36"</td></tr>
            <tr><td>S</td><td>36–37"</td><td>28–30"</td><td>37–38"</td></tr>
            <tr><td>M</td><td>38–40"</td><td>31–33"</td><td>39–41"</td></tr>
            <tr><td>L</td><td>41–43"</td><td>34–36"</td><td>42–44"</td></tr>
            <tr><td>XL</td><td>44–46"</td><td>37–39"</td><td>45–47"</td></tr>
            <tr><td>XXL</td><td>47–49"</td><td>40–42"</td><td>48–50"</td></tr>
          </tbody>
        </table>
      </Modal>
    </div>
  );
};
