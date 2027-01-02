import React, { useCallback, useEffect, useState } from 'react';
import { Search, RefreshCw, Eye, Loader2 } from 'lucide-react';
import { OrderStatus } from '../../types';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useUI } from '../../context/UIContext';
import {
  adminListOrders,
  AdminManagedOrder,
  adminUpdateOrderStatus,
} from '../../services/adminManagementService';
import { formatDateIN, formatINR } from '../../utils/formatters';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import './OrderManagementView.css';

const ORDER_STATUSES: OrderStatus[] = [
  'Pending Payment',
  'Confirmed',
  'Packed',
  'Shipped',
  'Delivered',
  'Cancelled',
];

export const OrderManagementView: React.FC = () => {
  const { token } = useAdminAuth();
  const { showToast } = useUI();

  const [orders, setOrders] = useState<AdminManagedOrder[]>([]);
  const [summary, setSummary] = useState({
    totalOrders: 0,
    confirmedCount: 0,
    paidCount: 0,
    cancelledCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [selectedOrder, setSelectedOrder] = useState<AdminManagedOrder | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await adminListOrders(token, {
        status: statusFilter,
        paymentStatus: paymentFilter,
        q: searchQuery,
      });
      setOrders(res.orders);
      setSummary(res.summary);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load orders.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter, paymentFilter, searchQuery, showToast]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleStatusUpdate = async (orderId: string, nextStatus: OrderStatus) => {
    if (!token) return;
    setUpdatingId(orderId);
    try {
      const res = await adminUpdateOrderStatus(token, orderId, nextStatus);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: res.order.status } : o))
      );
      if (selectedOrder?.id === orderId) {
        setSelectedOrder((prev) => (prev ? { ...prev, status: res.order.status } : prev));
      }
      if (res.stockRestored) {
        showToast(`Order ${orderId} cancelled and stock restored.`, 'info');
      } else if (res.stockDeducted) {
        showToast(`Order ${orderId} set to ${nextStatus} and stock deducted.`, 'success');
      } else {
        showToast(`Order ${orderId} updated to ${nextStatus}.`, 'success');
      }
      await loadOrders();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="omv-wrap">
      <div className="omv-header-card">
        <div>
          <h2 className="omv-title">Order Management</h2>
          <p className="omv-subtitle">
            Live orders from Supabase with payment status, items, and automatic stock sync.
          </p>
        </div>
        <div className="omv-summary-chips">
          <span className="omv-chip">Total: {summary.totalOrders}</span>
          <span className="omv-chip is-success">Active: {summary.confirmedCount}</span>
          <span className="omv-chip is-primary">Paid: {summary.paidCount}</span>
          <span className="omv-chip is-muted">Cancelled: {summary.cancelledCount}</span>
          <Button size="sm" variant="outline" leftIcon={<RefreshCw size={14} />} onClick={loadOrders}>
            Refresh
          </Button>
        </div>
      </div>

      <div className="omv-filters-bar">
        <div className="omv-search-box">
          <Search size={15} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Order ID, customer, email, phone, or product..."
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="omv-select"
          aria-label="Filter by order status"
        >
          <option value="All">Order Status: All</option>
          {ORDER_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="omv-select"
          aria-label="Filter by payment status"
        >
          <option value="All">Payment: All</option>
          <option value="paid">Paid</option>
          <option value="cod_pending">COD Pending</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {loading ? (
        <div className="omv-empty">
          <Loader2 size={24} className="studio-spin" /> Loading customer orders...
        </div>
      ) : orders.length === 0 ? (
        <div className="omv-empty">No orders found matching your filters.</div>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Customer</th>
                <th>Products</th>
                <th>Amount</th>
                <th>Payment</th>
                <th>Order Status</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const firstItem = o.items[0];
                return (
                  <tr key={o.id}>
                    <td>
                      <strong>{o.id}</strong>
                      <div style={{ fontSize: 11, color: 'var(--color-ink-muted)' }}>
                        {formatDateIN(o.date)}
                      </div>
                    </td>
                    <td>
                      <strong>{o.customerName}</strong>
                      <div style={{ fontSize: 11, color: 'var(--color-ink-muted)' }}>
                        {o.customerPhone} {o.customerEmail ? `· ${o.customerEmail}` : ''}
                      </div>
                    </td>
                    <td>
                      {firstItem && (
                        <div className="omv-product-cell">
                          {firstItem.image && (
                            <img src={firstItem.image} alt={firstItem.name} className="omv-thumb" />
                          )}
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 12 }}>{firstItem.name}</div>
                            <div style={{ fontSize: 11, color: 'var(--color-ink-muted)' }}>
                              {firstItem.size} · {firstItem.color} · Qty {firstItem.quantity}
                              {o.items.length > 1 ? ` (+${o.items.length - 1} more)` : ''}
                            </div>
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="tabular-nums">
                      <strong>{formatINR(o.total)}</strong>
                    </td>
                    <td>
                      <div style={{ fontSize: 12, fontWeight: 600 }}>{o.paymentMethod}</div>
                      <Badge
                        variant={
                          o.paymentStatus === 'paid'
                            ? 'success'
                            : o.paymentStatus === 'failed' || o.paymentStatus === 'cancelled'
                            ? 'danger'
                            : 'warning'
                        }
                        pill
                      >
                        {o.paymentStatus}
                      </Badge>
                    </td>
                    <td>
                      <select
                        className="form-select"
                        style={{ padding: '0.35rem 0.6rem', width: 'auto', fontSize: 12, fontWeight: 700 }}
                        value={o.status}
                        disabled={updatingId === o.id}
                        onChange={(e) => handleStatusUpdate(o.id, e.target.value as OrderStatus)}
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={<Eye size={13} />}
                        onClick={() => setSelectedOrder(o)}
                      >
                        View
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        isOpen={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder ? `Order Details · ${selectedOrder.id}` : 'Order Details'}
      >
        {selectedOrder && (
          <div className="omv-modal-body">
            <div className="omv-modal-meta">
              <p>
                <strong>Customer:</strong> {selectedOrder.customerName} ({selectedOrder.customerPhone}
                {selectedOrder.customerEmail ? `, ${selectedOrder.customerEmail}` : ''})
              </p>
              <p>
                <strong>Address:</strong> {selectedOrder.address.addressLine},{' '}
                {selectedOrder.address.locality}, {selectedOrder.address.city},{' '}
                {selectedOrder.address.state} - {selectedOrder.address.pincode}
              </p>
              <p>
                <strong>Payment:</strong> {selectedOrder.paymentMethod} ({selectedOrder.paymentStatus}) ·{' '}
                <strong>Total:</strong> {formatINR(selectedOrder.total)}
              </p>
            </div>

            <div className="omv-modal-items">
              {selectedOrder.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`} className="omv-modal-item">
                  {item.image && <img src={item.image} alt={item.name} />}
                  <div style={{ flex: 1 }}>
                    <strong>{item.name}</strong>
                    <div style={{ fontSize: 12, color: 'var(--color-ink-muted)' }}>
                      Size: {item.size} · Colour: {item.color} · Qty: {item.quantity} ·{' '}
                      {formatINR(item.price)}
                    </div>
                    {item.customSummary && (
                      <div style={{ fontSize: 12, color: '#ff3f6c', marginTop: 2 }}>
                        {item.customSummary}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
