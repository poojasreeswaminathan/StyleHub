import React, { useRef, useState } from 'react';
import { Move, Maximize2, Check } from 'lucide-react';
import { PrintAreaConfig } from '../../types/customProduct';
import './PrintAreaVisualEditor.css';

interface PrintAreaVisualEditorProps {
  side: 'front' | 'back';
  imageUrl: string;
  sizes: string[];
  config: PrintAreaConfig;
  onChange: (next: PrintAreaConfig) => void;
}

const FRONT_POSITIONS = [
  'Center Chest',
  'Upper Left Chest',
  'Upper Right Chest',
  'Full Front',
  'Lower Front',
];

const BACK_POSITIONS = ['Center Back', 'Upper Back', 'Full Back', 'Lower Back'];

const PRINTING_METHODS = [
  'DTG (Direct to Garment)',
  'Screen Print',
  'Vinyl Heat Transfer',
  'Embroidery',
];

const DPI = 300;
const CM_PER_INCH = 2.54;
const toPx = (cm: number) => Math.round((cm / CM_PER_INCH) * DPI);

export const PrintAreaVisualEditor: React.FC<PrintAreaVisualEditorProps> = ({
  side,
  imageUrl,
  sizes,
  config,
  onChange,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const [previewSize, setPreviewSize] = useState<string>(sizes[1] || sizes[0] || 'M');

  const activePositions = side === 'front' ? FRONT_POSITIONS : BACK_POSITIONS;
  const maxWcm = config.maxWidthCmBySize?.[previewSize] ?? 28;
  const aspect = config.widthPct > 0 ? config.heightPct / config.widthPct : 0.95;
  const maxHcm = Number((maxWcm * aspect).toFixed(1));

  const startDrag = (e: React.PointerEvent, mode: 'move' | 'resize') => {
    e.preventDefault();
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;

    const rect = stage.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = {
      leftPct: config.leftPct,
      topPct: config.topPct,
      widthPct: config.widthPct,
      heightPct: config.heightPct,
    };

    const onMove = (me: PointerEvent) => {
      const dxPct = ((me.clientX - startX) / rect.width) * 100;
      const dyPct = ((me.clientY - startY) / rect.height) * 100;

      if (mode === 'move') {
        const leftPct = Math.max(
          5,
          Math.min(95 - orig.widthPct, Math.round((orig.leftPct + dxPct) * 10) / 10)
        );
        const topPct = Math.max(
          5,
          Math.min(95 - orig.heightPct, Math.round((orig.topPct + dyPct) * 10) / 10)
        );
        onChange({ ...config, leftPct, topPct });
      } else {
        const widthPct = Math.max(
          15,
          Math.min(90 - orig.leftPct, Math.round((orig.widthPct + dxPct) * 10) / 10)
        );
        const heightPct = Math.max(
          15,
          Math.min(90 - orig.topPct, Math.round((orig.heightPct + dyPct) * 10) / 10)
        );
        onChange({ ...config, widthPct, heightPct });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const toggleItem = (list: string[], item: string) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

  return (
    <div className="pave-grid">
      {/* Left: Visual Garment Print Area Canvas */}
      <div className="pave-visual-card">
        <div className="pave-visual-head">
          <span className="pave-side-tag">
            {side === 'front' ? 'Front Printable Zone' : 'Back Printable Zone'}
          </span>
          <span className="pave-hint">Drag box to move · Drag corner to resize</span>
        </div>

        <div ref={stageRef} className="pave-stage">
          <img
            src={imageUrl || '/images/mockups/tshirt-front-studio.jpg'}
            alt={`${side} T-shirt base`}
            className="pave-garment-img"
          />

          <div
            className="pave-zone-box"
            style={{
              left: `${config.leftPct}%`,
              top: `${config.topPct}%`,
              width: `${config.widthPct}%`,
              height: `${config.heightPct}%`,
            }}
            onPointerDown={(e) => startDrag(e, 'move')}
          >
            <div className="pave-zone-badge">
              <Move size={11} />
              <span>
                {maxWcm} × {maxHcm} cm ({previewSize})
              </span>
            </div>
            <div className="pave-zone-coords">
              X:{config.leftPct}% Y:{config.topPct}% · {config.widthPct}% × {config.heightPct}%
            </div>
            <button
              type="button"
              className="pave-resize-handle"
              onPointerDown={(e) => startDrag(e, 'resize')}
              aria-label="Resize printable area"
              title="Drag to resize printable area"
            >
              <Maximize2 size={11} />
            </button>
          </div>
        </div>
      </div>

      {/* Right: Numeric Controls, Size Dimensions, Positions & Methods */}
      <div className="pave-controls-card">
        <div className="pave-section">
          <h4>Print Area Position &amp; Size (%)</h4>
          <div className="pave-sliders">
            <label>
              <span>Left Offset ({config.leftPct}%)</span>
              <input
                type="range"
                min={5}
                max={Math.max(5, 95 - config.widthPct)}
                step={0.5}
                value={config.leftPct}
                onChange={(e) => onChange({ ...config, leftPct: Number(e.target.value) })}
              />
            </label>
            <label>
              <span>Top Offset ({config.topPct}%)</span>
              <input
                type="range"
                min={5}
                max={Math.max(5, 95 - config.heightPct)}
                step={0.5}
                value={config.topPct}
                onChange={(e) => onChange({ ...config, topPct: Number(e.target.value) })}
              />
            </label>
            <label>
              <span>Width ({config.widthPct}%)</span>
              <input
                type="range"
                min={15}
                max={Math.max(15, 95 - config.leftPct)}
                step={0.5}
                value={config.widthPct}
                onChange={(e) => onChange({ ...config, widthPct: Number(e.target.value) })}
              />
            </label>
            <label>
              <span>Height ({config.heightPct}%)</span>
              <input
                type="range"
                min={15}
                max={Math.max(15, 95 - config.topPct)}
                step={0.5}
                value={config.heightPct}
                onChange={(e) => onChange({ ...config, heightPct: Number(e.target.value) })}
              />
            </label>
          </div>
        </div>

        <div className="pave-section">
          <div className="pave-section-head">
            <h4>Max Print Dimensions by Size (300 DPI)</h4>
            <select
              value={previewSize}
              onChange={(e) => setPreviewSize(e.target.value)}
              className="pave-size-select"
              aria-label="Preview size"
            >
              {sizes.map((s) => (
                <option key={s} value={s}>
                  Preview: {s}
                </option>
              ))}
            </select>
          </div>
          <div className="pave-size-grid">
            {sizes.map((s) => {
              const wCm = config.maxWidthCmBySize?.[s] ?? 28;
              const hCm = Number((wCm * aspect).toFixed(1));
              return (
                <div key={s} className="pave-size-row">
                  <span className="pave-size-chip">{s}</span>
                  <input
                    type="number"
                    min={10}
                    max={50}
                    step={0.5}
                    value={wCm}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        maxWidthCmBySize: {
                          ...config.maxWidthCmBySize,
                          [s]: Math.max(10, Math.min(50, Number(e.target.value) || 28)),
                        },
                      })
                    }
                    aria-label={`${s} max width cm`}
                  />
                  <span className="pave-dim-readout">
                    cm wide × {hCm} cm · {toPx(wCm)} × {toPx(hCm)} px
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pave-section">
          <h4>Allowed Print Positions</h4>
          <div className="pave-check-pills">
            {activePositions.map((pos) => {
              const active = config.allowedPositions.includes(pos);
              return (
                <button
                  key={pos}
                  type="button"
                  className={`pave-pill-btn ${active ? 'is-active' : ''}`}
                  onClick={() =>
                    onChange({
                      ...config,
                      allowedPositions: toggleItem(config.allowedPositions, pos),
                    })
                  }
                >
                  {active && <Check size={12} />} {pos}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pave-section">
          <h4>Supported Printing Methods</h4>
          <div className="pave-check-pills">
            {PRINTING_METHODS.map((method) => {
              const active = config.printingMethods.includes(method);
              return (
                <button
                  key={method}
                  type="button"
                  className={`pave-pill-btn ${active ? 'is-active' : ''}`}
                  onClick={() =>
                    onChange({
                      ...config,
                      printingMethods: toggleItem(config.printingMethods, method),
                    })
                  }
                >
                  {active && <Check size={12} />} {method}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
