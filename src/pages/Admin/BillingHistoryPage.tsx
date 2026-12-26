import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Printer,
  RefreshCw,
  IndianRupee,
  ReceiptText,
  TrendingUp,
  AlertCircle,
} from 'lucide-react';
import { PosBill } from '../../types/pos';
import { fetchPosBills, loadLocalPosBills } from '../../services/posService';
import { formatINR } from '../../utils/formatters';
import { DEFAULT_POS_SETTINGS } from '../../utils/posCalculations';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { ThermalReceipt } from '../../components/pos/ThermalReceipt';
import './BillingHistoryPage.css';

interface BillingHistoryViewProps {
  refreshSignal?: number;
}

export const BillingHistoryView: React.FC<BillingHistoryViewProps> = ({ refreshSignal = 0 }) => {
  const [bills, setBills] = useState<PosBill[]>(() => loadLocalPosBills());
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [warning, setWarning] = useState('');
  const [selectedBill, setSelectedBill] = useState<PosBill | null>(null);

  const loadBills = useCallback(async () => {
    setLoading(true);
    setWarning('');
    try {
      const res = await fetchPosBills({ q: search.trim() || undefined, date: dateFilter || undefined });
      setBills(res.bills);
      if (res.supabaseWarning) {
        setWarning(`Showing available bills. Supabase note: ${res.supabaseWarning}`);
      }
    } catch {
      const local = loadLocalPosBills().filter((b) => {
        const q = search.trim().toLowerCase();
        const matchQ =
          !q ||
          b.billNumber.toLowerCase().includes(q) ||
          b.customerName.toLowerCase().includes(q) ||
          (b.customerPhone || '').includes(q);
        const matchDate = !dateFilter || b.createdAt.slice(0, 10) === dateFilter;
        return matchQ && matchDate;
      });
      setBills(local);
      setWarning('Payment server offline — showing locally cached POS bills.');
    } finally {
      setLoading(false);
    }
  }, [search, dateFilter]);

  useEffect(() => {
    loadBills();
  }, [loadBills, refreshSignal]);

  const summary = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const paidBills = bills.filter((b) => b.paymentStatus === 'paid');
    const dailyBills = paidBills.filter((b) => b.createdAt.slice(0, 10) === today);
    const dailySales = dailyBills.reduce((s, b) => s + b.grandTotal, 0);
    const totalSales = paidBills.reduce((s, b) => s + b.grandTotal, 0);
    const avgBill = paidBills.length > 0 ? Math.round(totalSales / paidBills.length) : 0;

    const byMethod: Record<string, number> = {
      'Cash at Counter': 0,
      'UPI Manual': 0,
      'Card Demo': 0,
      Other: 0,
    };
    paidBills.forEach((b) => {
      if (b.paymentMethod === 'Cash at Counter' || b.paymentMethod === 'Cash') {
        byMethod['Cash at Counter'] += b.grandTotal;
      } else if (b.paymentMethod in byMethod) {
        byMethod[b.paymentMethod] += b.grandTotal;
      } else {
        byMethod.Other += b.grandTotal;
      }
    });

    return { dailySales, dailyCount: dailyBills.length, totalBills: bills.length, avgBill, byMethod };
  }, [bills]);

  return (
    <div>
      {warning && (
        <div className="pos-alert pos-alert-info" style={{ marginBottom: '1rem' }}>
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{warning}</span>
        </div>
      )}

      {/* Daily Sales & KPIs */}
      <div className="admin-kpi-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="admin-kpi-card">
          <div>
            <span className="admin-kpi-label">Today's Sales</span>
            <div className="admin-kpi-val tabular-nums">{formatINR(summary.dailySales)}</div>
          </div>
          <div className="admin-kpi-icon"><IndianRupee size={20} /></div>
        </div>
        <div className="admin-kpi-card">
          <div>
            <span className="admin-kpi-label">Total Bills</span>
            <div className="admin-kpi-val tabular-nums">{summary.totalBills}</div>
          </div>
          <div className="admin-kpi-icon"><ReceiptText size={20} /></div>
        </div>
        <div className="admin-kpi-card">
          <div>
            <span className="admin-kpi-label">Today's Bills</span>
            <div className="admin-kpi-val tabular-nums">{summary.dailyCount}</div>
          </div>
          <div className="admin-kpi-icon"><ReceiptText size={20} /></div>
        </div>
        <div className="admin-kpi-card">
          <div>
            <span className="admin-kpi-label">Avg. Bill Value</span>
            <div className="admin-kpi-val tabular-nums">{formatINR(summary.avgBill)}</div>
          </div>
          <div className="admin-kpi-icon"><TrendingUp size={20} /></div>
        </div>
      </div>

      {/* Payment Method Summaries */}
      <div className="bh-pay-summary tabular-nums">
        {['Cash at Counter', 'UPI Manual', 'Card Demo', 'Other'].map((method) => (
          <div key={method} className="bh-pay-card">
            <span>{method} Sales</span>
            <strong>{formatINR(summary.byMethod[method] || 0)}</strong>
          </div>
        ))}
      </div>

      {/* Search & Date Filter */}
      <div className="bh-toolbar">
        <div className="bh-search pos-search-input-wrap">
          <Search size={16} className="pos-search-icon" />
          <input
            type="search"
            className="pos-search-input"
            placeholder="Search by bill number, customer name, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <input
          type="date"
          className="form-input"
          style={{ width: 'auto' }}
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          aria-label="Filter by bill date"
        />
        {(search || dateFilter) && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setSearch('');
              setDateFilter('');
            }}
          >
            Reset
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          leftIcon={<RefreshCw size={14} />}
          onClick={loadBills}
          disabled={loading}
        >
          Refresh
        </Button>
      </div>

      {/* Bills Table */}
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Bill Number</th>
              <th>Date & Time</th>
              <th>Customer</th>
              <th>Items</th>
              <th>Payment</th>
              <th>Status</th>
              <th>Total</th>
              <th>Receipt</th>
            </tr>
          </thead>
          <tbody>
            {bills.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-ink-muted)' }}>
                  No POS bills found. Complete a sale in POS Billing to see it here.
                </td>
              </tr>
            ) : (
              bills.map((bill) => (
                <tr key={bill.billNumber}>
                  <td><strong>{bill.billNumber}</strong></td>
                  <td style={{ fontSize: 'var(--text-xs)' }}>
                    {new Date(bill.createdAt).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td>
                    {bill.customerName}
                    {bill.customerPhone && (
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-muted)' }}>
                        {bill.customerPhone}
                      </div>
                    )}
                  </td>
                  <td className="tabular-nums">{bill.items.reduce((s, i) => s + i.quantity, 0)}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                      <Badge variant="neutral">{bill.paymentMethod}</Badge>
                      {bill.isDemo && <Badge variant="warning">DEMO</Badge>}
                    </div>
                  </td>
                  <td>
                    <Badge
                      variant={
                        bill.paymentStatus === 'paid'
                          ? 'success'
                          : bill.paymentStatus === 'pending'
                            ? 'warning'
                            : 'danger'
                      }
                      pill
                    >
                      {bill.paymentStatus}
                    </Badge>
                  </td>
                  <td className="tabular-nums"><strong>{formatINR(bill.grandTotal)}</strong></td>
                  <td>
                    <Button
                      size="sm"
                      variant="outline"
                      leftIcon={<Printer size={13} />}
                      onClick={() => setSelectedBill(bill)}
                    >
                      Reprint
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        isOpen={Boolean(selectedBill)}
        onClose={() => setSelectedBill(null)}
        title={`Bill Details — ${selectedBill?.billNumber || ''}`}
        size="sm"
      >
        {selectedBill && (
          <ThermalReceipt
            bill={selectedBill}
            settings={DEFAULT_POS_SETTINGS}
            defaultPaperWidth={selectedBill.paperWidth}
          />
        )}
      </Modal>
    </div>
  );
};
