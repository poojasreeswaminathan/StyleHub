import React from 'react';
import { Pencil, ShoppingBag, CheckCircle2, Loader2, AlertCircle, Download } from 'lucide-react';
import { CustomDesignElement } from '../../types';
import { TShirtColorOption } from '../../data/customTshirt';
import { formatINR } from '../../utils/formatters';
import { Button } from '../common/Button';
import './FinalStaticPreview.css';

interface FinalStaticPreviewProps {
  color: TShirtColorOption;
  size: string;
  quantity: number;
  frontElements: CustomDesignElement[];
  backElements: CustomDesignElement[];
  frontPreviewUrl: string;
  backPreviewUrl: string;
  summary: string;
  priceBreakdown: {
    basePrice: number;
    frontCharge: number;
    backCharge: number;
    uploadCount: number;
    uploadCharge: number;
    unitPrice: number;
    unitMrp: number;
    totalPrice: number;
  };
  formError: string;
  isAdding: boolean;
  isDownloadingFull?: boolean;
  onDownloadFullTShirt?: () => void;
  onEditDesign: () => void;
  onAddToBag: () => void;
}

export const FinalStaticPreview: React.FC<FinalStaticPreviewProps> = ({
  color,
  size,
  quantity,
  frontElements,
  backElements,
  frontPreviewUrl,
  backPreviewUrl,
  summary,
  priceBreakdown,
  formError,
  isAdding,
  isDownloadingFull,
  onDownloadFullTShirt,
  onEditDesign,
  onAddToBag,
}) => {
  return (
    <section className="final-preview-shell" aria-label="Final Static T-Shirt Preview">
      <div className="final-preview-header">
        <div>
          <span className="final-preview-badge">
            <CheckCircle2 size={14} /> Final Static Product Preview
          </span>
          <h2 className="final-preview-title">Review Your Custom {color.name} T-Shirt</h2>
          <p className="final-preview-subtitle">
            Static Front &amp; Back product mockups showing your exact print placement, colors,
            uploaded graphics, and typography before adding to your bag.
          </p>
        </div>

        <div className="final-preview-top-actions">
          <Button
            type="button"
            variant="outline"
            size="md"
            leftIcon={<Pencil size={15} />}
            onClick={onEditDesign}
          >
            Edit Design
          </Button>
          {onDownloadFullTShirt && (
            <Button
              type="button"
              variant="outline"
              size="md"
              disabled={isDownloadingFull}
              leftIcon={
                isDownloadingFull ? <Loader2 size={15} className="studio-spin" /> : <Download size={15} />
              }
              onClick={onDownloadFullTShirt}
            >
              {isDownloadingFull ? 'Preparing PNG...' : 'Download Full T-Shirt'}
            </Button>
          )}
          <Button
            type="button"
            size="md"
            disabled={isAdding}
            leftIcon={
              isAdding ? <Loader2 size={16} className="studio-spin" /> : <ShoppingBag size={16} />
            }
            onClick={onAddToBag}
          >
            {isAdding ? 'Adding to Bag...' : 'Add to Bag'}
          </Button>
        </div>
      </div>

      {/* Side-by-Side Static Front & Back Previews (No animation or rotation) */}
      <div className="final-preview-mockups">
        <article className="final-mockup-card">
          <div className="final-mockup-card-head">
            <span className="final-mockup-side-label">Front View</span>
            <span className="final-mockup-count">
              {frontElements.length > 0
                ? `${frontElements.length} design element${frontElements.length > 1 ? 's' : ''}`
                : 'Plain Front'}
            </span>
          </div>
          <div className="final-mockup-frame">
            <img
              src={frontPreviewUrl}
              alt={`Final static Front View of custom ${color.name} T-shirt`}
              className="final-mockup-img"
              draggable={false}
            />
          </div>
        </article>

        <article className="final-mockup-card">
          <div className="final-mockup-card-head">
            <span className="final-mockup-side-label">Back View</span>
            <span className="final-mockup-count">
              {backElements.length > 0
                ? `${backElements.length} design element${backElements.length > 1 ? 's' : ''}`
                : 'Plain Back'}
            </span>
          </div>
          <div className="final-mockup-frame">
            <img
              src={backPreviewUrl}
              alt={`Final static Back View of custom ${color.name} T-shirt`}
              className="final-mockup-img"
              draggable={false}
            />
          </div>
        </article>
      </div>

      {/* Final Order & Design Summary Footer */}
      <div className="final-preview-summary-card">
        <div className="final-summary-specs">
          <div className="final-spec-item">
            <span className="final-spec-label">Garment</span>
            <span className="final-spec-value">
              <span
                className="final-spec-swatch"
                style={{
                  backgroundColor: color.hex,
                  borderColor: color.isLight ? '#cbd5e1' : 'transparent',
                }}
              />
              {color.name} · 240 GSM Combed Cotton
            </span>
          </div>
          <div className="final-spec-item">
            <span className="final-spec-label">Size &amp; Quantity</span>
            <span className="final-spec-value">
              Size {size} · Qty {quantity}
            </span>
          </div>
          <div className="final-spec-item final-spec-wide">
            <span className="final-spec-label">Print Summary</span>
            <span className="final-spec-value">{summary || 'Custom Printed T-Shirt'}</span>
          </div>
        </div>

        <div className="final-summary-checkout">
          <div className="final-price-block tabular-nums">
            <div className="final-price-label">
              Total ({quantity} {quantity === 1 ? 'tee' : 'tees'})
            </div>
            <div className="final-price-amount">
              {formatINR(priceBreakdown.totalPrice)}
              <span className="final-price-unit">
                ({formatINR(priceBreakdown.unitPrice)} / tee)
              </span>
            </div>
          </div>

          {formError && (
            <p className="studio-inline-error" role="alert" style={{ marginTop: 0 }}>
              <AlertCircle size={15} /> {formError}
            </p>
          )}

          <div className="final-summary-buttons">
            <Button
              type="button"
              variant="outline"
              size="lg"
              leftIcon={<Pencil size={16} />}
              onClick={onEditDesign}
            >
              Edit Design
            </Button>
            <Button
              type="button"
              size="lg"
              disabled={isAdding}
              leftIcon={
                isAdding ? <Loader2 size={18} className="studio-spin" /> : <ShoppingBag size={18} />
              }
              onClick={onAddToBag}
            >
              {isAdding ? 'Adding to Bag...' : 'Add to Bag'}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
};
