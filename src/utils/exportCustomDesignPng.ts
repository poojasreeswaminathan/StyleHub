import { CustomDesignElement } from '../types';
import { buildStickerSvgMarkup } from '../data/customTshirt';

export interface PrintAreaSpec {
  size: string;
  maxWidthCm: number;
  maxHeightCm: number;
  maxWidthPx: number;
  maxHeightPx: number;
}

export interface DesignDimensionMetrics {
  hasElements: boolean;
  widthCm: number;
  heightCm: number;
  widthPx: number;
  heightPx: number;
  areaUsagePct: number;
  marginTopCm: number;
  marginBottomCm: number;
  marginLeftCm: number;
  marginRightCm: number;
  maxSpec: PrintAreaSpec;
  withinPrintArea: boolean;
}

export interface ElementMeasurement {
  id: string;
  label: string;
  typeLabel: 'Text' | 'Image' | 'Sticker';
  side: 'front' | 'back';
  xPct: number;
  yPct: number;
  xCm: number;
  yCm: number;
  widthCm: number;
  heightCm: number;
  widthPx: number;
  heightPx: number;
  rotationDeg: number;
  areaUsagePct: number;
  leftEdgeCm: number;
  rightEdgeCm: number;
  topEdgeCm: number;
  bottomEdgeCm: number;
  placementDescription: string;
  withinPrintArea: boolean;
  maxSpec: PrintAreaSpec;
}

/**
 * Print area aspect ratio matches FRONT_PRINT_RECT / BACK_PRINT_RECT (416 x 397).
 */
const PRINT_ASPECT = 397 / 416;
const ESTIMATED_DPI = 300;
const CM_PER_INCH = 2.54;

const SIZE_WIDTH_CM: Record<string, number> = {
  S: 26.0,
  M: 28.0,
  L: 30.0,
  XL: 32.0,
  XXL: 34.0,
};

function cmToPx(cm: number): number {
  return Math.round((cm / CM_PER_INCH) * ESTIMATED_DPI);
}

/**
 * Returns the recommended maximum printable dimensions (in cm and 300-DPI px)
 * for a given T-shirt size without distorting the print-area aspect ratio.
 */
export function getRecommendedPrintArea(
  size: string,
  customMaxWidthCmBySize?: Record<string, number>
): PrintAreaSpec {
  const maxWidthCm =
    customMaxWidthCmBySize?.[size] ?? SIZE_WIDTH_CM[size] ?? SIZE_WIDTH_CM.M;
  const maxHeightCm = Number((maxWidthCm * PRINT_ASPECT).toFixed(1));
  return {
    size,
    maxWidthCm,
    maxHeightCm,
    maxWidthPx: cmToPx(maxWidthCm),
    maxHeightPx: cmToPx(maxHeightCm),
  };
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [text];
}

