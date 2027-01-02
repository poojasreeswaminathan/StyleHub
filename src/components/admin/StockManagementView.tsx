import React, { useCallback, useEffect, useState } from 'react';
import { Search, RefreshCw, AlertTriangle, Check, Loader2, SlidersHorizontal } from 'lucide-react';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useUI } from '../../context/UIContext';
import {
  AdminInventoryItem,
  adminListInventory,
  adminUpdateInventoryStock,
} from '../../services/adminManagementService';
import { formatINR } from '../../utils/formatters';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import './StockManagementView.css';

export const StockManagementView: React.FC = () => {
  const { token } = useAdminAuth();
  const { showToast } = useUI();

  const [items, setItems] = useState<AdminInventoryItem[]>([]);
  const [summary, setSummary] = useState({
    totalSkus: 0,
    inStockCount: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [draftStock, setDraftStock] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  // Variant modal state
  const [variantItem, setVariantItem] = useState<AdminInventoryItem | null>(null);
  const [variantDraft, setVariantDraft] = useState<Record<string, number>>({});

  const loadInventory = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await adminListInventory(token, {
        status: statusFilter,
        q: searchQuery,
      });
      setItems(res.items);
      setSummary(res.summary);
      const nextDraft: Record<string, string> = {};
      res.items.forEach((it) => {
        nextDraft[it.id] = String(it.remainingStock);
      });
      setDraftStock(nextDraft);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load inventory.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter, searchQuery, showToast]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const handleSaveStock = async (item: AdminInventoryItem) => {
    if (!token) return;
    const nextVal = Math.max(0, Math.floor(Number(draftStock[item.id] ?? item.remainingStock)));
    setSavingId(item.id);
    try {
      await adminUpdateInventoryStock(token, item.id, nextVal);
      showToast(`Updated stock for "${item.name}" to ${nextVal}`, 'success');
      await loadInventory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update stock.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const openVariantModal = (item: AdminInventoryItem) => {
    setVariantItem(item);
    const seed: Record<string, number> = { ...(item.variants || {}) };
    if (Object.keys(seed).length === 0) {
      const sizes = item.sizes?.length ? item.sizes : ['S', 'M', 'L', 'XL'];
      sizes.forEach((s) => {
        seed[s] = Math.floor(item.remainingStock / sizes.length);
      });
    }
    setVariantDraft(seed);
  };

  const handleSaveVariants = async () => {
    if (!token || !variantItem) return;
    const totalVariantStock = Object.values(variantDraft).reduce(
      (sum, v) => sum + Math.max(0, Number(v || 0)),
      0
    );
    setSavingId(variantItem.id);
    try {
      await adminUpdateInventoryStock(token, variantItem.id, totalVariantStock, variantDraft);
      showToast(`Updated variant stock for "${variantItem.name}" (${totalVariantStock} total)`, 'success');
      setVariantItem(null);
      await loadInventory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save variants.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="smv-wrap">
      <div className="smv-header-card">
        <div>
          <h2 className="smv-title">Inventory &amp; Stock Management</h2>
          <p className="smv-subtitle">
            Tracks total, sold, and remaining stock across catalog &amp; custom T-shirts with
            automatic order deduction and cancellation restoration.
          </p>
        </div>
        <div className="smv-summary-chips">
          <span className="smv-chip">SKUs: {summary.totalSkus}</span>
          <span className="smv-chip is-success">In Stock: {summary.inStockCount}</span>
          <span className="smv-chip is-warn">Low Stock: {summary.lowStockCount}</span>
          <span className="smv-chip is-danger">Out of Stock: {summary.outOfStockCount}</span>
          <Button size="sm" variant="outline" leftIcon={<RefreshCw size={14} />} onClick={loadInventory}>
            Refresh
          </Button>
        </div>
      </div>

      <div className="smv-filters-bar">
        <div className="smv-search-box">
          <Search size={15} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by product name or category..."
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="smv-select"
          aria-label="Filter by stock status"
        >
          <option value="All">Stock Status: All</option>
          <option value="In Stock">In Stock</option>
          <option value="Low Stock">Low Stock (≤ 10)</option>
          <option value="Out of Stock">Out of Stock (0)</option>
        </select>
      </div>

      {loading ? (
        <div className="smv-empty">
          <Loader2 size={24} className="studio-spin" /> Loading inventory...
        </div>
      ) : items.length === 0 ? (
        <div className="smv-empty">No inventory items match your filters.</div>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Total Stock</th>
                <th>Sold Qty</th>
                <th>Remaining</th>
                <th>Status</th>
                <th>Update Stock</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div className="smv-product-cell">
                      {item.imageUrl && (
                        <img src={item.imageUrl} alt={item.name} className="smv-thumb" />
                      )}
                      <div>
                        <strong style={{ fontSize: 13 }}>{item.name}</strong>
                        <div style={{ fontSize: 11, color: 'var(--color-ink-muted)' }}>
                          {formatINR(item.price)}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>{item.category}</td>
                  <td className="tabular-nums">{item.totalStock}</td>
                  <td className="tabular-nums">{item.soldQuantity}</td>
                  <td className="tabular-nums">
                    <strong>{item.remainingStock}</strong>
                  </td>
                  <td>
                    <Badge
                      variant={
                        item.status === 'Out of Stock'
                          ? 'danger'
                          : item.status === 'Low Stock'
                          ? 'warning'
                          : 'success'
                      }
                      pill
                    >
                      {item.status === 'Low Stock' && <AlertTriangle size={11} style={{ marginRight: 4 }} />}
                      {item.status}
                    </Badge>
                  </td>
                  <td>
                    <div className="smv-edit-row">
                      <input
                        type="number"
                        min={0}
                        className="smv-stock-input"
                        value={draftStock[item.id] ?? String(item.remainingStock)}
                        onChange={(e) =>
                          setDraftStock((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        aria-label={`Stock for ${item.name}`}
                      />
                      <Button
                        size="sm"
                        disabled={savingId === item.id}
                        leftIcon={<Check size={13} />}
                        onClick={() => handleSaveStock(item)}
                      >
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={<SlidersHorizontal size={13} />}
                        onClick={() => openVariantModal(item)}
                      >
                        Variants
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        isOpen={Boolean(variantItem)}
        onClose={() => setVariantItem(null)}
        title={variantItem ? `Variant Stock · ${variantItem.name}` : 'Variant Stock'}
      >
        {variantItem && (
          <div className="smv-variant-modal">
            <p style={{ fontSize: 13, color: 'var(--color-ink-muted)' }}>
              Set stock per size/colour variant. Total remaining stock updates automatically to the
              sum of all variants.
            </p>
            <div className="smv-variant-grid">
              {Object.entries(variantDraft).map(([key, val]) => (
                <label key={key} className="smv-variant-row">
                  <span>{key}</span>
                  <input
                    type="number"
                    min={0}
                    value={val}
                    onChange={(e) =>
                      setVariantDraft((prev) => ({
                        ...prev,
                        [key]: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                      }))
                    }
                  />
                </label>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button variant="outline" size="sm" onClick={() => setVariantItem(null)}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleSaveVariants}>
                Save Variant Stock
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
