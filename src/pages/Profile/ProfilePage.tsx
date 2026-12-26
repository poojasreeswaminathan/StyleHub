import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  User as UserIcon,
  Package,
  MapPin,
  Heart,
  LogOut,
  Plus,
  Trash2,
  LayoutDashboard,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useOrders } from '../../context/OrdersContext';
import { useWishlist } from '../../context/WishlistContext';
import { useCatalog } from '../../context/CatalogContext';
import { useUI } from '../../context/UIContext';
import { formatDateIN, formatINR } from '../../utils/formatters';
import { isValidIndianMobile, isValidIndianPincode } from '../../utils/validators';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { ProductGrid } from '../../components/product/ProductGrid';
import { EmptyState } from '../../components/common/EmptyState';
import './ProfilePage.css';

type Tab = 'profile' | 'orders' | 'addresses' | 'wishlist';

const statusBadgeVariant = (status: string) => {
  switch (status) {
    case 'Delivered': return 'success';
    case 'Shipped': return 'primary';
    case 'Packed':
    case 'Confirmed': return 'warning';
    case 'Cancelled': return 'danger';
    default: return 'neutral';
  }
};

export const ProfilePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, addresses, updateProfile, logout, addAddress, deleteAddress, setDefaultAddress } =
    useAuth();
  const { orders } = useOrders();
  const { productIds } = useWishlist();
  const { products } = useCatalog();
  const { showToast } = useUI();

  const initialTab = (searchParams.get('tab') as Tab) || 'profile';
  const [tab, setTab] = useState<Tab>(initialTab);

  const [editName, setEditName] = useState(user?.name ?? '');
  const [editPhone, setEditPhone] = useState(user?.phone ?? '');
  const [addrModalOpen, setAddrModalOpen] = useState(false);
  const [newAddr, setNewAddr] = useState({
    fullName: user?.name ?? '',
    mobile: user?.phone ?? '',
    pincode: '',
    city: '',
    state: '',
    locality: '',
    addressLine: '',
    type: 'Home' as 'Home' | 'Work',
  });
  const [addrError, setAddrError] = useState('');

  useEffect(() => {
    const qTab = searchParams.get('tab') as Tab | null;
    if (qTab && ['profile', 'orders', 'addresses', 'wishlist'].includes(qTab)) {
      setTab(qTab);
    }
  }, [searchParams]);

  if (!user) {
    return (
      <div className="container profile-page">
        <EmptyState
          icon={<UserIcon size={34} />}
          title="Sign in to view your account"
          description="Access your demo orders, saved addresses, and wishlist items."
          ctaLabel="Sign In"
          ctaTo="/login"
        />
      </div>
    );
  }

  const wishlistProducts = productIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const switchTab = (next: Tab) => {
    setTab(next);
    setSearchParams(next === 'profile' ? {} : { tab: next });
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim() || !isValidIndianMobile(editPhone)) {
      showToast('Enter a valid name and 10-digit Indian mobile number.', 'error');
      return;
    }
    updateProfile({ name: editName.trim(), phone: editPhone.trim() });
    showToast('Profile details updated!', 'success');
  };

  const handleAddAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddr.fullName.trim() || !isValidIndianMobile(newAddr.mobile) || !isValidIndianPincode(newAddr.pincode) || !newAddr.addressLine.trim() || !newAddr.city.trim()) {
      setAddrError('Please complete all required fields with valid 10-digit mobile and 6-digit pincode.');
      return;
    }
    setAddrError('');
    addAddress({ ...newAddr, isDefault: addresses.length === 0 });
    setAddrModalOpen(false);
    setNewAddr({
      fullName: user.name,
      mobile: user.phone,
      pincode: '',
      city: '',
      state: '',
      locality: '',
      addressLine: '',
      type: 'Home',
    });
    showToast('Address saved!', 'success');
  };

  return (
    <div className="container profile-page">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'My Account' }]} />

      <div className="profile-layout">
        <aside className="profile-sidebar">
          <div className="profile-avatar">{user.name.charAt(0).toUpperCase()}</div>
          <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 800 }}>{user.name}</h2>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-muted)' }}>{user.email}</p>
          <span className="demo-pill" style={{ marginTop: 10 }}>Demo Account</span>

          <div className="profile-tabs">
            <button
              type="button"
              className={`profile-tab-btn ${tab === 'profile' ? 'is-active' : ''}`}
              onClick={() => switchTab('profile')}
            >
              <UserIcon size={16} /> Profile Details
            </button>
            <button
              type="button"
              className={`profile-tab-btn ${tab === 'orders' ? 'is-active' : ''}`}
              onClick={() => switchTab('orders')}
            >
              <Package size={16} /> My Orders ({orders.length})
            </button>
            <button
              type="button"
              className={`profile-tab-btn ${tab === 'addresses' ? 'is-active' : ''}`}
              onClick={() => switchTab('addresses')}
            >
              <MapPin size={16} /> Saved Addresses ({addresses.length})
            </button>
            <button
              type="button"
              className={`profile-tab-btn ${tab === 'wishlist' ? 'is-active' : ''}`}
              onClick={() => switchTab('wishlist')}
            >
              <Heart size={16} /> Wishlist ({wishlistProducts.length})
            </button>
            <Link to="/admin" className="profile-tab-btn">
              <LayoutDashboard size={16} /> Admin Dashboard
            </Link>
            <button
              type="button"
              className="profile-tab-btn"
              style={{ color: 'var(--color-danger)' }}
              onClick={() => {
                logout();
                showToast('Signed out from demo account', 'info');
                navigate('/');
              }}
            >
              <LogOut size={16} /> Sign Out
            </button>
          </div>
        </aside>

        <div className="profile-panel">
          {tab === 'profile' && (
            <>
              <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800, marginBottom: '1.25rem' }}>
                Profile Information
              </h1>
              <form
                onSubmit={handleSaveProfile}
                style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxWidth: 460 }}
              >
                <div className="form-field">
                  <label className="form-label">Full Name</label>
                  <input
                    className="form-input"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Email Address</label>
                  <input className="form-input" value={user.email} disabled />
                </div>
                <div className="form-field">
                  <label className="form-label">Mobile Number (+91)</label>
                  <input
                    className="form-input"
                    maxLength={10}
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Member Since</label>
                  <input className="form-input" value={user.memberSince} disabled />
                </div>
                <div>
                  <Button type="submit">Save Changes</Button>
                </div>
              </form>
            </>
          )}

          {tab === 'orders' && (
            <>
              <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800, marginBottom: '1.25rem' }}>
                My Orders
              </h1>
              {orders.length === 0 ? (
                <EmptyState
                  icon={<Package size={32} />}
                  title="No orders yet"
                  description="Your completed demo orders will appear right here."
                  ctaLabel="Shop Now"
                  ctaTo="/shop"
                />
              ) : (
                orders.map((order) => (
                  <div key={order.id} className="order-card">
                    <div className="order-card-head">
                      <div>
                        <strong style={{ fontSize: 'var(--text-sm)' }}>Order #{order.id}</strong>
                        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-muted)' }}>
                          Placed on {formatDateIN(order.date)} · {order.paymentMethod}
                        </p>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                        {order.paymentStatus && (
                          <Badge
                            variant={
                              order.paymentStatus === 'paid'
                                ? 'success'
                                : order.paymentStatus === 'failed' ||
                                    order.paymentStatus === 'cancelled'
                                  ? 'danger'
                                  : 'warning'
                            }
                            pill
                          >
                            {order.paymentStatus === 'paid'
                              ? 'Paid'
                              : order.paymentStatus === 'cod_pending'
                                ? 'COD Pending'
                                : order.paymentStatus}
                          </Badge>
                        )}
                        <Badge variant={statusBadgeVariant(order.status)} pill>
                          {order.status}
                        </Badge>
                        <strong className="tabular-nums">{formatINR(order.total)}</strong>
                      </div>
                    </div>

                    {order.items.map((item) => (
                      <div key={`${order.id}-${item.productId}-${item.size}`} className="order-item-mini">
                        <img src={item.image} alt={item.name} />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700 }}>{item.brand}</div>
                          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink-secondary)' }}>
                            {item.name}
                          </div>
                          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-muted)' }}>
                            Size {item.size} · Qty {item.quantity} · {formatINR(item.price)}
                          </div>
                        </div>
                      </div>
                    ))}
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-muted)', marginTop: 8 }}>
                      Delivery to: {order.address.city} ({order.address.pincode}) · Est. {order.estimatedDelivery}
                      {order.razorpayPaymentId && ` · Payment ID: ${order.razorpayPaymentId}`}
                    </p>
                  </div>
                ))
              )}
            </>
          )}

          {tab === 'addresses' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
                <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800 }}>Saved Addresses</h1>
                <Button size="sm" leftIcon={<Plus size={15} />} onClick={() => setAddrModalOpen(true)}>
                  Add Address
                </Button>
              </div>

              <div className="addr-cards-grid">
                {addresses.map((addr) => (
                  <div key={addr.id} className="addr-box">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                        <strong>{addr.fullName}</strong>
                        <Badge variant="neutral">{addr.type}</Badge>
                        {addr.isDefault && <Badge variant="primary">Default</Badge>}
                      </div>
                      <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink-secondary)' }}>
                        {addr.addressLine}, {addr.locality}
                        <br />
                        {addr.city}, {addr.state} — <strong>{addr.pincode}</strong>
                        <br />
                        Mobile: +91 {addr.mobile}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {!addr.isDefault && (
                        <Button size="sm" variant="outline" onClick={() => setDefaultAddress(addr.id)}>
                          Set Default
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="danger"
                        leftIcon={<Trash2 size={13} />}
                        onClick={() => {
                          deleteAddress(addr.id);
                          showToast('Address removed', 'info');
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'wishlist' && (
            <>
              <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800, marginBottom: '1.25rem' }}>
                My Wishlist ({wishlistProducts.length})
              </h1>
              {wishlistProducts.length === 0 ? (
                <EmptyState
                  icon={<Heart size={32} />}
                  title="Wishlist is empty"
                  description="Tap the heart icon on any style to save it here."
                  ctaLabel="Browse Styles"
                  ctaTo="/shop"
                />
              ) : (
                <ProductGrid products={wishlistProducts} columns={4} />
              )}
            </>
          )}
        </div>
      </div>

      <Modal
        isOpen={addrModalOpen}
        onClose={() => setAddrModalOpen(false)}
        title="Add New Indian Address"
        size="md"
      >
        <form onSubmit={handleAddAddress} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="form-grid-2">
            <div className="form-field">
              <label className="form-label">Full Name *</label>
              <input className="form-input" value={newAddr.fullName} onChange={(e) => setNewAddr({ ...newAddr, fullName: e.target.value })} />
            </div>
            <div className="form-field">
              <label className="form-label">Mobile (10 digits) *</label>
              <input className="form-input" maxLength={10} value={newAddr.mobile} onChange={(e) => setNewAddr({ ...newAddr, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })} />
            </div>
          </div>
          <div className="form-grid-2">
            <div className="form-field">
              <label className="form-label">Pincode (6 digits) *</label>
              <input className="form-input" maxLength={6} value={newAddr.pincode} onChange={(e) => setNewAddr({ ...newAddr, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })} />
            </div>
            <div className="form-field">
              <label className="form-label">Locality</label>
              <input className="form-input" value={newAddr.locality} onChange={(e) => setNewAddr({ ...newAddr, locality: e.target.value })} />
            </div>
          </div>
          <div className="form-field">
            <label className="form-label">Street / Flat / Building *</label>
            <input className="form-input" value={newAddr.addressLine} onChange={(e) => setNewAddr({ ...newAddr, addressLine: e.target.value })} />
          </div>
          <div className="form-grid-2">
            <div className="form-field">
              <label className="form-label">City *</label>
              <input className="form-input" value={newAddr.city} onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })} />
            </div>
            <div className="form-field">
              <label className="form-label">State</label>
              <input className="form-input" value={newAddr.state} onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })} />
            </div>
          </div>
          {addrError && <p className="form-error">{addrError}</p>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <Button variant="outline" type="button" onClick={() => setAddrModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Address</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