function getElementBoundsPct(
  el: CustomDesignElement,
  imageAspectMap?: Record<string, number>
) {
  const wPct = Math.max(8, Math.min(95, el.width));
  let hPct: number;

  if (el.type === 'text') {
    const textLen = Math.max(1, (el.text || '').trim().length);
    const fontPx = el.fontSize || 26;
    const estCharsPerLine = Math.max(4, Math.floor((wPct * 2.2) / (fontPx * 0.14)));
    const lines = Math.max(1, Math.ceil(textLen / estCharsPerLine));
    hPct = Math.min(80, lines * (fontPx * 0.55));
  } else if (el.type === 'image') {
    const aspect = imageAspectMap?.[el.id] ?? 1;
    hPct = Math.min(95, (wPct * aspect) / PRINT_ASPECT);
  } else {
    hPct = wPct / PRINT_ASPECT;
  }

  const rad = ((el.rotation || 0) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const rotW = wPct * cos + hPct * sin;
  const rotH = wPct * sin + hPct * cos;

  return {
    minX: el.x - rotW / 2,
    maxX: el.x + rotW / 2,
    minY: el.y - rotH / 2,
    maxY: el.y + rotH / 2,
    rotW,
    rotH,
  };
}

function getPlacementDescription(side: 'front' | 'back', xPct: number, yPct: number): string {
  const vPos = yPct < 36 ? 'Upper' : yPct > 64 ? 'Lower' : 'Middle';
  const hPos = xPct < 38 ? 'Left' : xPct > 62 ? 'Right' : 'Center';
  const zone = side === 'front' ? 'Chest' : 'Back';
  if (vPos === 'Middle' && hPos === 'Center') return `Center ${zone}`;
  if (hPos === 'Center') return `${vPos} ${zone}`;
  if (vPos === 'Middle') return `${hPos} ${zone}`;
  return `${vPos} ${hPos} ${zone}`;
}

/**
 * Computes live position, dimensions (cm & 300-DPI px), edge distances, rotation,
 * print-area usage %, and human-readable placement description for a single element.
 */
export function calculateElementMeasurement(
  el: CustomDesignElement,
  size: string,
  imageAspectMap?: Record<string, number>,
  customMaxWidthCmBySize?: Record<string, number>
): ElementMeasurement {
  const maxSpec = getRecommendedPrintArea(size, customMaxWidthCmBySize);
  const b = getElementBoundsPct(el, imageAspectMap);

  const clampedMinX = Math.max(0, b.minX);
  const clampedMaxX = Math.min(100, b.maxX);
  const clampedMinY = Math.max(0, b.minY);
  const clampedMaxY = Math.min(100, b.maxY);

  const widthCm = Number(((b.rotW / 100) * maxSpec.maxWidthCm).toFixed(1));
  const heightCm = Number(((b.rotH / 100) * maxSpec.maxHeightCm).toFixed(1));
  const areaUsagePct = Math.min(
    100,
    Math.max(1, Math.round(((b.rotW * b.rotH) / 10000) * 100))
  );

  const typeLabel: ElementMeasurement['typeLabel'] =
    el.type === 'text' ? 'Text' : el.type === 'image' ? 'Image' : 'Sticker';
  const label =
    el.type === 'text'
      ? (el.text || 'Custom Text').trim()
      : el.type === 'sticker'
        ? el.stickerLabel || 'Sticker'
        : el.fileName || 'Uploaded Image';

  return {
    id: el.id,
    label,
    typeLabel,
    side: el.side,
    xPct: Number(el.x.toFixed(1)),
    yPct: Number(el.y.toFixed(1)),
    xCm: Number(((el.x / 100) * maxSpec.maxWidthCm).toFixed(1)),
    yCm: Number(((el.y / 100) * maxSpec.maxHeightCm).toFixed(1)),
    widthCm,
    heightCm,
    widthPx: cmToPx(widthCm),
    heightPx: cmToPx(heightCm),
    rotationDeg: Math.round(el.rotation || 0),
    areaUsagePct,
    leftEdgeCm: Number(((clampedMinX / 100) * maxSpec.maxWidthCm).toFixed(1)),
    rightEdgeCm: Number((((100 - clampedMaxX) / 100) * maxSpec.maxWidthCm).toFixed(1)),
    topEdgeCm: Number(((clampedMinY / 100) * maxSpec.maxHeightCm).toFixed(1)),
    bottomEdgeCm: Number((((100 - clampedMaxY) / 100) * maxSpec.maxHeightCm).toFixed(1)),
    placementDescription: getPlacementDescription(el.side, el.x, el.y),
    withinPrintArea: b.minX >= 0 && b.maxX <= 100 && b.minY >= 0 && b.maxY <= 100,
    maxSpec,
  };
}

/**
 * Computes the bounding box of all design elements on a side in print-area percentages (0-100),
 * then converts to estimated physical cm and 300-DPI pixel dimensions for the selected T-shirt size.
 */
export function calculateDesignDimensions(
  elements: CustomDesignElement[],
  size: string,
  imageAspectMap?: Record<string, number>,
  customMaxWidthCmBySize?: Record<string, number>
): DesignDimensionMetrics {
  const maxSpec = getRecommendedPrintArea(size, customMaxWidthCmBySize);

  if (elements.length === 0) {
    return {
      hasElements: false,
      widthCm: 0,
      heightCm: 0,
      widthPx: 0,
      heightPx: 0,
      areaUsagePct: 0,
      marginTopCm: 0,
      marginBottomCm: 0,
      marginLeftCm: 0,
      marginRightCm: 0,
      maxSpec,
      withinPrintArea: true,
    };
  }

  let minX = 100;
  let maxX = 0;
  let minY = 100;
  let maxY = 0;

  for (const el of elements) {
    const b = getElementBoundsPct(el, imageAspectMap);
    minX = Math.min(minX, b.minX);
    maxX = Math.max(maxX, b.maxX);
    minY = Math.min(minY, b.minY);
    maxY = Math.max(maxY, b.maxY);
  }

  const clampedMinX = Math.max(0, minX);
  const clampedMaxX = Math.min(100, maxX);
  const clampedMinY = Math.max(0, minY);
  const clampedMaxY = Math.min(100, maxY);

  const usedWPct = Math.max(1, clampedMaxX - clampedMinX);
  const usedHPct = Math.max(1, clampedMaxY - clampedMinY);

  const widthCm = Number(((usedWPct / 100) * maxSpec.maxWidthCm).toFixed(1));
  const heightCm = Number(((usedHPct / 100) * maxSpec.maxHeightCm).toFixed(1));
  const areaUsagePct = Math.min(
    100,
    Math.max(1, Math.round(((usedWPct * usedHPct) / 10000) * 100))
  );

  const marginLeftCm = Number(((clampedMinX / 100) * maxSpec.maxWidthCm).toFixed(1));
  const marginRightCm = Number((((100 - clampedMaxX) / 100) * maxSpec.maxWidthCm).toFixed(1));
  const marginTopCm = Number(((clampedMinY / 100) * maxSpec.maxHeightCm).toFixed(1));
  const marginBottomCm = Number((((100 - clampedMaxY) / 100) * maxSpec.maxHeightCm).toFixed(1));

  const withinPrintArea = minX >= 0 && maxX <= 100 && minY >= 0 && maxY <= 100;

  return {
    hasElements: true,
    widthCm,
    heightCm,
    widthPx: cmToPx(widthCm),
    heightPx: cmToPx(heightCm),
    areaUsagePct,
    marginTopCm,
    marginBottomCm,
    marginLeftCm,
    marginRightCm,
    maxSpec,
    withinPrintArea,
  };
}

function loadImageForExport(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') {
          await img.decode();
        }
      } catch {
        // Proceed if decode rejects after onload
      }
      resolve(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function buildHighResStickerDataUrl(stickerId: string, color?: string): string {
  const markup = buildStickerSvgMarkup(stickerId, color);
  if (!markup) return '';
  // Inject explicit width & height so Chromium rasterizes the SVG at crisp high resolution
  const sized = markup.replace(
    '<svg ',
    '<svg width="1024" height="1024" '
  );
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized)}`;
}

/**
 * Exports ONLY the customer's artwork/design onto a high-resolution (2400 x 2290 px)
 * transparent PNG Blob—excluding any T-shirt mockup, 3D model, or UI chrome.
 */
export async function exportCustomDesignPngBlob(
  elements: CustomDesignElement[],
  defaultTextColor: string
): Promise<Blob> {
  const width = 2400;
  const height = Math.round(width * PRINT_ASPECT); // 2290px (exact 416:397 print ratio)

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) {
    throw new Error('Could not initialize PNG export canvas.');
  }

  // Strictly transparent background
  ctx.clearRect(0, 0, width, height);

  // Wait for web fonts so custom text renders in the selected typeface
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  const loadedImages = new Map<string, HTMLImageElement | null>();
  await Promise.all(
    elements.map(async (el) => {
      if (el.type === 'image' && el.src) {
        loadedImages.set(el.id, await loadImageForExport(el.src));
      } else if (el.type === 'sticker' && el.stickerId) {
        const url = buildHighResStickerDataUrl(el.stickerId, el.color);
        loadedImages.set(el.id, url ? await loadImageForExport(url) : null);
      }
    })
  );

  let drawnCount = 0;

  for (const el of elements) {
    const cx = (el.x / 100) * width;
    const cy = (el.y / 100) * height;
    const elW = (el.width / 100) * width;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(((el.rotation || 0) * Math.PI) / 180);

    if (el.type === 'text' && el.text?.trim()) {
      const fSize = Math.max(48, Math.round(((el.fontSize || 26) / 220) * width * 1.48));
      ctx.font = `${el.fontStyle || 'normal'} ${el.fontWeight || '800'} ${fSize}px ${
        el.fontFamily || 'Inter, sans-serif'
      }`;
      ctx.fillStyle = el.color || defaultTextColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lines = wrapCanvasText(ctx, el.text, Math.max(180, elW));
      const lineH = fSize * 1.16;
      const startY = -((lines.length - 1) * lineH) / 2;
      lines.forEach((line, idx) => ctx.fillText(line, 0, startY + idx * lineH));
      drawnCount++;
    } else if (el.type === 'image' && el.src) {
      const img = loadedImages.get(el.id);
      if (img) {
        const aspect = img.naturalHeight ? img.naturalHeight / img.naturalWidth : 1;
        const drawH = elW * aspect;
        ctx.drawImage(img, -elW / 2, -drawH / 2, elW, drawH);
        drawnCount++;
      }
    } else if (el.type === 'sticker' && el.stickerId) {
      const img = loadedImages.get(el.id);
      if (img) {
        ctx.drawImage(img, -elW / 2, -elW / 2, elW, elW);
        drawnCount++;
      }
    }

    ctx.restore();
  }

  if (drawnCount === 0) {
    throw new Error('Could not render any design elements into the exported PNG.');
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size === 0) {
          reject(new Error('Failed to encode transparent PNG file.'));
          return;
        }
        resolve(blob);
      },
      'image/png'
    );
  });
}
