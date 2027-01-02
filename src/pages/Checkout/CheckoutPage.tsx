import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  CreditCard,
  Smartphone,
  Landmark,
  Banknote,
  ShoppingBag,
  AlertCircle,
  Loader2,
  Lock,
} from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useCatalog } from '../../context/CatalogContext';
import { useAuth } from '../../context/AuthContext';
import { useOrders } from '../../context/OrdersContext';
import { useUI } from '../../context/UIContext';
import { Address, Order, PaymentOptionId } from '../../types';
import { formatINR } from '../../utils/formatters';
import {
  isValidIndianMobile,
  isValidIndianPincode,
  lookupPincodeRegion,
} from '../../utils/validators';
import {
  createCodOrder,
  createRazorpayOrder,
  getPaymentHealth,
  openRazorpayCheckout,
  reportPaymentOutcome,
  verifyRazorpayPayment,
} from '../../services/paymentService';
import { FREE_DELIVERY_THRESHOLD, DELIVERY_CHARGE } from '../Bag/BagPage';
import { resolveCartProduct } from '../../data/customTshirt';
import { fetchPublishedCustomTshirts } from '../../services/customProductService';
import { CustomTshirtProduct } from '../../types/customProduct';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import './CheckoutPage.css';

interface PaymentMethodMeta {
  id: PaymentOptionId;
  label: string;
  subtitle: string;
  badge: string;
  group: 'online' | 'offline';
  icon: typeof Smartphone;
}

const PAYMENT_METHODS: PaymentMethodMeta[] = [
  {
    id: 'upi',
    label: 'UPI',
    subtitle: 'Pay via any UPI ID or QR app',
    badge: 'Razorpay',
    group: 'online',
    icon: Smartphone,
  },
  {
    id: 'gpay',
    label: 'Google Pay',
    subtitle: 'Instant UPI payment through GPay',
    badge: 'Razorpay',
    group: 'online',
    icon: Smartphone,
  },
  {
    id: 'phonepe',
    label: 'PhonePe',
    subtitle: 'Fast UPI payment through PhonePe',
    badge: 'Razorpay',
    group: 'online',
    icon: Smartphone,
  },
  {
    id: 'card',
    label: 'Credit / Debit Card',
    subtitle: 'Visa, Mastercard, RuPay & Maestro',
    badge: 'Razorpay',
    group: 'online',
    icon: CreditCard,
  },
  {
    id: 'netbanking',
    label: 'Net Banking',
    subtitle: 'HDFC, ICICI, SBI, Axis & 50+ banks',
    badge: 'Razorpay',
    group: 'online',
    icon: Landmark,
  },
  {
    id: 'cod',
    label: 'Cash on Delivery (COD)',
    subtitle: 'Pay cash or UPI at your doorstep',
    badge: 'COD',
    group: 'offline',
    icon: Banknote,
  },
];

