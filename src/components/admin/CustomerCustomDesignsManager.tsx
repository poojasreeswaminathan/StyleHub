import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  Eye,
  Download,
  CheckCircle2,
  Hammer,
  ClipboardCheck,
  Database,
  AlertTriangle,
  Loader2,
  Image as ImageIcon,
  Ruler,
  Package,
  RefreshCw,
} from 'lucide-react';
import {
  CustomerCustomDesign,
  CustomerDesignStatus,
} from '../../types/customerDesign';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useUI } from '../../context/UIContext';
import {
  adminListCustomerDesigns,
  adminUpdateCustomerDesign,
} from '../../services/customerDesignService';
import { formatDateIN, formatINR } from '../../utils/formatters';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import './CustomerCustomDesignsManager.css';

interface CustomerCustomDesignsManagerProps {
  initialDesignId?: string | null;
  onClearInitialDesign?: () => void;
}

const STATUS_FILTERS: Array<'All' | CustomerDesignStatus> = [
  'All',
  'Draft',
  'Saved',
  'Added to Bag',
  'Ordered',
  'Reviewed',
  'In Production',
  'Completed',
];

function triggerAssetDownload(url: string, fileName: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export const CustomerCustomDesignsManager: React.FC<CustomerCustomDesignsManagerProps> = ({
  initialDesignId,
  onClearInitialDesign,
}) => {
  const { token } = useAdminAuth();
  const { showToast } = useUI();

  const [designs, setDesigns] = useState<CustomerCustomDesign[]>([]);
  const [loading, setLoading] = useState(true);
  const [storageMode, setStorageMode] = useState<'supabase' | 'local-fallback'>('supabase');
  const [schemaMissing, setSchemaMissing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [selected, setSelected] = useState<CustomerCustomDesign | null>(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadDesigns = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await adminListCustomerDesigns(token, {
        status: statusFilter,
        q: searchQuery,
        dateFrom,
        dateTo,
      });
      setDesigns(res.designs);
      setStorageMode(res.storageMode);
      setSchemaMissing(res.schemaMissing);

      if (initialDesignId) {
        const match = res.designs.find((d) => d.id === initialDesignId);
        if (match) {
          setSelected(match);
          setAdminNotes(match.adminNotes || '');
          onClearInitialDesign?.();
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load customer designs.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter, searchQuery, dateFrom, dateTo, initialDesignId, onClearInitialDesign, showToast]);

  useEffect(() => {
    loadDesigns();
  }, [loadDesigns]);

  const handleOpenDetail = (d: CustomerCustomDesign) => {
    setSelected(d);
    setAdminNotes(d.adminNotes || '');
  };

  const handleStatusChange = async (nextStatus: CustomerDesignStatus) => {
    if (!token || !selected) return;
    setUpdatingStatus(true);
    try {
      const updated = await adminUpdateCustomerDesign(token, selected.id, {
        status: nextStatus,
        adminNotes,
      });
      setSelected(updated);
      setDesigns((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      showToast(`Design ${updated.id} marked as ${nextStatus}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update design status.', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div className="ccd-wrap">
      <div className="ccd-top-bar">
        <div>
          <h2 className="ccd-heading">Customer Custom Designs</h2>
          <p className="ccd-subheading">
            Inspect customer-created front &amp; back T-shirt artwork, print specs, and order links.
          </p>
        </div>
        <div className="ccd-top-actions">
          <span className={`ccd-storage-pill ${storageMode === 'supabase' ? 'is-live' : 'is-fallback'}`}>
            <Database size={13} />
            {storageMode === 'supabase' ? 'Supabase Live' : 'Local Fallback (Run SQL)'}
          </span>
          <Button size="sm" variant="outline" leftIcon={<RefreshCw size={14} />} onClick={loadDesigns}>
            Refresh
          </Button>
        </div>
      </div>

      {schemaMissing && (
        <div className="ccd-schema-banner" role="status">
          <AlertTriangle size={16} />
          <div>
            <strong>Supabase table `public.customer_custom_designs` not found yet.</strong> Run{' '}
            <code>docs/customer_custom_designs_schema.sql</code> in Supabase Dashboard → SQL Editor
            for full Supabase PostgreSQL &amp; Storage persistence.
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="ccd-filters-bar">
        <div className="ccd-search-box">
          <Search size={15} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by customer name, email, design ID, or order ID..."
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="ccd-select"
          aria-label="Filter by status"
        >
          {STATUS_FILTERS.map((st) => (
            <option key={st} value={st}>
              Status: {st}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="ccd-date-input"
          aria-label="From date"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="ccd-date-input"
          aria-label="To date"
        />
      </div>

      {loading ? (
        <div className="ccd-empty">
          <Loader2 size={24} className="studio-spin" /> Loading customer custom designs...
        </div>
      ) : designs.length === 0 ? (
        <div className="ccd-empty">
          <p>No customer custom designs match your current filters.</p>
        </div>
      ) : (
        <div className="ccd-grid">
          {designs.map((d) => (
            <article key={d.id} className="ccd-card">
              <div className="ccd-card-head">
                <div>
                  <strong className="ccd-design-id">{d.id}</strong>
                  <span className="ccd-date">{formatDateIN(d.createdAt.slice(0, 10))}</span>
                </div>
                <span className={`ccd-status-badge is-${d.status.toLowerCase().replace(/\s+/g, '-')}`}>
                  {d.status}
                </span>
              </div>

              <div className="ccd-previews-row">
                <div className="ccd-preview-box">
                  <span>Front</span>
                  {d.frontPreviewUrl ? (
                    <img src={d.frontPreviewUrl} alt={`${d.id} front`} />
                  ) : (
                    <div className="ccd-no-img">No Preview</div>
                  )}
                </div>
                <div className="ccd-preview-box">
                  <span>Back</span>
                  {d.backPreviewUrl ? (
                    <img src={d.backPreviewUrl} alt={`${d.id} back`} />
                  ) : (
                    <div className="ccd-no-img">No Preview</div>
                  )}
                </div>
              </div>

              <div className="ccd-card-meta">
                <div className="ccd-customer-row">
                  <strong>{d.customerName}</strong>
                  <span>{d.customerEmail || 'Guest'}</span>
                </div>
                <div className="ccd-product-line">
                  {d.customProductName} ·{' '}
                  <span className="ccd-swatch" style={{ backgroundColor: d.colorHex }} />{' '}
                  {d.colorName} ({d.size})
                </div>
                <div className="ccd-price-row">
                  <strong>{formatINR(d.totalPrice)}</strong>
                  {d.orderId && <span className="ccd-order-pill">Order: {d.orderId}</span>}
                </div>
              </div>

              <div className="ccd-card-actions">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<Eye size={13} />}
                  onClick={() => handleOpenDetail(d)}
                >
                  View Design
                </Button>
                {d.frontPreviewUrl && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    leftIcon={<Download size={13} />}
                    onClick={() => triggerAssetDownload(d.frontPreviewUrl, `${d.id}-front.png`)}
                  >
                    Download
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Design Details Modal */}
      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Design Details · ${selected.id}` : 'Design Details'}
      >
        {selected && (
          <div className="ccd-detail-modal">
            <div className="ccd-detail-top">
              <div>
                <span className={`ccd-status-badge is-${selected.status.toLowerCase().replace(/\s+/g, '-')}`}>
                  {selected.status}
                </span>
                {selected.orderId && (
                  <span className="ccd-order-pill" style={{ marginLeft: 8 }}>
                    <Package size={12} /> Linked Order: {selected.orderId}
                  </span>
                )}
              </div>
              <div className="ccd-detail-actions">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={updatingStatus}
                  leftIcon={<ClipboardCheck size={13} />}
                  onClick={() => handleStatusChange('Reviewed')}
                >
                  Mark as Reviewed
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={updatingStatus}
                  leftIcon={<Hammer size={13} />}
                  onClick={() => handleStatusChange('In Production')}
                >
                  Mark as In Production
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={updatingStatus}
                  leftIcon={<CheckCircle2 size={13} />}
                  onClick={() => handleStatusChange('Completed')}
                >
                  Mark as Completed
                </Button>
              </div>
            </div>

            {/* Large Front & Back Previews */}
            <div className="ccd-detail-previews">
              <div className="ccd-detail-preview-card">
                <div className="ccd-detail-preview-head">
                  <strong>Front View</strong>
                  {selected.frontPreviewUrl && (
                    <button
                      type="button"
                      className="ccd-link-btn"
                      onClick={() =>
                        triggerAssetDownload(selected.frontPreviewUrl, `${selected.id}-front.png`)
                      }
                    >
                      <Download size={13} /> Download Front PNG
                    </button>
                  )}
                </div>
                {selected.frontPreviewUrl && (
                  <img src={selected.frontPreviewUrl} alt="Front large preview" />
                )}
              </div>

              <div className="ccd-detail-preview-card">
                <div className="ccd-detail-preview-head">
                  <strong>Back View</strong>
                  {selected.backPreviewUrl && (
                    <button
                      type="button"
                      className="ccd-link-btn"
                      onClick={() =>
                        triggerAssetDownload(selected.backPreviewUrl, `${selected.id}-back.png`)
                      }
                    >
                      <Download size={13} /> Download Back PNG
                    </button>
                  )}
                </div>
                {selected.backPreviewUrl && (
                  <img src={selected.backPreviewUrl} alt="Back large preview" />
                )}
              </div>
            </div>

            {/* Info Grid: Customer, Product & Print Specs, Pricing */}
            <div className="ccd-info-grid">
              <div className="ccd-info-box">
                <h4>Customer &amp; Garment</h4>
                <p><strong>Customer:</strong> {selected.customerName}</p>
                <p><strong>Email:</strong> {selected.customerEmail || 'Guest'}</p>
                <p><strong>Product:</strong> {selected.customProductName}</p>
                <p><strong>Colour &amp; Size:</strong> {selected.colorName} ({selected.size})</p>
              </div>

              <div className="ccd-info-box">
                <h4><Ruler size={13} /> Print Specs &amp; Pricing</h4>
                <p>
                  <strong>Front Max / Design:</strong>{' '}
                  {selected.printSettings?.frontMaxWidthCm ?? 28} ×{' '}
                  {selected.printSettings?.frontMaxHeightCm ?? 26.7} cm (Design:{' '}
                  {selected.printSettings?.frontDesignWidthCm ?? 0} ×{' '}
                  {selected.printSettings?.frontDesignHeightCm ?? 0} cm)
                </p>
                <p>
                  <strong>Back Max / Design:</strong>{' '}
                  {selected.printSettings?.backMaxWidthCm ?? 28} ×{' '}
                  {selected.printSettings?.backMaxHeightCm ?? 26.7} cm (Design:{' '}
                  {selected.printSettings?.backDesignWidthCm ?? 0} ×{' '}
                  {selected.printSettings?.backDesignHeightCm ?? 0} cm)
                </p>
                <p>
                  <strong>Pricing:</strong> Base {formatINR(selected.basePrice)} + Custom{' '}
                  {formatINR(selected.customizationCharge)} ={' '}
                  <strong>{formatINR(selected.totalPrice)}</strong>
                </p>
              </div>
            </div>

            {/* Original Artwork Assets */}
            {selected.assets && selected.assets.length > 0 && (
              <div className="ccd-section">
                <h4><ImageIcon size={14} /> Saved Previews &amp; Original Artwork Assets</h4>
                <div className="ccd-assets-list">
                  {selected.assets.map((asset) => (
                    <div key={asset.id} className="ccd-asset-chip">
                      <span>
                        [{asset.side.toUpperCase()}] {asset.assetType} —{' '}
                        {asset.fileName || asset.elementId}
                      </span>
                      <button
                        type="button"
                        className="ccd-link-btn"
                        onClick={() =>
                          triggerAssetDownload(
                            asset.publicUrl,
                            asset.fileName || `${selected.id}-${asset.elementId}.png`
                          )
                        }
                      >
                        <Download size={12} /> Download
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Complete Element Specifications */}
            <div className="ccd-section">
              <h4>Complete Design Configuration</h4>
              <div className="ccd-table-wrap">
                <table className="ccd-spec-table">
                  <thead>
                    <tr>
                      <th>Side</th>
                      <th>Type</th>
                      <th>Content / File</th>
                      <th>X %</th>
                      <th>Y %</th>
                      <th>W × H %</th>
                      <th>Rotation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...selected.frontElements, ...selected.backElements].map((el) => (
                      <tr key={el.id}>
                        <td>{el.side.toUpperCase()}</td>
                        <td>{el.type}</td>
                        <td>
                          {el.type === 'text'
                            ? `"${el.text}" (${el.color || ''})`
                            : el.type === 'sticker'
                            ? el.stickerLabel || el.stickerId
                            : el.fileName || 'Uploaded image'}
                        </td>
                        <td>{el.x}%</td>
                        <td>{el.y}%</td>
                        <td>
                          {Math.round(el.width)}% × {Math.round(el.height)}%
                        </td>
                        <td>{el.rotation || 0}°</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="ccd-section">
              <label className="ccd-notes-label">
                <span>Production / Admin Notes</span>
                <textarea
                  rows={2}
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Optional print-house instructions..."
                />
              </label>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
