import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ReceiptText,
  CreditCard,
  Smartphone,
  Banknote,
  AlertCircle,
  ShoppingCart,
  Settings2,
  Loader2,
  RotateCcw,
  CheckCircle2,
  XCircle,
  QrCode,
} from 'lucide-react';
import { Department, Product } from '../../types';
import {
  PosBill,
  PosCartItem,
  PosDiscountType,
  PosGstMode,
  PosPaperWidth,
  PosPaymentMethod,
  PosTaxSettings,
} from '../../types/pos';
import { useCatalog } from '../../context/CatalogContext';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { DEPARTMENT_LABELS, formatINR } from '../../utils/formatters';
import {
  DEFAULT_POS_SETTINGS,
  GST_RATE_OPTIONS,
  calculateLineDiscount,
  calculatePosTotals,
  getProductBarcode,
  validateCartStock,
} from '../../utils/posCalculations';
import {
  createIdempotencyKey,
  createPosBill,
} from '../../services/posService';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { ThermalReceipt } from '../../components/pos/ThermalReceipt';
import './PosBillingPage.css';

const PAYMENT_METHODS: {
  id: PosPaymentMethod;
  label: string;
  isDemo?: boolean;
  icon: typeof Banknote;
}[] = [
  { id: 'Cash at Counter', label: 'Cash at Counter', icon: Banknote },
  { id: 'UPI Manual', label: 'UPI Manual', isDemo: true, icon: Smartphone },
  { id: 'Card Demo', label: 'Card Demo', isDemo: true, icon: CreditCard },
];

const DEPARTMENTS: Array<'all' | Department> = [
  'all',
  'men',
  'women',
  'kids',
  'beauty',
  'accessories',
];

interface PosBillingViewProps {
  onBillCompleted?: (bill: PosBill) => void;
}

