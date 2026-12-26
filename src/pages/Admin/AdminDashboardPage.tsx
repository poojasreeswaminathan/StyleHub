import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Package,
  ShoppingCart,
  IndianRupee,
  TrendingUp,
  Plus,
  Trash2,
  RotateCcw,
  ShieldAlert,
  Pencil,
  BarChart3,
  ReceiptText,
  History,
  ClipboardList,
} from 'lucide-react';
import { Department, OrderStatus, Product } from '../../types';
import { useCatalog } from '../../context/CatalogContext';
import { useOrders } from '../../context/OrdersContext';
import { useUI } from '../../context/UIContext';
import { DEPARTMENT_LABELS, formatDateIN, formatINR } from '../../utils/formatters';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { PosBillingView } from './PosBillingPage';
import { BillingHistoryView } from './BillingHistoryPage';
import './AdminDashboardPage.css';

export type AdminTab = 'overview' | 'products' | 'orders' | 'pos' | 'billing-history';

const DEFAULT_FALLBACK_IMG =
  'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=720&h=960&q=82';

const ORDER_STATUSES: OrderStatus[] = [
  'Confirmed',
  'Packed',
  'Shipped',
  'Delivered',
  'Cancelled',
];

interface AdminDashboardPageProps {
  initialTab?: AdminTab;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  initialTab = 'overview',
}) => {
  const navigate = useNavigate();
  const { products, addProduct, updateProduct, deleteProduct, resetCatalog } = useCatalog();
  const { orders, updateOrderStatus } = useOrders();
  const { showToast } = useUI();

  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [billsRefreshSignal, setBillsRefreshSignal] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const handleSelectTab = (next: AdminTab) => {
    setTab(next);
    if (next === 'pos') navigate('/admin/pos');
    else if (next === 'billing-history') navigate('/admin/billing-history');
    else navigate('/admin');
  };

  const [form, setForm] = useState({
    name: '',
    brand: '',
    department: 'women' as Department,
    subCategory: 'Dresses',
    price: '1999',
    mrp: '3499',
    stockCount: '25',
    image: DEFAULT_FALLBACK_IMG,
    description: 'Premium contemporary fashion crafted with breathable fabrics for modern wardrobes.',
  });

  const stats = useMemo(() => {
    const totalRevenue = orders
      .filter((o) => o.status !== 'Cancelled')
      .reduce((sum, o) => sum + o.total, 0);
    const inStockCount = products.filter((p) => p.inStock).length;
    const avgDiscount =
      products.length > 0
        ? Math.round(products.reduce((s, p) => s + p.discountPercent, 0) / products.length)
        : 0;

    const deptCounts: Record<Department, number> = {
      men: 0,
      women: 0,
      kids: 0,
      beauty: 0,
      accessories: 0,
    };
    products.forEach((p) => {
      deptCounts[p.department] += p.price * Math.max(1, Math.round(p.reviewCount / 120));
    });
    const maxDept = Math.max(...Object.values(deptCounts), 1);

    return { totalRevenue, inStockCount, avgDiscount, deptCounts, maxDept };
  }, [products, orders]);

  const openAddModal = () => {
    setEditing(null);
    setForm({
      name: '',
      brand: '',
      department: 'women',
      subCategory: 'Dresses',
      price: '1999',
      mrp: '3499',
      stockCount: '25',
      image: DEFAULT_FALLBACK_IMG,
      description: 'Premium contemporary fashion crafted with breathable fabrics for modern wardrobes.',
    });
    setModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name,
      brand: p.brand,
      department: p.department,
      subCategory: p.subCategory,
      price: String(p.price),
      mrp: String(p.mrp),
      stockCount: String(p.stockCount),
      image: p.images[0] || DEFAULT_FALLBACK_IMG,
      description: p.description,
    });
    setModalOpen(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const price = Math.max(1, Number(form.price) || 0);
    const mrp = Math.max(price, Number(form.mrp) || price);
    const stockCount = Math.max(0, Number(form.stockCount) || 0);

    if (!form.name.trim() || !form.brand.trim()) {
      showToast('Product name and brand are required.', 'error');
      return;
    }

    if (editing) {
      updateProduct(editing.id, {
        name: form.name.trim(),
        brand: form.brand.trim().toUpperCase(),
        department: form.department,
        subCategory: form.subCategory.trim() || 'Apparel',
        price,
        mrp,
        stockCount,
        inStock: stockCount > 0,
        images: [form.image.trim() || DEFAULT_FALLBACK_IMG, ...editing.images.slice(1)],
        description: form.description.trim(),
      });
      showToast(`Updated "${form.name.trim()}"`, 'success');
    } else {
      addProduct({
        name: form.name.trim(),
        brand: form.brand.trim().toUpperCase(),
        department: form.department,
        subCategory: form.subCategory.trim() || 'Apparel',
        price,
        mrp,
        rating: 4.5,
        reviewCount: 0,
        images: [form.image.trim() || DEFAULT_FALLBACK_IMG],
        sizes: form.department === 'accessories' ? ['One Size'] : ['S', 'M', 'L', 'XL'],
        colors: [{ name: 'Signature', hex: '#ff3f6c' }],
        description: form.description.trim(),
        fabric: 'Premium Blended Fabric',
        fit: 'Regular Fit',
        care: 'Dry clean or gentle wash',
        countryOfOrigin: 'India',
        tags: ['new'],
        inStock: stockCount > 0,
        stockCount,
        sku: `SH-${Math.floor(1000 + Math.random() * 9000)}`,
      });
      showToast(`Added "${form.name.trim()}" to live catalog!`, 'success');
    }
    setModalOpen(false);
  };

  return (
    <div className="container admin-page">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Admin Dashboard' }]} />

      <div className="admin-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: 'var(--text-2xl)', fontWeight: 800 }}>STYLEHUB Admin Console</h1>
            <span className="demo-pill">
              <ShieldAlert size={12} /> Local State Demo
            </span>
          </div>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink-muted)', marginTop: 4 }}>
            Changes you make to products & orders update the live storefront immediately.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RotateCcw size={14} />}
            onClick={() => {
              resetCatalog();
              showToast('Demo catalog restored to defaults', 'info');
            }}
          >
            Reset Catalog
          </Button>
          <Button size="sm" leftIcon={<Plus size={15} />} onClick={openAddModal}>
            Add Product
          </Button>
        </div>
      </div>

      <div className="admin-shell">
        {/* Sidebar Navigation */}
        <aside className="admin-sidebar" aria-label="Admin navigation">
          <div className="admin-sidebar-label">Store Admin</div>
          <button
            type="button"
            className={`admin-nav-btn ${tab === 'overview' ? 'is-active' : ''}`}
            onClick={() => handleSelectTab('overview')}
          >
            <BarChart3 size={17} /> Sales Summary
          </button>
          <button
            type="button"
            className={`admin-nav-btn ${tab === 'products' ? 'is-active' : ''}`}
            onClick={() => handleSelectTab('products')}
          >
            <Package size={17} /> Products ({products.length})
          </button>
          <button
            type="button"
            className={`admin-nav-btn ${tab === 'orders' ? 'is-active' : ''}`}
            onClick={() => handleSelectTab('orders')}
          >
            <ClipboardList size={17} /> Orders ({orders.length})
          </button>
          <div className="admin-sidebar-label" style={{ marginTop: 8 }}>Retail Counter</div>
          <button
            type="button"
            className={`admin-nav-btn ${tab === 'pos' ? 'is-active' : ''}`}
            onClick={() => handleSelectTab('pos')}
          >
            <ReceiptText size={17} /> POS Billing
          </button>
          <button
            type="button"
            className={`admin-nav-btn ${tab === 'billing-history' ? 'is-active' : ''}`}
            onClick={() => handleSelectTab('billing-history')}
          >
            <History size={17} /> Billing History
          </button>
        </aside>

        <div className="admin-main">
          {tab === 'pos' ? (
            <PosBillingView
              onBillCompleted={() => setBillsRefreshSignal((n) => n + 1)}
            />
          ) : tab === 'billing-history' ? (
            <BillingHistoryView refreshSignal={billsRefreshSignal} />
          ) : (
            <>
              {/* KPIs */}
              <div className="admin-kpi-grid">
                <div className="admin-kpi-card">
                  <div>
                    <span className="admin-kpi-label">Gross Revenue</span>
                    <div className="admin-kpi-val tabular-nums">{formatINR(stats.totalRevenue)}</div>
                  </div>
                  <div className="admin-kpi-icon"><IndianRupee size={20} /></div>
                </div>
                <div className="admin-kpi-card">
                  <div>
                    <span className="admin-kpi-label">Total Orders</span>
                    <div className="admin-kpi-val tabular-nums">{orders.length}</div>
                  </div>
                  <div className="admin-kpi-icon"><ShoppingCart size={20} /></div>
                </div>
                <div className="admin-kpi-card">
                  <div>
                    <span className="admin-kpi-label">Active Products</span>
                    <div className="admin-kpi-val tabular-nums">
                      {stats.inStockCount} / {products.length}
                    </div>
                  </div>
                  <div className="admin-kpi-icon"><Package size={20} /></div>
                </div>
                <div className="admin-kpi-card">
                  <div>
                    <span className="admin-kpi-label">Avg. Discount</span>
                    <div className="admin-kpi-val tabular-nums">{stats.avgDiscount}%</div>
                  </div>
                  <div className="admin-kpi-icon"><TrendingUp size={20} /></div>
                </div>
              </div>

              {tab === 'overview' && (
        <div className="sales-chart-card">
          <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 800 }}>
            Estimated Category Sales Share
          </h2>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-muted)', marginTop: 2 }}>
            Simulated storefront revenue performance across all 5 STYLEHUB departments.
          </p>

          <div className="sales-bars">
            {(Object.keys(stats.deptCounts) as Department[]).map((dept) => {
              const value = stats.deptCounts[dept];
              const pct = Math.round((value / stats.maxDept) * 100);
              return (
                <div key={dept} className="sales-bar-row">
                  <strong style={{ fontWeight: 700 }}>{DEPARTMENT_LABELS[dept]}</strong>
                  <div className="sales-bar-track">
                    <div className="sales-bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="tabular-nums" style={{ textAlign: 'right', fontWeight: 700 }}>
                    {formatINR(value)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'products' && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Price / MRP</th>
                <th>Stock</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="admin-prod-cell">
                      <img src={p.images[0]} alt={p.name} />
                      <div>
                        <strong style={{ display: 'block', fontSize: 'var(--text-xs)' }}>{p.brand}</strong>
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-secondary)' }}>
                          {p.name}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td>
                    {DEPARTMENT_LABELS[p.department]} · <span style={{ color: 'var(--color-ink-muted)' }}>{p.subCategory}</span>
                  </td>
                  <td className="tabular-nums">
                    <strong>{formatINR(p.price)}</strong>{' '}
                    <span className="product-card-mrp">{formatINR(p.mrp)}</span>
                  </td>
                  <td className="tabular-nums">{p.stockCount}</td>
                  <td>
                    <button
                      type="button"
                      onClick={() =>
                        updateProduct(p.id, { inStock: !p.inStock })
                      }
                      title="Click to toggle stock status"
                    >
                      <Badge variant={p.inStock ? 'success' : 'danger'} pill>
                        {p.inStock ? 'In Stock' : 'Out of Stock'}
                      </Badge>
                    </button>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <Button size="sm" variant="outline" onClick={() => openEditModal(p)}>
                        <Pencil size={13} />
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          deleteProduct(p.id);
                          showToast(`Deleted ${p.name}`, 'info');
                        }}
                      >
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'orders' && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Customer</th>
                <th>Date</th>
                <th>Items</th>
                <th>Total</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td><strong>{o.id}</strong></td>
                  <td>
                    {o.address.fullName}
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-muted)' }}>
                      {o.address.city}, {o.address.pincode}
                    </div>
                  </td>
                  <td>{formatDateIN(o.date)}</td>
                  <td className="tabular-nums">{o.items.reduce((s, i) => s + i.quantity, 0)}</td>
                  <td className="tabular-nums"><strong>{formatINR(o.total)}</strong></td>
                  <td>
                    <select
                      className="form-select"
                      style={{ padding: '0.35rem 0.6rem', width: 'auto', fontSize: 'var(--text-xs)', fontWeight: 700 }}
                      value={o.status}
                      onChange={(e) => {
                        updateOrderStatus(o.id, e.target.value as OrderStatus);
                        showToast(`Order ${o.id} marked as ${e.target.value}`, 'success');
                      }}
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
            </>
          )}
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Product' : 'Add New Product'}
        size="md"
      >
        <form onSubmit={handleSaveProduct} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div className="form-grid-2">
            <div className="form-field">
              <label className="form-label">Brand *</label>
              <input className="form-input" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} placeholder="ATELIER ROSA" />
            </div>
            <div className="form-field">
              <label className="form-label">Department</label>
              <select className="form-select" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value as Department })}>
                <option value="men">Men</option>
                <option value="women">Women</option>
                <option value="kids">Kids</option>
                <option value="beauty">Beauty</option>
                <option value="accessories">Accessories</option>
              </select>
            </div>
          </div>

          <div className="form-field">
            <label className="form-label">Product Name *</label>
            <input className="form-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Tailored Linen Summer Dress" />
          </div>

          <div className="form-grid-2">
            <div className="form-field">
              <label className="form-label">Sub-Category</label>
              <input className="form-input" value={form.subCategory} onChange={(e) => setForm({ ...form, subCategory: e.target.value })} />
            </div>
            <div className="form-field">
              <label className="form-label">Stock Count</label>
              <input type="number" min={0} className="form-input" value={form.stockCount} onChange={(e) => setForm({ ...form, stockCount: e.target.value })} />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-field">
              <label className="form-label">Selling Price (₹)</label>
              <input type="number" min={1} className="form-input" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </div>
            <div className="form-field">
              <label className="form-label">MRP (₹)</label>
              <input type="number" min={1} className="form-input" value={form.mrp} onChange={(e) => setForm({ ...form, mrp: e.target.value })} />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label">Image URL</label>
            <input className="form-input" value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} />
          </div>

          <div className="form-field">
            <label className="form-label">Description</label>
            <textarea rows={2} className="form-textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editing ? 'Update Product' : 'Create Product'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