export const CheckoutPage: React.FC = () => {
  const { items, appliedCouponCode, getCouponDiscount, clearCart } = useCart();
  const { products, refreshCatalog } = useCatalog();
  const { addresses, addAddress, user } = useAuth();
  const { recordOrder } = useOrders();
  const { showToast } = useUI();
  const [customProductsMap, setCustomProductsMap] = useState<Map<string, CustomTshirtProduct>>(
    new Map()
  );

  useEffect(() => {
    refreshCatalog().catch(() => {});
    fetchPublishedCustomTshirts()
      .then((list) => setCustomProductsMap(new Map(list.map((p) => [p.id, p]))))
      .catch(() => {});
  }, [refreshCatalog]);

  const [selectedAddrId, setSelectedAddrId] = useState<string>(
    addresses.find((a) => a.isDefault)?.id || addresses[0]?.id || 'new'
  );
  const [paymentOption, setPaymentOption] = useState<PaymentOptionId>('upi');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingLabel, setProcessingLabel] = useState('');
  const [paymentFeedback, setPaymentFeedback] = useState<{
    type: 'error' | 'warning';
    title: string;
    message: string;
  } | null>(null);
  const [gatewayMode, setGatewayMode] = useState<'test' | 'live'>('test');
  const [apiReachable, setApiReachable] = useState<boolean | null>(null);

  const [form, setForm] = useState<Omit<Address, 'id'>>({
    fullName: user?.name ?? '',
    mobile: user?.phone ?? '',
    pincode: '',
    city: '',
    state: '',
    addressLine: '',
    locality: '',
    type: 'Home',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    getPaymentHealth().then((health) => {
      if (!active) return;
      if (health) {
        setApiReachable(true);
        setGatewayMode(health.mode);
      } else {
        setApiReachable(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const enrichedItems = useMemo(
    () =>
      items
        .map((i) => {
          const product = resolveCartProduct(i, products);
          if (!product) return null;
          let availableStock = product.inStock ? product.stockCount : 0;
          if (i.custom?.customProductId) {
            const cp = customProductsMap.get(i.custom.customProductId);
            if (cp) availableStock = cp.isInStock ? cp.stockCount : 0;
          }
          const isOutOfStock = availableStock <= 0;
          const exceedsStock = !isOutOfStock && i.quantity > availableStock;
          return { ...i, product, availableStock, isOutOfStock, exceedsStock };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [items, products, customProductsMap]
  );

  const hasStockIssues = useMemo(
    () => enrichedItems.some((i) => i.isOutOfStock || i.exceedsStock),
    [enrichedItems]
  );

  const totals = useMemo(() => {
    const totalMrp = enrichedItems.reduce((s, i) => s + i.product.mrp * i.quantity, 0);
    const sellingSubtotal = enrichedItems.reduce((s, i) => s + i.product.price * i.quantity, 0);
    const productDiscount = totalMrp - sellingSubtotal;
    const couponDiscount = getCouponDiscount(appliedCouponCode, sellingSubtotal)?.discount ?? 0;
    const afterDiscount = Math.max(0, sellingSubtotal - couponDiscount);
    const deliveryFee =
      afterDiscount === 0 || afterDiscount >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_CHARGE;
    return {
      totalMrp,
      productDiscount,
      couponDiscount,
      deliveryFee,
      total: afterDiscount + deliveryFee,
    };
  }, [enrichedItems, appliedCouponCode, getCouponDiscount]);

  const handlePincodeChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 6);
    setForm((prev) => ({ ...prev, pincode: digits }));
    if (digits.length === 6) {
      const region = lookupPincodeRegion(digits);
      if (region.valid) {
        setForm((prev) => ({
          ...prev,
          pincode: digits,
          city: prev.city || region.city.split(' / ')[0],
          state: prev.state || region.state.split(' / ')[0],
        }));
        setErrors((prev) => ({ ...prev, pincode: '' }));
      }
    }
  };

  const validateNewAddress = (): boolean => {
    const next: Record<string, string> = {};
    if (!form.fullName.trim()) next.fullName = 'Full name is required.';
    if (!isValidIndianMobile(form.mobile))
      next.mobile = 'Enter a valid 10-digit Indian mobile number.';
    if (!isValidIndianPincode(form.pincode))
      next.pincode = 'Enter a valid 6-digit Indian pincode (cannot start with 0).';
    if (!form.addressLine.trim()) next.addressLine = 'House no. / Building / Street is required.';
    if (!form.locality.trim()) next.locality = 'Locality / Area is required.';
    if (!form.city.trim()) next.city = 'City is required.';
    if (!form.state.trim()) next.state = 'State is required.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const resolveShippingAddress = (): Address | null => {
    if (selectedAddrId === 'new') {
      if (!validateNewAddress()) {
        showToast('Please fix the highlighted address fields.', 'error');
        return null;
      }
      return addAddress({ ...form, isDefault: addresses.length === 0 });
    }
    const found = addresses.find((a) => a.id === selectedAddrId);
    if (!found) {
      showToast('Please select a delivery address.', 'error');
      return null;
    }
    return found;
  };

  const handlePlaceOrder = async () => {
    if (isProcessing) return;
    if (hasStockIssues) {
      setPaymentFeedback({
        type: 'error',
        title: 'Stock Unavailable',
        message: 'One or more items in your bag are out of stock or exceed available quantity.',
      });
      return;
    }
    setPaymentFeedback(null);

    const shippingAddress = resolveShippingAddress();
    if (!shippingAddress) return;

    const orderItems = enrichedItems.map((i) => ({
      productId: i.product.id,
      name: i.product.name,
      brand: i.product.brand,
      image: i.product.images[0],
      size: i.size,
      color: i.color,
      quantity: i.quantity,
      price: i.product.price,
      mrp: i.product.mrp,
      ...(i.custom
        ? {
            isCustom: true,
            customSummary: i.custom.elementsSummary,
            savedDesignId: i.custom.savedDesignId,
            customProductId: i.custom.customProductId,
          }
        : {}),
    }));

    setIsProcessing(true);

    try {
      // Cash on Delivery flow
      if (paymentOption === 'cod') {
        setProcessingLabel('Placing COD order...');
        const res = await createCodOrder({
          items: orderItems,
          address: shippingAddress,
          couponCode: appliedCouponCode,
          customerEmail: user?.email,
        });

        recordOrder(res.order);
        clearCart();
        refreshCatalog().catch(() => {});
        setConfirmedOrder(res.order);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        showToast(
          res.supabaseSaved
            ? `COD order ${res.order.id} confirmed!`
            : `Order ${res.order.id} confirmed locally (Supabase sync pending).`,
          'success'
        );
        return;
      }

      // Online payment flow via Razorpay
      setProcessingLabel('Creating secure payment order...');
      const rzpOrder = await createRazorpayOrder({
        items: orderItems,
        address: shippingAddress,
        paymentOption,
        couponCode: appliedCouponCode,
        customerEmail: user?.email,
      });

      setProcessingLabel('Opening Razorpay Checkout...');
      await openRazorpayCheckout({
        order: rzpOrder,
        customer: {
          name: shippingAddress.fullName,
          email: user?.email,
          contact: shippingAddress.mobile,
        },
        onSuccess: async (paymentResponse) => {
          setProcessingLabel('Verifying payment signature...');
          try {
            const verification = await verifyRazorpayPayment({
              orderId: rzpOrder.orderId,
              razorpay_order_id: paymentResponse.razorpay_order_id,
              razorpay_payment_id: paymentResponse.razorpay_payment_id,
              razorpay_signature: paymentResponse.razorpay_signature,
            });

            if (!verification.verified || !verification.order) {
              throw new Error(verification.error || 'Payment verification failed.');
            }

            recordOrder(verification.order);
            clearCart();
            refreshCatalog().catch(() => {});
            setConfirmedOrder(verification.order);
            window.scrollTo({ top: 0, behavior: 'smooth' });
            showToast(`Payment verified! Order ${verification.order.id} confirmed.`, 'success');
          } catch (verifyErr) {
            const msg =
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Could not verify payment signature.';
            setPaymentFeedback({
              type: 'error',
              title: 'Payment Verification Failed',
              message: `${msg} Your bag items are safe. Please try again or contact support.`,
            });
            showToast('Payment verification failed.', 'error');
          } finally {
            setIsProcessing(false);
            setProcessingLabel('');
          }
        },
        onFailure: (reason) => {
          reportPaymentOutcome(rzpOrder.orderId, 'failed', reason);
          setPaymentFeedback({
            type: 'error',
            title: 'Payment Failed',
            message: `${reason} Your order has not been charged. You can retry or switch to Cash on Delivery.`,
          });
          setIsProcessing(false);
          setProcessingLabel('');
          showToast('Payment failed. Please try again.', 'error');
        },
        onCancel: () => {
          reportPaymentOutcome(
            rzpOrder.orderId,
            'cancelled',
            'Payment window closed by customer.'
          );
          setPaymentFeedback({
            type: 'warning',
            title: 'Payment Cancelled',
            message:
              'You closed the Razorpay checkout before completing payment. Your bag is unchanged — click pay whenever you are ready.',
          });
          setIsProcessing(false);
          setProcessingLabel('');
          showToast('Payment cancelled.', 'info');
        },
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to reach the payment server. Please ensure npm run server is running.';
      setPaymentFeedback({
        type: 'error',
        title: paymentOption === 'cod' ? 'Could Not Place Order' : 'Payment Initialization Failed',
        message: msg,
      });
      showToast(msg, 'error');
      setIsProcessing(false);
      setProcessingLabel('');
    } finally {
      if (paymentOption === 'cod') {
        setIsProcessing(false);
        setProcessingLabel('');
      }
    }
  };

  if (confirmedOrder) {
    const isPaidOnline = confirmedOrder.paymentStatus === 'paid';
    return (
      <div className="container checkout-page">
        <div className="confirm-card">
          <div className="confirm-icon">
            <CheckCircle2 size={38} />
          </div>
          <span
            className={`badge ${isPaidOnline ? 'badge-success' : 'badge-warning'} badge-pill`}
            style={{ marginBottom: '0.75rem' }}
          >
            {isPaidOnline ? 'Payment Verified · Paid' : 'Cash on Delivery Pending'}
          </span>
          <h1 style={{ fontSize: 'var(--text-3xl)', fontWeight: 800 }}>Order Confirmed!</h1>
          <p style={{ color: 'var(--color-ink-secondary)', marginTop: 8 }}>
            Thank you for shopping with STYLEHUB. Your order details have been recorded.
          </p>

          <div className="confirm-meta">
            <div>
              <span>Order ID</span>
              <strong>{confirmedOrder.id}</strong>
            </div>
            <div>
              <span>Estimated Delivery</span>
              <strong>{confirmedOrder.estimatedDelivery}</strong>
            </div>
            <div>
              <span>{isPaidOnline ? 'Total Paid' : 'Pay on Delivery'}</span>
              <strong className="tabular-nums">{formatINR(confirmedOrder.total)}</strong>
            </div>
            <div>
              <span>Payment Method</span>
              <strong>{confirmedOrder.paymentMethod}</strong>
            </div>
            {confirmedOrder.razorpayPaymentId && (
              <div style={{ gridColumn: 'span 2' }}>
                <span>Razorpay Payment ID</span>
                <strong style={{ wordBreak: 'break-all' }}>
                  {confirmedOrder.razorpayPaymentId}
                </strong>
              </div>
            )}
            <div style={{ gridColumn: '1 / -1' }}>
              <span>Delivering to</span>
              <strong>
                {confirmedOrder.address.fullName} — {confirmedOrder.address.addressLine},{' '}
                {confirmedOrder.address.locality}, {confirmedOrder.address.city},{' '}
                {confirmedOrder.address.state} - {confirmedOrder.address.pincode}
              </strong>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'center' }}>
            <Link to="/profile?tab=orders">
              <Button size="lg">View My Orders</Button>
            </Link>
            <Link to="/shop">
              <Button variant="outline" size="lg">
                Continue Shopping
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (enrichedItems.length === 0) {
    return (
      <div className="container checkout-page">
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Checkout' }]} />
        <EmptyState
          icon={<ShoppingBag size={34} />}
          title="No items to checkout"
          description="Add products to your shopping bag before proceeding to checkout."
          ctaLabel="Browse Collections"
          ctaTo="/shop"
        />
      </div>
    );
  }

  const onlineMethods = PAYMENT_METHODS.filter((pm) => pm.group === 'online');
  const offlineMethods = PAYMENT_METHODS.filter((pm) => pm.group === 'offline');
  const selectedMeta = PAYMENT_METHODS.find((pm) => pm.id === paymentOption);

  return (
    <div className="container checkout-page">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'Bag', to: '/bag' },
          { label: 'Checkout' },
        ]}
      />

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          marginBottom: '1.5rem',
        }}
      >
        <h1 style={{ fontSize: 'var(--text-2xl)', fontWeight: 800 }}>Secure Checkout</h1>
        <span className={gatewayMode === 'live' ? 'badge badge-success badge-pill' : 'demo-pill'}>
          {gatewayMode === 'live' ? (
            <>
              <ShieldCheck size={13} /> Razorpay Live Payments
            </>
          ) : (
            <>
              <ShieldAlert size={13} /> Razorpay Test Mode
            </>
          )}
        </span>
      </div>

      {paymentFeedback && (
        <div
          className={`payment-alert ${
            paymentFeedback.type === 'error' ? 'payment-alert-error' : 'payment-alert-warning'
          }`}
          role="alert"
        >
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong style={{ display: 'block', marginBottom: 2 }}>{paymentFeedback.title}</strong>
            <span>{paymentFeedback.message}</span>
          </div>
        </div>
      )}

      {apiReachable === false && (
        <div className="payment-alert payment-alert-warning" role="status">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong style={{ display: 'block', marginBottom: 2 }}>
              Payment API Server Offline
            </strong>
            <span>
              Start the secure backend with <code>npm run server</code> to enable Razorpay Test Mode
              order creation, signature verification, and Supabase order storage.
            </span>
          </div>
        </div>
      )}

      <div className="checkout-layout">
        <div>
          {/* Step 1: Delivery Address */}
          <div className="checkout-card">
            <h2 className="checkout-step-title">
              <span className="checkout-step-num">1</span> Delivery Address
            </h2>

            {addresses.length > 0 && (
              <div className="saved-addr-grid">
                {addresses.map((addr) => (
                  <label
                    key={addr.id}
                    className={`saved-addr-card ${selectedAddrId === addr.id ? 'is-selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name="addr"
                      checked={selectedAddrId === addr.id}
                      onChange={() => setSelectedAddrId(addr.id)}
                      style={{ accentColor: 'var(--color-primary)', marginTop: 4 }}
                    />
                    <div style={{ fontSize: 'var(--text-sm)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong>{addr.fullName}</strong>
                        <span className="badge badge-neutral">{addr.type}</span>
                      </div>
                      <p style={{ color: 'var(--color-ink-secondary)', marginTop: 4 }}>
                        {addr.addressLine}, {addr.locality}, {addr.city}, {addr.state} —{' '}
                        <strong>{addr.pincode}</strong>
                      </p>
                      <p
                        style={{
                          color: 'var(--color-ink-muted)',
                          fontSize: 'var(--text-xs)',
                          marginTop: 2,
                        }}
                      >
                        Mobile: +91 {addr.mobile}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            )}

            <label
              className={`saved-addr-card ${selectedAddrId === 'new' ? 'is-selected' : ''}`}
              style={{ marginBottom: selectedAddrId === 'new' ? '1.25rem' : 0 }}
            >
              <input
                type="radio"
                name="addr"
                checked={selectedAddrId === 'new'}
                onChange={() => setSelectedAddrId('new')}
                style={{ accentColor: 'var(--color-primary)' }}
              />
              <strong style={{ fontSize: 'var(--text-sm)' }}>+ Add a New Delivery Address</strong>
            </label>

            {selectedAddrId === 'new' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">Full Name *</label>
                    <input
                      className={`form-input ${errors.fullName ? 'is-error' : ''}`}
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="e.g. Ananya Iyer"
                    />
                    {errors.fullName && <span className="form-error">{errors.fullName}</span>}
                  </div>
                  <div className="form-field">
                    <label className="form-label">10-Digit Mobile Number *</label>
                    <input
                      className={`form-input ${errors.mobile ? 'is-error' : ''}`}
                      value={form.mobile}
                      maxLength={10}
                      inputMode="numeric"
                      onChange={(e) =>
                        setForm({ ...form, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })
                      }
                      placeholder="e.g. 9820411234"
                    />
                    {errors.mobile && <span className="form-error">{errors.mobile}</span>}
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">6-Digit Indian Pincode *</label>
                    <input
                      className={`form-input ${errors.pincode ? 'is-error' : ''}`}
                      value={form.pincode}
                      maxLength={6}
                      inputMode="numeric"
                      onChange={(e) => handlePincodeChange(e.target.value)}
                      placeholder="e.g. 400050"
                    />
                    {errors.pincode && <span className="form-error">{errors.pincode}</span>}
                  </div>
                  <div className="form-field">
                    <label className="form-label">Locality / Town *</label>
                    <input
                      className={`form-input ${errors.locality ? 'is-error' : ''}`}
                      value={form.locality}
                      onChange={(e) => setForm({ ...form, locality: e.target.value })}
                      placeholder="e.g. Indiranagar"
                    />
                    {errors.locality && <span className="form-error">{errors.locality}</span>}
                  </div>
                </div>

                <div className="form-field">
                  <label className="form-label">Address (House No, Building, Street) *</label>
                  <input
                    className={`form-input ${errors.addressLine ? 'is-error' : ''}`}
                    value={form.addressLine}
                    onChange={(e) => setForm({ ...form, addressLine: e.target.value })}
                    placeholder="Flat 402, Lotus Residency, 12th Main"
                  />
                  {errors.addressLine && <span className="form-error">{errors.addressLine}</span>}
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">City / District *</label>
                    <input
                      className={`form-input ${errors.city ? 'is-error' : ''}`}
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                    />
                    {errors.city && <span className="form-error">{errors.city}</span>}
                  </div>
                  <div className="form-field">
                    <label className="form-label">State *</label>
                    <input
                      className={`form-input ${errors.state ? 'is-error' : ''}`}
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
                    />
                    {errors.state && <span className="form-error">{errors.state}</span>}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Payment Section (Razorpay + COD) */}
          <div className="checkout-card">
            <h2 className="checkout-step-title">
              <span className="checkout-step-num">2</span> Payment Options
            </h2>

            <p className="payment-group-label" style={{ marginTop: 0 }}>
              Online Payment via Razorpay
            </p>
            {onlineMethods.map((pm) => {
              const Icon = pm.icon;
              return (
                <label
                  key={pm.id}
                  className={`payment-option ${paymentOption === pm.id ? 'is-selected' : ''}`}
                >
                  <div className="payment-option-left">
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentOption === pm.id}
                      onChange={() => {
                        setPaymentOption(pm.id);
                        setPaymentFeedback(null);
                      }}
                      disabled={isProcessing}
                      style={{ accentColor: 'var(--color-primary)' }}
                    />
                    <Icon size={18} color="#4a4f5c" />
                    <div className="payment-option-meta">
                      <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                        {pm.label}
                      </span>
                      <span className="payment-option-sub">{pm.subtitle}</span>
                    </div>
                  </div>
                  <span className="badge badge-primary">{pm.badge}</span>
                </label>
              );
            })}

            <p className="payment-group-label">Pay on Delivery</p>
            {offlineMethods.map((pm) => {
              const Icon = pm.icon;
              return (
                <label
                  key={pm.id}
                  className={`payment-option ${paymentOption === pm.id ? 'is-selected' : ''}`}
                  style={{ marginBottom: 0 }}
                >
                  <div className="payment-option-left">
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentOption === pm.id}
                      onChange={() => {
                        setPaymentOption(pm.id);
                        setPaymentFeedback(null);
                      }}
                      disabled={isProcessing}
                      style={{ accentColor: 'var(--color-primary)' }}
                    />
                    <Icon size={18} color="#4a4f5c" />
                    <div className="payment-option-meta">
                      <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                        {pm.label}
                      </span>
                      <span className="payment-option-sub">{pm.subtitle}</span>
                    </div>
                  </div>
                  <span className="badge badge-neutral">{pm.badge}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Order Summary */}
        <aside className="bag-summary-card">
          <h3
            style={{
              fontSize: 'var(--text-xs)',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              marginBottom: '1rem',
            }}
          >
            Order Summary ({enrichedItems.reduce((s, i) => s + i.quantity, 0)} items)
          </h3>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
              marginBottom: '1.25rem',
              maxHeight: 260,
              overflowY: 'auto',
            }}
          >
            {enrichedItems.map((i) => (
              <div
                key={`${i.productId}-${i.size}-${i.color}`}
                style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}
              >
                <img
                  src={i.product.images[0]}
                  alt={i.product.name}
                  style={{ width: 46, height: 60, objectFit: 'cover', borderRadius: 6 }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700 }}>{i.product.brand}</span>
                    {i.custom && (
                      <span className="badge badge-primary" style={{ fontSize: '0.6rem', padding: '1px 6px' }}>
                        Custom
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: '0.72rem',
                      color: 'var(--color-ink-secondary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {i.product.name}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--color-ink-muted)' }}>
                    Size {i.size} · Color {i.color} · Qty {i.quantity}
                  </div>
                  {i.custom && (
                    <div
                      style={{
                        fontSize: '0.66rem',
                        color: 'var(--color-ink-secondary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                      title={i.custom.elementsSummary}
                    >
                      {i.custom.elementsSummary}
                    </div>
                  )}
                </div>
                <strong className="tabular-nums" style={{ fontSize: '0.8rem' }}>
                  {formatINR(i.product.price * i.quantity)}
                </strong>
              </div>
            ))}
          </div>

          <div className="price-rows tabular-nums">
            <div className="price-row">
              <span>Total MRP</span>
              <span>{formatINR(totals.totalMrp)}</span>
            </div>
            <div className="price-row price-row-discount">
              <span>Bag Discount</span>
              <span>−{formatINR(totals.productDiscount)}</span>
            </div>
            {totals.couponDiscount > 0 && (
              <div className="price-row price-row-discount">
                <span>Coupon Discount</span>
                <span>−{formatINR(totals.couponDiscount)}</span>
              </div>
            )}
            <div className="price-row">
              <span>Delivery Fee</span>
              <span
                style={{
                  color: totals.deliveryFee === 0 ? 'var(--color-success)' : undefined,
                  fontWeight: 600,
                }}
              >
                {totals.deliveryFee === 0 ? 'FREE' : formatINR(totals.deliveryFee)}
              </span>
            </div>
            <div className="price-row price-row-total">
              <span>Payable Amount</span>
              <span>{formatINR(totals.total)}</span>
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
              One or more items in your order are out of stock or exceed available stock. Please
              return to your bag and remove unavailable items.
            </p>
          )}
          <Button
            size="lg"
            fullWidth
            disabled={isProcessing || hasStockIssues}
            style={{ marginTop: '1.25rem' }}
            leftIcon={
              isProcessing ? (
                <Loader2 size={17} className="payment-spinner" />
              ) : paymentOption === 'cod' ? (
                <Banknote size={17} />
              ) : (
                <Lock size={16} />
              )
            }
            onClick={handlePlaceOrder}
          >
            {isProcessing
              ? processingLabel || 'Processing...'
              : paymentOption === 'cod'
                ? `Place COD Order · ${formatINR(totals.total)}`
                : `Pay ${formatINR(totals.total)} via ${selectedMeta?.label || 'Razorpay'}`}
          </Button>

          <p className="payment-secure-note">
            <ShieldCheck size={14} color="#0d9468" />
            <span>
              {paymentOption === 'cod'
                ? 'Zero advance charge · Pay upon delivery'
                : '256-bit SSL secured & verified server-side by Razorpay'}
            </span>
          </p>
        </aside>
      </div>
    </div>
  );
};
