import React, { useCallback, useRef } from 'react';
import { Move, Trash2, Maximize2 } from 'lucide-react';
import { CustomDesignElement } from '../../types';
import { buildStickerDataUrl, TShirtColorOption } from '../../data/customTshirt';
import { PRINT_AREA_PCT, TSHIRT_BODY_PATH } from '../../utils/renderCustomTeePreview';
import './TShirtMockup.css';

interface TShirtMockupProps {
  color: TShirtColorOption;
  side: 'front' | 'back';
  elements: CustomDesignElement[];
  selectedId: string | null;
  showPrintGuide: boolean;
  onSelect: (id: string | null) => void;
  onUpdateElement: (id: string, patch: Partial<CustomDesignElement>) => void;
  onDeleteElement: (id: string) => void;
}

type InteractionState =
  | {
      mode: 'drag';
      id: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      rect: DOMRect;
    }
  | {
      mode: 'resize';
      id: string;
      startX: number;
      origWidth: number;
      origFontSize: number;
      type: CustomDesignElement['type'];
      rect: DOMRect;
    };

export const TShirtMockup: React.FC<TShirtMockupProps> = ({
  color,
  side,
  elements,
  selectedId,
  showPrintGuide,
  onSelect,
  onUpdateElement,
  onDeleteElement,
}) => {
  const printAreaRef = useRef<HTMLDivElement>(null);
  const interactionRef = useRef<InteractionState | null>(null);

  const startDrag = useCallback(
    (e: React.PointerEvent, el: CustomDesignElement) => {
      e.stopPropagation();
      const area = printAreaRef.current;
      if (!area) return;
      onSelect(el.id);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      interactionRef.current = {
        mode: 'drag',
        id: el.id,
        startX: e.clientX,
        startY: e.clientY,
        origX: el.x,
        origY: el.y,
        rect: area.getBoundingClientRect(),
      };
    },
    [onSelect]
  );

  const startResize = useCallback(
    (e: React.PointerEvent, el: CustomDesignElement) => {
      e.stopPropagation();
      const area = printAreaRef.current;
      if (!area) return;
      onSelect(el.id);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      interactionRef.current = {
        mode: 'resize',
        id: el.id,
        startX: e.clientX,
        origWidth: el.width,
        origFontSize: el.fontSize || 24,
        type: el.type,
        rect: area.getBoundingClientRect(),
      };
    },
    [onSelect]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      const state = interactionRef.current;
      if (!state) return;

      if (state.mode === 'drag') {
        const dxPct = ((e.clientX - state.startX) / state.rect.width) * 100;
        const dyPct = ((e.clientY - state.startY) / state.rect.height) * 100;
        const nextX = Math.max(8, Math.min(92, state.origX + dxPct));
        const nextY = Math.max(8, Math.min(92, state.origY + dyPct));
        onUpdateElement(state.id, { x: nextX, y: nextY });
      } else {
        const dxPct = ((e.clientX - state.startX) / state.rect.width) * 100;
        const nextWidth = Math.max(16, Math.min(95, state.origWidth + dxPct * 1.4));
        if (state.type === 'text') {
          const scaleRatio = nextWidth / Math.max(16, state.origWidth);
          const nextFontSize = Math.max(12, Math.min(56, Math.round(state.origFontSize * scaleRatio)));
          onUpdateElement(state.id, { width: nextWidth, fontSize: nextFontSize });
        } else {
          onUpdateElement(state.id, { width: nextWidth });
        }
      }
    },
    [onUpdateElement]
  );

  const endInteraction = useCallback(() => {
    interactionRef.current = null;
  }, []);

  const isFront = side === 'front';
  const collarInner = isFront
    ? 'M145 48 C164 82 256 82 275 48'
    : 'M145 48 C164 62 256 62 275 48';
  const collarOuter = isFront
    ? 'M135 50 C158 94 262 94 285 50'
    : 'M136 50 C158 72 262 72 284 50';

  const gradId = `tee-body-${color.id}-${side}`;
  const shadowId = `tee-soft-${color.id}-${side}`;
  const labelColor = color.isLight ? 'rgba(26,29,36,0.5)' : 'rgba(255,255,255,0.6)';

  return (
    <div
      className="tee-mockup-stage"
      onClick={() => onSelect(null)}
      onPointerMove={handlePointerMove}
      onPointerUp={endInteraction}
      onPointerCancel={endInteraction}
    >
      <div className="tee-mockup-frame">
        {/* Realistic SVG Blank T-Shirt */}
        <svg
          className="tee-mockup-svg"
          viewBox="0 0 420 500"
          role="img"
          aria-label={`Blank ${color.name} T-shirt ${side} preview`}
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={color.shade} />
              <stop offset="18%" stopColor={color.hex} />
              <stop offset="50%" stopColor={color.highlight} />
              <stop offset="82%" stopColor={color.hex} />
              <stop offset="100%" stopColor={color.shade} />
            </linearGradient>
            <radialGradient id={shadowId} cx="50%" cy="32%" r="65%">
              <stop offset="0%" stopColor="rgba(255,255,255,0.16)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0.08)" />
            </radialGradient>
            <filter id="teeDropShadow" x="-10%" y="-6%" width="120%" height="118%">
              <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#1a1d24" floodOpacity="0.12" />
            </filter>
          </defs>

          {/* Main T-shirt body */}
          <path
            d={TSHIRT_BODY_PATH}
            fill={`url(#${gradId})`}
            stroke={color.stroke}
            strokeWidth="1.8"
            filter="url(#teeDropShadow)"
          />

          {/* Subtle volume sheen */}
          <path d={TSHIRT_BODY_PATH} fill={`url(#${shadowId})`} pointerEvents="none" />

          {/* Subtle side fabric crease hints */}
          <path
            d="M126 175 C132 230 124 310 128 430"
            fill="none"
            stroke={color.stroke}
            strokeWidth="1.2"
            opacity="0.22"
          />
          <path
            d="M294 175 C288 230 296 310 292 430"
            fill="none"
            stroke={color.stroke}
            strokeWidth="1.2"
            opacity="0.22"
          />

          {/* Sleeve seam stitching */}
          <path
            d="M108 58 C100 105 100 140 106 172"
            fill="none"
            stroke={color.stroke}
            strokeWidth="1.2"
            strokeDasharray="3 3"
            opacity="0.55"
          />
          <path
            d="M312 58 C320 105 320 140 314 172"
            fill="none"
            stroke={color.stroke}
            strokeWidth="1.2"
            strokeDasharray="3 3"
            opacity="0.55"
          />

          {/* Sleeve cuffs stitching */}
          <line x1="21" y1="163" x2="77" y2="200" stroke={color.stroke} strokeWidth="1" strokeDasharray="3 3" opacity="0.55" />
          <line x1="399" y1="163" x2="343" y2="200" stroke={color.stroke} strokeWidth="1" strokeDasharray="3 3" opacity="0.55" />

          {/* Bottom hem stitching */}
          <line x1="108" y1="446" x2="312" y2="446" stroke={color.stroke} strokeWidth="1" strokeDasharray="3 3" opacity="0.55" />

          {/* Ribbed collar */}
          <path d={collarOuter} fill="none" stroke={color.stroke} strokeWidth="1.8" opacity="0.8" />
          <path d={collarInner} fill={color.shade} stroke={color.stroke} strokeWidth="1.4" opacity="0.85" />

          {/* Woven interior neck tag on front view */}
          {isFront && (
            <g opacity="0.72">
              <rect x="190" y="69" width="40" height="10" rx="2" fill={color.isLight ? '#f1f3f6' : '#0f1116'} stroke={color.stroke} strokeWidth="0.6" />
              <text
                x="210"
                y="76"
                textAnchor="middle"
                fontSize="5.2"
                fontWeight="800"
                letterSpacing="0.8"
                fill={labelColor}
                fontFamily="Inter, Arial, sans-serif"
              >
                STYLEHUB
              </text>
            </g>
          )}
        </svg>

        {/* Interactive Printable Area Overlay */}
        <div
          ref={printAreaRef}
          className={`tee-print-area ${showPrintGuide ? 'show-guide' : ''}`}
          style={{
            left: `${PRINT_AREA_PCT.left}%`,
            top: `${PRINT_AREA_PCT.top}%`,
            width: `${PRINT_AREA_PCT.width}%`,
            height: `${PRINT_AREA_PCT.height}%`,
          }}
        >
          {showPrintGuide && (
            <span className="tee-print-label">
              {isFront ? 'Front Print Area' : 'Back Print Area'}
            </span>
          )}

          {elements.length === 0 && (
            <div className="tee-empty-hint">
              <span>Add text, a sticker, or upload your logo to start designing</span>
            </div>
          )}

          {elements.map((el) => {
            const isSelected = el.id === selectedId;
            return (
              <div
                key={el.id}
                className={`tee-element ${isSelected ? 'is-selected' : ''}`}
                style={{
                  left: `${el.x}%`,
                  top: `${el.y}%`,
                  width: `${el.width}%`,
                  transform: `translate(-50%, -50%) rotate(${el.rotation || 0}deg)`,
                }}
                onPointerDown={(e) => startDrag(e, el)}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(el.id);
                }}
              >
                {el.type === 'text' && (
                  <div
                    className="tee-element-text"
                    style={{
                      fontFamily: el.fontFamily,
                      fontSize: `${el.fontSize || 24}px`,
                      color: el.color || color.defaultTextColor,
                      fontWeight: el.fontWeight || '800',
                      fontStyle: el.fontStyle || 'normal',
                    }}
                  >
                    {el.text || 'Your Text'}
                  </div>
                )}

                {el.type === 'image' && el.src && (
                  <img
                    src={el.src}
                    alt={el.fileName || 'Custom upload'}
                    className="tee-element-img"
                    draggable={false}
                  />
                )}

                {el.type === 'sticker' && el.stickerId && (
                  <img
                    src={buildStickerDataUrl(el.stickerId, el.color)}
                    alt={el.stickerLabel || 'Sticker'}
                    className="tee-element-img"
                    draggable={false}
                  />
                )}

                {isSelected && (
                  <>
                    <span className="tee-el-badge-drag" title="Drag to reposition">
                      <Move size={11} />
                    </span>
                    <button
                      type="button"
                      className="tee-el-btn-delete"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteElement(el.id);
                      }}
                      aria-label="Delete element"
                      title="Delete"
                    >
                      <Trash2 size={11} />
                    </button>
                    <button
                      type="button"
                      className="tee-el-btn-resize"
                      onPointerDown={(e) => startResize(e, el)}
                      onClick={(e) => e.stopPropagation()}
                      aria-label="Resize element"
                      title="Drag to resize"
                    >
                      <Maximize2 size={11} />
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Tiny indicator pill */}
      <div className="tee-stage-caption">
        <span
          className="tee-caption-dot"
          style={{
            backgroundColor: color.hex,
            borderColor: color.isLight ? '#cbd5e1' : 'rgba(255,255,255,0.2)',
          }}
        />
        <span>
          <strong>{color.name}</strong> · {isFront ? 'Front View' : 'Back View'} · Drag to move, corner handle to resize
        </span>
      </div>
    </div>
  );
};