export const PosBillingView: React.FC<PosBillingViewProps> = ({ onBillCompleted }) => {
  const { products, updateProduct } = useCatalog();
  const { user } = useAuth();
  const { showToast } = useUI();

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<'all' | Department>('all');
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});
  const [cart, setCart] = useState<PosCartItem[]>([]);

  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [overallDiscountType, setOverallDiscountType] = useState<PosDiscountType>('flat');
  const [overallDiscountValue, setOverallDiscountValue] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>('Cash at Counter');
  const [cashReceivedInput, setCashReceivedInput] = useState<string>('');
  const [upiConfirmed, setUpiConfirmed] = useState(false);
  const [paperWidth, setPaperWidth] = useState<PosPaperWidth>('80mm');
  const [settings, setSettings] = useState<PosTaxSettings>(DEFAULT_POS_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => createIdempotencyKey());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [completedBill, setCompletedBill] = useState<PosBill | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  // Enrich live products with barcode derived from SKU (no duplicate product data)
  const catalogWithBarcodes = useMemo(
    () =>
      products.map((p) => ({
        product: p,
        barcode: getProductBarcode(p.sku, p.id),
      })),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalogWithBarcodes.filter(({ product, barcode }) => {
      if (deptFilter !== 'all' && product.department !== deptFilter) return false;
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.brand.toLowerCase().includes(q) ||
        product.department.toLowerCase().includes(q) ||
        product.subCategory.toLowerCase().includes(q) ||
        product.sku.toLowerCase().includes(q) ||
        barcode.includes(q)
      );
    });
  }, [catalogWithBarcodes, search, deptFilter]);

  const totals = useMemo(
    () =>
      calculatePosTotals(
        cart,
        overallDiscountType,
        overallDiscountValue,
        settings.gstRate,
        settings.gstMode
      ),
    [cart, overallDiscountType, overallDiscountValue, settings.gstRate, settings.gstMode]
  );

  const stockCheck = useMemo(() => validateCartStock(cart), [cart]);

  const qtyInCartForProduct = (productId: string) =>
    cart.filter((i) => i.productId === productId).reduce((s, i) => s + i.quantity, 0);

  const handleAddToBill = (product: Product, barcode: string) => {
    setErrorMsg('');
    const alreadyInCart = qtyInCartForProduct(product.id);
    if (product.stockCount <= 0 || alreadyInCart >= product.stockCount) {
      setErrorMsg(`Insufficient stock for "${product.name}" (available: ${product.stockCount}).`);
      showToast(`No more stock available for ${product.name}`, 'error');
      return;
    }

    const size = selectedSizes[product.id] || product.sizes[0] || 'One Size';
    const key = `${product.id}__${size}`;

    setCart((prev) => {
      const idx = prev.findIndex((item) => item.key === key);
      if (idx >= 0) {
        return prev.map((item, i) =>
          i === idx ? { ...item, quantity: item.quantity + 1, maxStock: product.stockCount } : item
        );
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          name: product.name,
          brand: product.brand,
          category: product.department,
          sku: product.sku,
          barcode,
          image: product.images[0] || '',
          size,
          unitPrice: product.price,
          maxStock: product.stockCount,
          quantity: 1,
          discountType: 'flat',
          discountValue: 0,
        },
      ];
    });
  };

  const handleQtyChange = (key: string, delta: number) => {
    setErrorMsg('');
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.key !== key) return item;
          const totalOtherSizes = prev
            .filter((x) => x.productId === item.productId && x.key !== key)
            .reduce((s, x) => s + x.quantity, 0);
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty + totalOtherSizes > item.maxStock) {
            setErrorMsg(
              `Insufficient stock for "${item.name}" (max ${item.maxStock} total across sizes).`
            );
            return item;
          }
          return { ...item, quantity: nextQty };
        })
        .filter((x): x is PosCartItem => Boolean(x))
    );
  };

  const handleItemDiscountChange = (
    key: string,
    discountType: PosDiscountType,
    discountValue: number
  ) => {
    const safeVal = Math.max(0, Number.isFinite(discountValue) ? discountValue : 0);
    setCart((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, discountType, discountValue: safeVal } : item
      )
    );
  };

  const handleRemoveItem = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const applyStockUpdatesLocally = (
    updates?: { id: string | number; name: string; newStock: number }[]
  ) => {
    if (updates && updates.length > 0) {
      for (const u of updates) {
        const match = products.find(
          (p) =>
            String(p.id) === String(u.id) ||
            p.name.trim().toLowerCase() === u.name.trim().toLowerCase()
        );
        if (match) {
          updateProduct(match.id, { stockCount: u.newStock, inStock: u.newStock > 0 });
        }
      }
      return;
    }
    // Fallback local deduction synced only after bill confirmation
    const deductedByProd = new Map<string, number>();
    cart.forEach((c) => {
      deductedByProd.set(c.productId, (deductedByProd.get(c.productId) || 0) + c.quantity);
    });
    deductedByProd.forEach((qty, prodId) => {
      const prod = products.find((p) => p.id === prodId);
      if (prod) {
        const nextStock = Math.max(0, prod.stockCount - qty);
        updateProduct(prodId, { stockCount: nextStock, inStock: nextStock > 0 });
      }
    });
  };

  const cashReceived = Number(cashReceivedInput) || 0;
  const cashBalance = Math.round((cashReceived - totals.grandTotal) * 100) / 100;
  const cashSufficient = cashReceived >= totals.grandTotal && totals.grandTotal > 0;

  const resetCurrentBill = () => {
    setCart([]);
    setCustomerName('Walk-in Customer');
    setCustomerPhone('');
    setOverallDiscountValue(0);
    setCashReceivedInput('');
    setUpiConfirmed(false);
    setErrorMsg('');
    setIdempotencyKey(createIdempotencyKey());
  };

  const handleCheckout = async (simulateCardResult?: 'success' | 'failed') => {
    setErrorMsg('');
    const validation = validateCartStock(cart);
    if (!validation.ok) {
      setErrorMsg(validation.errors[0]);
      showToast(validation.errors[0], 'error');
      return;
    }

    const isCashPayment = paymentMethod === 'Cash at Counter' || paymentMethod === 'Cash';

    if (isCashPayment && !cashSufficient) {
      const msg = `Enter cash received at counter of at least ${formatINR(totals.grandTotal)}.`;
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    if (paymentMethod === 'UPI Manual' && !upiConfirmed) {
      const msg = 'Please confirm that the DEMO UPI payment was received before generating the bill.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    const payload = {
      idempotencyKey,
      customerName: customerName.trim() || 'Walk-in Customer',
      customerPhone: customerPhone.replace(/\D/g, '').slice(0, 10) || undefined,
      items: cart,
      overallDiscountType,
      overallDiscountValue,
      gstRate: settings.gstRate,
      gstMode: settings.gstMode,
      paymentMethod,
      amountReceived: isCashPayment ? cashReceived : undefined,
      simulateCardResult: paymentMethod === 'Card Demo' ? simulateCardResult || 'success' : undefined,
      paperWidth,
      createdBy: user?.name || 'Admin POS',
    };

    setIsSubmitting(true);

    try {
      // Demo payment modes NEVER call the Razorpay API
      const res = await createPosBill(payload);
      if (res.stockUpdated || !res.supabaseSaved) {
        applyStockUpdatesLocally(res.stockUpdates);
      }
      setCompletedBill(res.bill);
      setReceiptOpen(true);
      onBillCompleted?.(res.bill);
      resetCurrentBill();
      showToast(
        res.duplicate
          ? `Bill ${res.bill.billNumber} already recorded (duplicate prevented).`
          : `Bill ${res.bill.billNumber} confirmed (${paymentMethod}) & stock updated!`,
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not reach POS backend. Start it with npm run server.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div>
      <div className="pos-layout">
        {/* LEFT COLUMN: Product Search & Selection */}
        <section className="pos-panel">
          <div className="pos-panel-header">
            <h2 className="pos-panel-title">
              <ShoppingCart size={18} color="#ff3f6c" />
              Retail Product Catalog ({filteredProducts.length})
            </h2>
            <Button
              size="sm"
              variant="outline"
              leftIcon={<Settings2 size={14} />}
              onClick={() => setSettingsOpen(true)}
            >
              GST {settings.gstRate}% ({settings.gstMode})
            </Button>
          </div>

          <div className="pos-search-bar">
            <div className="pos-search-input-wrap">
              <Search size={16} className="pos-search-icon" />
              <input
                type="search"
                className="pos-search-input"
                placeholder="Scan barcode or search by name, category, SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="pos-dept-pills">
              {DEPARTMENTS.map((dept) => (
                <button
                  key={dept}
                  type="button"
                  className={`pos-dept-pill ${deptFilter === dept ? 'is-active' : ''}`}
                  onClick={() => setDeptFilter(dept)}
                >
                  {dept === 'all' ? 'All Items' : DEPARTMENT_LABELS[dept]}
                </button>
              ))}
            </div>
          </div>

          <div className="pos-product-grid">
            {filteredProducts.map(({ product, barcode }) => {
              const inCart = qtyInCartForProduct(product.id);
              const remaining = Math.max(0, product.stockCount - inCart);
              const outOfStock = remaining <= 0;

              return (
                <div
                  key={product.id}
                  className={`pos-product-card ${outOfStock ? 'is-out' : ''}`}
                >
                  <div className="pos-product-top">
                    <img
                      src={product.images[0]}
                      alt={product.name}
                      className="pos-product-thumb"
                    />
                    <div className="pos-product-info">
                      <div className="pos-product-name">{product.name}</div>
                      <div className="pos-product-sku">
                        {product.sku} · {barcode}
                      </div>
                      <div className="pos-product-price-row">
                        <strong className="tabular-nums" style={{ fontSize: 'var(--text-sm)' }}>
                          {formatINR(product.price)}
                        </strong>
                        <Badge
                          variant={remaining > 5 ? 'success' : remaining > 0 ? 'warning' : 'danger'}
                          pill
                        >
                          {remaining > 0 ? `${remaining} left` : 'Out'}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  {product.sizes.length > 0 && (
                    <select
                      className="pos-size-select"
                      value={selectedSizes[product.id] || product.sizes[0]}
                      onChange={(e) =>
                        setSelectedSizes((prev) => ({ ...prev, [product.id]: e.target.value }))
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
                    size="sm"
                    variant={outOfStock ? 'outline' : 'primary'}
                    fullWidth
                    disabled={outOfStock}
                    leftIcon={<Plus size={14} />}
                    onClick={() => handleAddToBill(product, barcode)}
                  >
                    {outOfStock ? 'Out of Stock' : 'Add to Bill'}
                  </Button>
                </div>
              );
            })}

            {filteredProducts.length === 0 && (
              <div className="pos-cart-empty" style={{ gridColumn: '1 / -1' }}>
                No matching products found for "{search}".
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: Billing Cart */}
        <aside className="pos-panel pos-cart-panel">
          <div className="pos-panel-header">
            <h2 className="pos-panel-title">
              <ReceiptText size={18} color="#ff3f6c" />
              Current Bill ({cart.reduce((s, i) => s + i.quantity, 0)})
            </h2>
            {cart.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<RotateCcw size={13} />}
                onClick={resetCurrentBill}
              >
                Clear
              </Button>
            )}
          </div>

          <div className="pos-cart-body">
            {errorMsg && (
              <div className="pos-alert pos-alert-error" role="alert">
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Customer Info */}
            <div className="pos-inline-grid">
              <input
                className="form-input"
                style={{ padding: '0.45rem 0.65rem', fontSize: 'var(--text-xs)' }}
                placeholder="Customer Name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
              <input
                className="form-input"
                style={{ padding: '0.45rem 0.65rem', fontSize: 'var(--text-xs)' }}
                placeholder="Phone (optional)"
                maxLength={10}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              />
            </div>

            {/* Cart Items */}
            {cart.length === 0 ? (
              <div className="pos-cart-empty">
                Select products from the left panel to start billing.
              </div>
            ) : (
              <div className="pos-cart-items">
                {cart.map((item) => {
                  const lineSub = item.unitPrice * item.quantity;
                  const lineDisc = calculateLineDiscount(
                    lineSub,
                    item.discountType,
                    item.discountValue
                  );
                  const lineNet = Math.max(0, lineSub - lineDisc);

                  return (
                    <div key={item.key} className="pos-cart-row">
                      <div className="pos-cart-row-top">
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 'var(--text-xs)',
                              fontWeight: 700,
                              color: 'var(--color-ink)',
                            }}
                          >
                            {item.name}
                          </div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--color-ink-muted)' }}>
                            {item.size} · {formatINR(item.unitPrice)} each
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.key)}
                          style={{ color: 'var(--color-danger)', alignSelf: 'flex-start' }}
                          aria-label={`Remove ${item.name}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div className="pos-cart-row-controls">
                        <div className="pos-qty-box">
                          <button
                            type="button"
                            onClick={() => handleQtyChange(item.key, -1)}
                            aria-label="Decrease quantity"
                          >
                            <Minus size={12} />
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => handleQtyChange(item.key, 1)}
                            aria-label="Increase quantity"
                          >
                            <Plus size={12} />
                          </button>
                        </div>

                        <div className="pos-disc-inline">
                          <span>Disc:</span>
                          <select
                            value={item.discountType}
                            onChange={(e) =>
                              handleItemDiscountChange(
                                item.key,
                                e.target.value as PosDiscountType,
                                item.discountValue
                              )
                            }
                          >
                            <option value="flat">₹</option>
                            <option value="percent">%</option>
                          </select>
                          <input
                            type="number"
                            min={0}
                            max={item.discountType === 'percent' ? 100 : lineSub}
                            value={item.discountValue || ''}
                            placeholder="0"
                            onChange={(e) =>
                              handleItemDiscountChange(
                                item.key,
                                item.discountType,
                                Number(e.target.value)
                              )
                            }
                          />
                        </div>

                        <strong className="tabular-nums" style={{ fontSize: 'var(--text-xs)' }}>
                          {formatINR(lineNet)}
                        </strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Overall Discount & Paper Width */}
            <div className="pos-section-box">
              <div className="pos-inline-grid">
                <div>
                  <label className="form-label" style={{ fontSize: '0.7rem' }}>
                    Overall Bill Discount
                  </label>
                  <div className="pos-disc-inline" style={{ marginTop: 4, width: '100%' }}>
                    <select
                      value={overallDiscountType}
                      onChange={(e) => setOverallDiscountType(e.target.value as PosDiscountType)}
                    >
                      <option value="flat">₹</option>
                      <option value="percent">%</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={overallDiscountType === 'percent' ? 100 : totals.afterItemDiscounts}
                      style={{ flex: 1, width: '100%' }}
                      value={overallDiscountValue || ''}
                      placeholder="0"
                      onChange={(e) =>
                        setOverallDiscountValue(Math.max(0, Number(e.target.value) || 0))
                      }
                    />
                  </div>
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.7rem' }}>
                    Thermal Paper
                  </label>
                  <select
                    className="pos-size-select"
                    style={{ marginTop: 4, padding: '0.32rem 0.5rem' }}
                    value={paperWidth}
                    onChange={(e) => setPaperWidth(e.target.value as PosPaperWidth)}
                  >
                    <option value="80mm">80mm Standard</option>
                    <option value="58mm">58mm Compact</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Totals Breakdown */}
            <div className="pos-totals tabular-nums">
              <div className="pos-total-row">
                <span>Subtotal</span>
                <span>{formatINR(totals.subtotal)}</span>
              </div>
              {totals.itemDiscountTotal > 0 && (
                <div className="pos-total-row" style={{ color: 'var(--color-success)' }}>
                  <span>Item Discounts</span>
                  <span>−{formatINR(totals.itemDiscountTotal)}</span>
                </div>
              )}
              {totals.overallDiscountAmount > 0 && (
                <div className="pos-total-row" style={{ color: 'var(--color-success)' }}>
                  <span>Overall Discount</span>
                  <span>−{formatINR(totals.overallDiscountAmount)}</span>
                </div>
              )}
              {settings.gstRate > 0 && (
                <>
                  <div className="pos-total-row">
                    <span>Taxable Value</span>
                    <span>{formatINR(totals.taxableAmount)}</span>
                  </div>
                  <div className="pos-total-row">
                    <span>
                      GST {settings.gstRate}% ({settings.gstMode}) — CGST + SGST
                    </span>
                    <span>{formatINR(totals.gstAmount)}</span>
                  </div>
                </>
              )}
              {Math.abs(totals.roundOff) > 0 && (
                <div className="pos-total-row">
                  <span>Round Off</span>
                  <span>
                    {totals.roundOff >= 0
                      ? `+${totals.roundOff.toFixed(2)}`
                      : totals.roundOff.toFixed(2)}
                  </span>
                </div>
              )}
              <div className="pos-total-row pos-total-grand">
                <span>Grand Total</span>
                <span>{formatINR(totals.grandTotal)}</span>
              </div>
            </div>

            {/* Payment Method (Demo Mode — does not call Razorpay) */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <span className="form-label" style={{ fontSize: '0.7rem' }}>
                  Payment Method
                </span>
                <span className="demo-pill" style={{ fontSize: '0.62rem', padding: '2px 7px' }}>
                  POS Demo Mode
                </span>
              </div>
              <div className="pos-pay-grid">
                {PAYMENT_METHODS.map((pm) => {
                  const Icon = pm.icon;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      className={`pos-pay-btn ${paymentMethod === pm.id ? 'is-active' : ''}`}
                      onClick={() => {
                        setPaymentMethod(pm.id);
                        setErrorMsg('');
                      }}
                    >
                      <Icon size={14} />
                      <span>{pm.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Payment Method Details Panel */}
            {(paymentMethod === 'Cash at Counter' || paymentMethod === 'Cash') && (
              <div className="pos-pay-panel">
                <div className="pos-pay-demo-header">
                  <span>Cash at Counter</span>
                  <span style={{ color: 'var(--color-ink-muted)', fontWeight: 500 }}>
                    Due: {formatINR(totals.grandTotal)}
                  </span>
                </div>
                <p style={{ fontSize: '0.7rem', color: 'var(--color-ink-muted)', margin: 0 }}>
                  In-store counter payment only — separate from online Cash on Delivery (COD).
                </p>
                <input
                  type="number"
                  min={0}
                  className="form-input tabular-nums"
                  style={{ padding: '0.5rem 0.7rem', fontSize: 'var(--text-sm)', fontWeight: 700 }}
                  placeholder="Enter cash amount received (₹)"
                  value={cashReceivedInput}
                  onChange={(e) => setCashReceivedInput(e.target.value)}
                />
                {totals.grandTotal > 0 && (
                  <div className="pos-quick-cash">
                    {[totals.grandTotal, Math.ceil(totals.grandTotal / 100) * 100, Math.ceil(totals.grandTotal / 500) * 500, Math.ceil(totals.grandTotal / 2000) * 2000]
                      .filter((v, i, arr) => arr.indexOf(v) === i)
                      .map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setCashReceivedInput(String(amt))}
                        >
                          {formatINR(amt)}
                        </button>
                      ))}
                  </div>
                )}
                {cashReceivedInput !== '' && (
                  <div className={`pos-cash-balance tabular-nums ${!cashSufficient ? 'is-short' : ''}`}>
                    <span>{cashSufficient ? 'Balance to Return' : 'Short Amount'}</span>
                    <span>
                      {cashSufficient
                        ? formatINR(cashBalance)
                        : formatINR(Math.abs(cashBalance))}
                    </span>
                  </div>
                )}
              </div>
            )}

            {paymentMethod === 'UPI Manual' && (
              <div className="pos-pay-panel">
                <div className="pos-pay-demo-header">
                  <span>UPI Manual Payment</span>
                  <Badge variant="warning" pill>DEMO</Badge>
                </div>
                <div className="pos-upi-qr-box">
                  <div
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 8,
                      background: '#1a1d24',
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <QrCode size={36} />
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)' }}>
                    <div style={{ fontWeight: 700 }}>UPI ID: stylehub.demo@upi</div>
                    <div style={{ color: 'var(--color-ink-muted)', marginTop: 2 }}>
                      Demo QR for college showcase — collect {formatINR(totals.grandTotal)} then confirm below.
                    </div>
                  </div>
                </div>
                <label className="pos-check-label">
                  <input
                    type="checkbox"
                    checked={upiConfirmed}
                    onChange={(e) => setUpiConfirmed(e.target.checked)}
                  />
                  I confirm DEMO UPI payment has been received
                </label>
              </div>
            )}

            {paymentMethod === 'Card Demo' && (
              <div className="pos-pay-panel">
                <div className="pos-pay-demo-header">
                  <span>Card Terminal Simulation</span>
                  <Badge variant="warning" pill>DEMO</Badge>
                </div>
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-muted)' }}>
                  Simulates an in-store card swipe without calling Razorpay or charging any card.
                </p>
                <div className="pos-card-demo-btns">
                  <Button
                    size="md"
                    disabled={isSubmitting || cart.length === 0 || !stockCheck.ok}
                    leftIcon={isSubmitting ? <Loader2 size={15} className="payment-spinner" /> : <CheckCircle2 size={15} />}
                    onClick={() => handleCheckout('success')}
                  >
                    Simulate Success
                  </Button>
                  <Button
                    size="md"
                    variant="danger"
                    disabled={isSubmitting || cart.length === 0 || !stockCheck.ok}
                    leftIcon={<XCircle size={15} />}
                    onClick={() => handleCheckout('failed')}
                  >
                    Simulate Failure
                  </Button>
                </div>
              </div>
            )}

            {paymentMethod !== 'Card Demo' && (
              <Button
                size="lg"
                fullWidth
                disabled={
                  isSubmitting ||
                  cart.length === 0 ||
                  !stockCheck.ok ||
                  ((paymentMethod === 'Cash at Counter' || paymentMethod === 'Cash') && !cashSufficient) ||
                  (paymentMethod === 'UPI Manual' && !upiConfirmed)
                }
                leftIcon={
                  isSubmitting ? <Loader2 size={17} className="payment-spinner" /> : <ReceiptText size={17} />
                }
                onClick={() => handleCheckout()}
              >
                {isSubmitting
                  ? 'Confirming Bill...'
                  : paymentMethod === 'Cash at Counter' || paymentMethod === 'Cash'
                    ? `Confirm Cash at Counter · ${formatINR(totals.grandTotal)}`
                    : `Confirm UPI Manual (DEMO) · ${formatINR(totals.grandTotal)}`}
              </Button>
            )}
          </div>
        </aside>
      </div>

      {/* GST & Store Settings Modal */}
      <Modal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="POS GST & Store Receipt Settings"
        size="sm"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="form-field">
            <label className="form-label">GST Rate (%)</label>
            <select
              className="form-select"
              value={settings.gstRate}
              onChange={(e) => setSettings({ ...settings, gstRate: Number(e.target.value) })}
            >
              {GST_RATE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}% GST
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Tax Calculation Mode</label>
            <select
              className="form-select"
              value={settings.gstMode}
              onChange={(e) => setSettings({ ...settings, gstMode: e.target.value as PosGstMode })}
            >
              <option value="exclusive">Tax Exclusive (add GST on top)</option>
              <option value="inclusive">Tax Inclusive (GST included in price)</option>
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Store Address</label>
            <input
              className="form-input"
              value={settings.storeAddress}
              onChange={(e) => setSettings({ ...settings, storeAddress: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Store Phone</label>
            <input
              className="form-input"
              value={settings.storePhone}
              onChange={(e) => setSettings({ ...settings, storePhone: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">GSTIN</label>
            <input
              className="form-input"
              value={settings.storeGstin}
              onChange={(e) => setSettings({ ...settings, storeGstin: e.target.value })}
            />
          </div>
          <Button fullWidth onClick={() => setSettingsOpen(false)}>
            Save Settings
          </Button>
        </div>
      </Modal>

      {/* Thermal Receipt Modal */}
      <Modal
        isOpen={receiptOpen && Boolean(completedBill)}
        onClose={() => setReceiptOpen(false)}
        title={`Receipt — ${completedBill?.billNumber || ''}`}
        size="sm"
      >
        {completedBill && (
          <ThermalReceipt
            bill={completedBill}
            settings={settings}
            defaultPaperWidth={completedBill.paperWidth}
          />
        )}
      </Modal>
    </div>
  );
};
