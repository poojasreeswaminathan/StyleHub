import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  Trash2,
  Truck,
  Tag,
  Heart,
  Minus,
  Plus,
  ArrowRight,
  X,
} from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useCatalog } from '../../context/CatalogContext';
import { useWishlist } from '../../context/WishlistContext';
import { useUI } from '../../context/UIContext';
import { formatINR } from '../../utils/formatters';
import { INITIAL_COUPONS } from '../../data/coupons';
import { CUSTOM_TSHIRT_COLORS, resolveCartProduct } from '../../data/customTshirt';
import { fetchPublishedCustomTshirts } from '../../services/customProductService';
import { CustomTshirtProduct } from '../../types/customProduct';
import { useAuth } from '../../context/AuthContext';
import { saveCustomerDesign } from '../../services/customerDesignService';
import { renderCustomTeePreview } from '../../utils/renderCustomTeePreview';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import './BagPage.css';

export const FREE_DELIVERY_THRESHOLD = 999;
export const DELIVERY_CHARGE = 79;

export const BagPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    items,
    appliedCouponCode,
    updateQuantity,
    updateSize,
    removeFromCart,
    attachSavedDesignId,
    applyCoupon,
    removeCoupon,
    getCouponDiscount,
  } = useCart();
  const { products, refreshCatalog } = useCatalog();
  const { user } = useAuth();
  const { toggleWishlist, isWishlisted } = useWishlist();
  const { showToast } = useUI();
  const syncingRef = useRef<Set<string>>(new Set());
  const [customProductsMap, setCustomProductsMap] = useState<Map<string, CustomTshirtProduct>>(
    new Map()
  );

  useEffect(() => {
    refreshCatalog().catch(() => {});
    fetchPublishedCustomTshirts()
      .then((list) => {
        setCustomProductsMap(new Map(list.map((p) => [p.id, p])));
      })
      .catch(() => {});
  }, [refreshCatalog]);

  // Automatically sync any customer-created custom cart items that do not yet have a savedDesignId
  useEffect(() => {
    const unsynced = items.filter(
      (i) =>
        i.custom &&
        !i.custom.savedDesignId &&
        ((i.custom.frontElements?.length || 0) > 0 || (i.custom.backElements?.length || 0) > 0) &&
        !syncingRef.current.has(i.custom.customId)
    );
    if (unsynced.length === 0) return;

    unsynced.forEach(async (item) => {
      const c = item.custom!;
      syncingRef.current.add(c.customId);
      try {
        const colorObj =
          CUSTOM_TSHIRT_COLORS.find(
            (col) => col.name.toLowerCase() === c.colorName.toLowerCase()
          ) || {
            id: c.colorName.toLowerCase(),
            name: c.colorName,
            hex: c.colorHex,
            shade: c.colorHex,
            highlight: c.colorHex,
            stroke: '#d0d5dd',
            isLight: c.colorHex.toLowerCase() === '#ffffff',
            defaultTextColor: '#1a1d24',
          };
        const [frontUrl, backUrl] = await Promise.all([
          renderCustomTeePreview(colorObj, 'front', c.frontElements || [], {
            width: 648,
            height: 864,
            showBadge: false,
          }),
          renderCustomTeePreview(colorObj, 'back', c.backElements || [], {
            width: 648,
            height: 864,
            showBadge: false,
          }),
        ]);
        const saved = await saveCustomerDesign({
          customerUserId: user?.id,
          customerName: user?.name || 'Guest Designer',
          customerEmail: user?.email,
          customProductId: c.customProductId,
          customProductName: c.customProductName || 'STYLEHUB Studio Combed Cotton Tee',
          colorName: c.colorName,
          colorHex: c.colorHex,
          size: item.size,
          frontElements: c.frontElements || [],
          backElements: c.backElements || [],
          printSettings: { dpi: 300, selectedSize: item.size },
          frontPreviewDataUrl: frontUrl,
          backPreviewDataUrl: backUrl,
          basePrice: c.basePrice,
          customizationCharge: c.customizationCharge,
          totalPrice: c.unitPrice,
          status: 'Added to Bag',
        });
        attachSavedDesignId(c.customId, saved.id);
      } catch {
        syncingRef.current.delete(c.customId);
      }
    });
  }, [items, user, attachSavedDesignId]);

  const [couponInput, setCouponInput] = useState('');
  const [couponFeedback, setCouponFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const enrichedItems = useMemo(() => {
    return items
      .map((item) => {
        const product = resolveCartProduct(item, products);
        if (!product) return null;
        let availableStock = product.inStock ? product.stockCount : 0;
        if (item.custom?.customProductId) {
          const customProd = customProductsMap.get(item.custom.customProductId);
          if (customProd) {
            availableStock = customProd.isInStock ? customProd.stockCount : 0;
          }
        }
        const isOutOfStock = availableStock <= 0;
        const exceedsStock = !isOutOfStock && item.quantity > availableStock;
        return { ...item, product, availableStock, isOutOfStock, exceedsStock };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [items, products, customProductsMap]);

  const hasStockIssues = useMemo(
    () => enrichedItems.some((i) => i.isOutOfStock || i.exceedsStock),
    [enrichedItems]
  );

  const totals = useMemo(() => {
    const totalMrp = enrichedItems.reduce((s, i) => s + i.product.mrp * i.quantity, 0);
    const sellingSubtotal = enrichedItems.reduce((s, i) => s + i.product.price * i.quantity, 0);
    const productDiscount = totalMrp - sellingSubtotal;
    const applied = getCouponDiscount(appliedCouponCode, sellingSubtotal);
    const couponDiscount = applied?.discount ?? 0;
    const afterDiscount = Math.max(0, sellingSubtotal - couponDiscount);
    const deliveryFee =
      afterDiscount === 0 || afterDiscount >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_CHARGE;
    const finalTotal = afterDiscount + deliveryFee;

    return {
      totalMrp,
      sellingSubtotal,
      productDiscount,
      applied,
      couponDiscount,
      deliveryFee,
      finalTotal,
      amountForFreeShip: Math.max(0, FREE_DELIVERY_THRESHOLD - afterDiscount),
    };
  }, [enrichedItems, appliedCouponCode, getCouponDiscount]);

  const handleApplyCoupon = (codeToApply?: string) => {
    const code = codeToApply ?? couponInput;
    const res = applyCoupon(code, totals.sellingSubtotal);
    setCouponFeedback({ ok: res.ok, msg: res.message });
    if (res.ok) setCouponInput('');
  };

  const handleMoveToWishlist = (productId: string, size: string, color: string) => {
    if (!isWishlisted(productId)) {
      toggleWishlist(productId);
    }
    removeFromCart(productId, size, color);
    showToast('Moved item to your Wishlist', 'info');
  };

  if (enrichedItems.length === 0) {
    return (
      <div className="container bag-page">
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Shopping Bag' }]} />
        <EmptyState
          icon={<ShoppingBag size={34} />}
          title="Hey, your bag feels light!"
          description="There's nothing in your bag yet. Explore our latest collections and add styles you love."
          ctaLabel="Start Shopping"
          ctaTo="/shop"
        />
      </div>
    );
  }

  return (
    <div className="container bag-page">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Shopping Bag' }]} />

      <div className="wishlist-header" style={{ borderBottom: 'none', marginBottom: 0 }}>
        <h1 className="wishlist-title">
          Shopping Bag
          <span className="wishlist-count tabular-nums">
            ({enrichedItems.reduce((s, i) => s + i.quantity, 0)} items)
          </span>
        </h1>
      </div>

      <div className="bag-layout">
        <div>
          <div className="free-ship-banner">
            <Truck size={18} />
            {totals.deliveryFee === 0 ? (
              <span>Yay! You've unlocked FREE Express Delivery on this order.</span>
            ) : (
              <span>
                Add <strong>{formatINR(totals.amountForFreeShip)}</strong> more to get FREE Express
                Delivery!
              </span>
            )}
          </div>

          <div className="bag-items-list">
            {enrichedItems.map((item) => {
              const targetHref = item.custom ? '/customize' : `/product/${item.product.slug}`;
              return (
              <div
                key={`${item.productId}-${item.size}-${item.color}`}
                className="bag-item"
              >
                <Link to={targetHref}>
                  <img
                    src={item.product.images[0]}
                    alt={item.product.name}
                    className="bag-item-img"
                  />
                </Link>

                <button
                  type="button"
                  className="bag-item-remove"
                  onClick={() => {
                    removeFromCart(item.productId, item.size, item.color);
                    showToast('Item removed from bag', 'info');
                  }}
                  aria-label="Remove item"
                >
                  <Trash2 size={16} />
                </button>

                <div className="bag-item-info">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="bag-item-brand">{item.product.brand}</span>
                      {item.custom && (
                        <span className="badge badge-primary badge-pill">Custom Design</span>
                      )}
                    </div>
                    <Link to={targetHref} className="bag-item-name">
                      {item.product.name}
                    </Link>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-muted)', marginTop: 2 }}>
                      Color: {item.color}
                    </p>
                    {(item.isOutOfStock || item.exceedsStock) && (
                      <p
                        role="alert"
                        style={{
                          fontSize: 'var(--text-xs)',
                          fontWeight: 700,
                          color: 'var(--color-danger)',
                          marginTop: 4,
                        }}
                      >
                        {item.isOutOfStock
                          ? 'Out of Stock — remove this item to proceed with checkout.'
                          : `Only ${item.availableStock} unit(s) left in stock — reduce quantity.`}
                      </p>
                    )}
                    {item.custom && (
                      <p
                        style={{
                          fontSize: 'var(--text-xs)',
                          color: 'var(--color-ink-secondary)',
                          marginTop: 4,
                          background: 'var(--color-surface)',
                          padding: '0.3rem 0.55rem',
                          borderRadius: 'var(--radius-xs)',
                          border: '1px solid var(--color-border)',
                        }}
                      >
                        <strong>Design:</strong> {item.custom.elementsSummary} · Base{' '}
                        {formatINR(item.custom.basePrice)} + Custom{' '}
                        {formatINR(item.custom.customizationCharge)}
                      </p>
                    )}
                  </div>

                  <div className="bag-item-controls">
                    <select
                      className="bag-inline-select"
                      value={item.size}
                      onChange={(e) =>
                        updateSize(item.productId, item.size, item.color, e.target.value)
                      }
                      aria-label="Change size"
                    >
                      {item.product.sizes.map((sz) => (
                        <option key={sz} value={sz}>
                          Size: {sz}
                        </option>
                      ))}
                    </select>

                    <div className="qty-stepper" aria-label="Quantity selector">
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(item.productId, item.size, item.color, item.quantity - 1)
                        }
                        aria-label="Decrease quantity"
                      >
                        <Minus size={13} />
                      </button>
                      <span className="tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(item.productId, item.size, item.color, item.quantity + 1)
                        }
                        disabled={item.quantity >= 10}
                        aria-label="Increase quantity"
                      >
                        <Plus size={13} />
                      </button>
                    </div>

                    {!item.custom && (
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 'var(--text-xs)',
                          fontWeight: 600,
                        }}
                        onClick={() =>
                          handleMoveToWishlist(item.productId, item.size, item.color)
                        }
                      >
                        <Heart size={13} /> Save for later
                      </button>
                    )}
                  </div>

                  <div className="bag-item-prices tabular-nums">
                    <span style={{ fontWeight: 800, fontSize: 'var(--text-md)' }}>
                      {formatINR(item.product.price * item.quantity)}
                    </span>
                    {item.product.mrp > item.product.price && (
                      <>
                        <span className="product-card-mrp">
                          {formatINR(item.product.mrp * item.quantity)}
                        </span>
                        <span className="product-card-discount">
                          {item.product.discountPercent}% OFF
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </div>

        {/* Summary */}
        <aside className="bag-summary-card">
          <div className="coupon-box">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 'var(--text-xs)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              <Tag size={14} color="#ff3f6c" /> Apply Coupon
            </div>

            {totals.applied ? (
              <div className="coupon-applied">
                <span>
                  {totals.applied.coupon.code} applied (-{formatINR(totals.couponDiscount)})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    removeCoupon();
                    setCouponFeedback(null);
                  }}
                  aria-label="Remove coupon"
                >
                  <X size={15} />
                </button>
              </div>
            ) : (
              <>
                <form
                  className="coupon-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleApplyCoupon();
                  }}
                >
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter coupon code"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  />
                  <Button type="submit" variant="outline-primary">
                    Apply
                  </Button>
                </form>
                <div className="coupon-chips">
                  {INITIAL_COUPONS.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      className="coupon-chip"
                      onClick={() => handleApplyCoupon(c.code)}
                    >
                      {c.code}
                    </button>
                  ))}
                </div>
              </>
            )}

            {couponFeedback && (
              <p
                style={{
                  fontSize: 'var(--text-xs)',
                  marginTop: 6,
                  fontWeight: 600,
                  color: couponFeedback.ok ? 'var(--color-success)' : 'var(--color-danger)',
                }}
              >
                {couponFeedback.msg}
              </p>
            )}
          </div>

          <h3 style={{ fontSize: 'var(--text-xs)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.85rem' }}>
            Price Details
          </h3>

          <div className="price-rows tabular-nums">
            <div className="price-row">
              <span>Total MRP</span>
              <span>{formatINR(totals.totalMrp)}</span>
            </div>
            <div className="price-row price-row-discount">
              <span>Discount on MRP</span>
              <span>−{formatINR(totals.productDiscount)}</span>
            </div>
            {totals.couponDiscount > 0 && (
              <div className="price-row price-row-discount">
                <span>Coupon Discount</span>
                <span>−{formatINR(totals.couponDiscount)}</span>
              </div>
            )}
            <div className="price-row">
              <span>Delivery Charges</span>
              <span style={{ color: totals.deliveryFee === 0 ? 'var(--color-success)' : undefined, fontWeight: 600 }}>
                {totals.deliveryFee === 0 ? 'FREE' : formatINR(totals.deliveryFee)}
              </span>
            </div>
            <div className="price-row price-row-total">
              <span>Total Amount</span>
              <span>{formatINR(totals.finalTotal)}</span>
            </div>
          </div>

          {hasStockIssues && (
            <p
              role="alert"
              style={{
                fontSize: 'var(--text-xs)',
                fontWeight: 700,
                color: 'var(--color-danger)',
                marginTop: '0.85rem',
              }}
            >
              Some items in your bag are out of stock or exceed available quantity. Remove or adjust
              them to continue.
            </p>
          )}
          <Button
            size="lg"
            fullWidth
            disabled={hasStockIssues}
            style={{ marginTop: '1.25rem' }}
            rightIcon={<ArrowRight size={17} />}
            onClick={() => navigate('/checkout')}
          >
            {hasStockIssues ? 'Unavailable Items in Bag' : 'Place Order'}
          </Button>
        </aside>
      </div>
    </div>
  );
};
