import React, { useEffect, useState } from 'react';
import {
  ShoppingBag,
  Check,
  Minus,
  Plus,
  Shirt,
  Sparkles,
  Loader2,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { CustomTshirtProduct, TShirtColorConfig } from '../../types/customProduct';
import { CustomTshirtData } from '../../types';
import { formatINR } from '../../utils/formatters';
import { Button } from '../common/Button';
import './AdminCatalogOrderView.css';

interface AdminCatalogOrderViewProps {
  products: CustomTshirtProduct[];
  loading: boolean;
  onAddReadyProductToBag: (
    size: string,
    color: string,
    quantity: number,
    customData: CustomTshirtData
  ) => void;
  onOpenIn3DStudio: (product: CustomTshirtProduct) => void;
}

export const AdminCatalogOrderView: React.FC<AdminCatalogOrderViewProps> = ({
  products,
  loading,
  onAddReadyProductToBag,
  onOpenIn3DStudio,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [previewSide, setPreviewSide] = useState<'front' | 'back'>('front');
  const [selectedColor, setSelectedColor] = useState<TShirtColorConfig | null>(null);
  const [selectedSize, setSelectedSize] = useState<string>('M');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (products.length === 0) {
      setSelectedId(null);
      return;
    }
    const current = products.find((p) => p.id === selectedId) || products[0];
    if (current.id !== selectedId) {
      setSelectedId(current.id);
      setSelectedColor(current.colors[0] || null);
      setSelectedSize(current.sizes.includes('M') ? 'M' : current.sizes[0] || 'M');
      setQuantity(1);
      setPreviewSide('front');
    }
  }, [products, selectedId]);

  const active = products.find((p) => p.id === selectedId) || null;

  const handleSelectProduct = (prod: CustomTshirtProduct) => {
    setSelectedId(prod.id);
    setSelectedColor(prod.colors[0] || null);
    setSelectedSize(prod.sizes.includes('M') ? 'M' : prod.sizes[0] || 'M');
    setQuantity(1);
    setPreviewSide('front');
  };

  if (loading) {
    return (
      <div className="acov-empty">
        <Loader2 size={24} className="studio-spin" />
        <span>Loading admin customized T-shirts...</span>
      </div>
    );
  }

  if (products.length === 0 || !active) {
    return (
      <div className="acov-empty" role="status">
        <Shirt size={30} />
        <h3>No Admin Customized T-Shirts Published Yet</h3>
        <p>Check back soon or switch to &ldquo;Create Your Own T-Shirt&rdquo; to design one.</p>
      </div>
    );
  }

  const activeColor = selectedColor || active.colors[0] || {
    id: 'white',
    name: 'White',
    hex: '#ffffff',
    shade: '#e9ebef',
    highlight: '#ffffff',
    stroke: '#d0d5dd',
    isLight: true,
    defaultTextColor: '#1a1d24',
  };

  const handleOrderAddToBag = () => {
    const customId = `admin-ctee-${active.id}-${Date.now()}`;
    onAddReadyProductToBag(selectedSize, activeColor.name, quantity, {
      customId,
      customProductId: active.id,
      customProductName: active.name,
      colorName: activeColor.name,
      colorHex: activeColor.hex,
      basePrice: active.basePrice,
      customizationCharge: 0,
      unitPrice: active.basePrice,
      mrp: active.baseMrp,
      frontElements: [],
      backElements: [],
      elementsSummary: 'Admin Customized T-Shirt Edition',
      previewDataUrl: active.frontImageUrl || '/images/mockups/tshirt-front-studio.jpg',
      createdAt: new Date().toISOString(),
    });
  };

  return (
    <section className="acov-shell" aria-label="Choose Admin Customized T-Shirts">
      {/* Left: Product Cards List */}
      <div className="acov-list-col">
        <div className="acov-section-head">
          <h2>Available Admin T-Shirt Designs ({products.length})</h2>
          <p>Select any published T-shirt below to choose size, colour, and order directly.</p>
        </div>

        <div className="acov-cards-grid">
          {products.map((prod) => {
            const isSel = prod.id === active.id;
            return (
              <button
                key={prod.id}
                type="button"
                aria-pressed={isSel}
                className={`acov-card ${isSel ? 'is-selected' : ''}`}
                onClick={() => handleSelectProduct(prod)}
              >
                <div className="acov-card-media">
                  <img
                    src={prod.frontImageUrl || '/images/mockups/tshirt-front-studio.jpg'}
                    alt={prod.name}
                  />
                  {prod.stockCount <= 0 ? (
                    <span className="acov-selected-badge" style={{ background: '#1a1d24' }}>
                      OUT OF STOCK
                    </span>
                  ) : (
                    isSel && <span className="acov-selected-badge">Selected</span>
                  )}
                </div>
                <div className="acov-card-body">
                  <strong>{prod.name}</strong>
                  <div className="acov-price-line">
                    <strong>{formatINR(prod.basePrice)}</strong>
                    {prod.baseMrp > prod.basePrice && (
                      <span className="product-card-mrp">{formatINR(prod.baseMrp)}</span>
                    )}
                  </div>
                  <div className="acov-swatches-row">
                    {prod.colors.map((c) => (
                      <span
                        key={c.id}
                        className="acov-mini-swatch"
                        style={{ backgroundColor: c.hex }}
                        title={c.name}
                      />
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Selected Admin Product Preview & Direct Order Panel */}
      <div className="acov-detail-col">
        <div className="acov-detail-card">
          <div className="acov-preview-stage">
            <div className="acov-side-toggle">
              <button
                type="button"
                className={previewSide === 'front' ? 'is-active' : ''}
                onClick={() => setPreviewSide('front')}
              >
                Front View
              </button>
              <button
                type="button"
                className={previewSide === 'back' ? 'is-active' : ''}
                onClick={() => setPreviewSide('back')}
              >
                Back View
              </button>
            </div>
            <img
              src={
                (previewSide === 'back' ? active.backImageUrl : active.frontImageUrl) ||
                '/images/mockups/tshirt-front-studio.jpg'
              }
              alt={`${active.name} ${previewSide} view`}
              className="acov-detail-img"
            />
          </div>

          <div className="acov-detail-info">
            <span className="acov-edition-tag">STYLEHUB Admin Edition</span>
            <h3 className="acov-detail-title">{active.name}</h3>
            <p className="acov-detail-desc">{active.description}</p>

            <div className="acov-detail-price">
              <span className="acov-price-now">{formatINR(active.basePrice)}</span>
              {active.baseMrp > active.basePrice && (
                <span className="product-card-mrp">{formatINR(active.baseMrp)}</span>
              )}
              <span className="acov-stock-pill">
                {active.stockCount > 0 ? `In Stock (${active.stockCount})` : 'Out of Stock'}
              </span>
            </div>

            {/* Colour Picker */}
            <div className="acov-option-group">
              <span className="acov-option-label">
                Colour: <strong>{activeColor.name}</strong>
              </span>
              <div className="acov-color-row">
                {active.colors.map((c) => {
                  const isC = c.id === activeColor.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`acov-color-btn ${isC ? 'is-active' : ''}`}
                      onClick={() => setSelectedColor(c)}
                      title={c.name}
                      aria-label={`Select ${c.name}`}
                    >
                      <span
                        className="acov-color-dot"
                        style={{ backgroundColor: c.hex }}
                      >
                        {isC && <Check size={12} color={c.isLight ? '#1a1d24' : '#ffffff'} />}
                      </span>
                      <span>{c.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Size & Quantity */}
            <div className="acov-size-qty-row">
              <div className="acov-option-group">
                <span className="acov-option-label">Size</span>
                <div className="acov-size-row">
                  {active.sizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      className={`acov-size-btn ${selectedSize === sz ? 'is-active' : ''}`}
                      onClick={() => setSelectedSize(sz)}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              <div className="acov-option-group">
                <span className="acov-option-label">Quantity</span>
                <div className="qty-stepper">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    aria-label="Decrease quantity"
                  >
                    <Minus size={13} />
                  </button>
                  <span className="tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                    disabled={quantity >= 10}
                    aria-label="Increase quantity"
                  >
                    <Plus size={13} />
                  </button>
                </div>
              </div>
            </div>

            <div className="acov-total-bar">
              <span>Total ({quantity} {quantity === 1 ? 'item' : 'items'})</span>
              <strong>{formatINR(active.basePrice * quantity)}</strong>
            </div>

            <div className="acov-cta-stack">
              <Button
                size="lg"
                fullWidth
                disabled={active.stockCount <= 0}
                leftIcon={<ShoppingBag size={17} />}
                onClick={handleOrderAddToBag}
              >
                {active.stockCount <= 0
                  ? 'Out of Stock'
                  : `Add to Bag · ${formatINR(active.basePrice * quantity)}`}
              </Button>
              <Button
                size="md"
                variant="outline"
                fullWidth
                leftIcon={<Sparkles size={15} />}
                onClick={() => onOpenIn3DStudio(active)}
              >
                Customize This in 3D Studio
              </Button>
            </div>

            <div className="acov-trust-row">
              <span><ShieldCheck size={14} /> 100% Combed Cotton</span>
              <span><Truck size={14} /> Free Shipping above ₹999</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
