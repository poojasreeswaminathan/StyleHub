import React, { useRef, useState } from 'react';
import { CustomDesignElement } from '../../types';
import { buildStickerDataUrl, TShirtColorOption } from '../../data/customTshirt';
import {
  calculateElementMeasurement,
  getRecommendedPrintArea,
} from '../../utils/exportCustomDesignPng';
import './PrintAreaPad.css';

interface PrintAreaPadProps {
  color: TShirtColorOption;
  side: 'front' | 'back';
  size: string;
  maxWidthCmBySize?: Record<string, number>;
  elements: CustomDesignElement[];
  selectedId: string | null;
  withinPrintArea?: boolean;
  imageAspectMap?: Record<string, number>;
  onSelect: (id: string | null) => void;
  onUpdateElement: (id: string, patch: Partial<CustomDesignElement>) => void;
  onCommitHistory: () => void;
}

export const PrintAreaPad: React.FC<PrintAreaPadProps> = ({
  color,
  side,
  size,
  maxWidthCmBySize,
  elements,
  selectedId,
  withinPrintArea = true,
  imageAspectMap,
  onSelect,
  onUpdateElement,
  onCommitHistory,
}) => {
  const padRef = useRef<HTMLDivElement>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const maxSpec = getRecommendedPrintArea(size, maxWidthCmBySize);
  const activeEl = elements.find((el) => el.id === selectedId) ?? null;
  const isCenteredX = activeEl ? Math.abs(activeEl.x - 50) <= 2 : false;
  const isCenteredY = activeEl ? Math.abs(activeEl.y - 50) <= 2 : false;

  const handlePointerDown = (e: React.PointerEvent, el: CustomDesignElement) => {
    e.stopPropagation();
    onSelect(el.id);
    setDraggingId(el.id);
    const pad = padRef.current;
    if (!pad) return;

    const rect = pad.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const originX = el.x;
    const originY = el.y;
    let moved = false;

    const onMove = (moveEvent: PointerEvent) => {
      const dxPct = ((moveEvent.clientX - startX) / rect.width) * 100;
      const dyPct = ((moveEvent.clientY - startY) / rect.height) * 100;
      if (Math.abs(dxPct) > 0.3 || Math.abs(dyPct) > 0.3) moved = true;
      onUpdateElement(el.id, {
        x: Math.max(8, Math.min(92, Math.round((originX + dxPct) * 10) / 10)),
        y: Math.max(8, Math.min(92, Math.round((originY + dyPct) * 10) / 10)),
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setDraggingId(null);
      if (moved) onCommitHistory();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="printpad-wrap">
      <div className="printpad-head">
        <span className="studio-mini-label">
          Drag to Position ({side === 'front' ? 'Front' : 'Back'} Print Area)
        </span>
        <span className="printpad-tip">Live synced to 3D</span>
      </div>

      {/* Ruler + Print Area Grid */}
      <div className="printpad-ruler-shell">
        <div className="printpad-ruler-corner" title="Printable area rulers (cm)">
          cm
        </div>
        <div className="printpad-ruler-top tabular-nums" aria-hidden="true">
          <span>0</span>
          <span>{(maxSpec.maxWidthCm * 0.25).toFixed(0)}</span>
          <span>{(maxSpec.maxWidthCm * 0.5).toFixed(0)}</span>
          <span>{(maxSpec.maxWidthCm * 0.75).toFixed(0)}</span>
          <span>{maxSpec.maxWidthCm}</span>
        </div>
        <div className="printpad-ruler-left tabular-nums" aria-hidden="true">
          <span>0</span>
          <span>{(maxSpec.maxHeightCm * 0.5).toFixed(0)}</span>
          <span>{maxSpec.maxHeightCm}</span>
        </div>

        <div
          ref={padRef}
          className={`printpad-canvas ${!withinPrintArea ? 'is-overflow' : ''}`}
          style={{ backgroundColor: color.hex }}
          onClick={() => onSelect(null)}
        >
          <div
            className={`printpad-crosshair-v ${isCenteredX ? 'is-snapped' : ''}`}
          />
          <div
            className={`printpad-crosshair-h ${isCenteredY ? 'is-snapped' : ''}`}
          />

          {/* Live Drag Guide Lines following the active element */}
          {draggingId && activeEl && (
            <>
              <div
                className="printpad-drag-guide-v"
                style={{ left: `${activeEl.x}%` }}
              />
              <div
                className="printpad-drag-guide-h"
                style={{ top: `${activeEl.y}%` }}
              />
            </>
          )}

          {elements.length === 0 && (
            <div
              className="printpad-empty"
              style={{ color: color.isLight ? 'rgba(26,29,36,0.5)' : 'rgba(255,255,255,0.65)' }}
            >
              Add text, upload an image, or pick a sticker from the left panel
            </div>
          )}

          {elements.map((el) => {
            const isSelected = el.id === selectedId;
            const metrics = isSelected
              ? calculateElementMeasurement(el, size, imageAspectMap)
              : null;
            return (
              <div
                key={el.id}
                className={`printpad-el ${isSelected ? 'is-selected' : ''}`}
                style={{
                  left: `${el.x}%`,
                  top: `${el.y}%`,
                  width: `${el.width}%`,
                  transform: `translate(-50%, -50%) rotate(${el.rotation || 0}deg)`,
                }}
                onPointerDown={(e) => handlePointerDown(e, el)}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(el.id);
                }}
              >
                {isSelected && metrics && (
                  <span className="printpad-el-dim-pill tabular-nums">
                    {metrics.widthCm} × {metrics.heightCm} cm
                  </span>
                )}
                {el.type === 'text' && (
                  <div
                    className="printpad-text"
                    style={{
                      fontFamily: el.fontFamily,
                      fontSize: `${Math.max(10, Math.round((el.fontSize || 24) * 0.52))}px`,
                      color: el.color || color.defaultTextColor,
                      fontWeight: el.fontWeight || '800',
                      fontStyle: el.fontStyle || 'normal',
                    }}
                  >
                    {el.text}
                  </div>
                )}
                {el.type === 'image' && el.src && (
                  <img src={el.src} alt={el.fileName || 'Custom upload'} draggable={false} />
                )}
                {el.type === 'sticker' && el.stickerId && (
                  <img
                    src={buildStickerDataUrl(el.stickerId, el.color)}
                    alt={el.stickerLabel || 'Sticker'}
                    draggable={false}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
