import { CustomDesignElement } from '../types';
import { buildStickerDataUrl, TShirtColorOption } from '../data/customTshirt';

export const TEX_WIDTH = 2048;
export const TEX_HEIGHT = 1024;

/**
 * Print area rectangles in UV canvas pixel coordinates, matched to public/models/tshirt.glb:
 * Front torso centered at u = 0.25 (x = 512), Back torso centered at u = 0.75 (x = 1536).
 */
export const FRONT_PRINT_RECT = {
  x: 304,
  y: 247,
  w: 416,
  h: 397,
} as const;

export const BACK_PRINT_RECT = {
  x: 1328,
  y: 247,
  w: 416,
  h: 397,
} as const;

const imageCache = new Map<string, HTMLImageElement>();
const loadingPromises = new Map<string, Promise<HTMLImageElement | null>>();

export function getCachedImage(src: string): Promise<HTMLImageElement | null> {
  const existing = imageCache.get(src);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  const inflight = loadingPromises.get(src);
  if (inflight) return inflight;

  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(src, img);
      loadingPromises.delete(src);
      resolve(img);
    };
    img.onerror = () => {
      loadingPromises.delete(src);
      resolve(null);
    };
    img.src = src;
  });

  loadingPromises.set(src, p);
  return p;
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

let weavePatternCanvas: HTMLCanvasElement | null = null;

function getCottonWeavePattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (!weavePatternCanvas) {
    weavePatternCanvas = document.createElement('canvas');
    weavePatternCanvas.width = 24;
    weavePatternCanvas.height = 24;
    const pctx = weavePatternCanvas.getContext('2d');
    if (pctx) {
      pctx.clearRect(0, 0, 24, 24);
      // Fine combed-cotton jersey knit wales (vertical micro-ribs + soft slub)
      for (let y = 0; y < 24; y++) {
        for (let x = 0; x < 24; x++) {
          const wale = (x % 3 === 0 ? 1 : 0) + ((x + y) % 5 === 0 ? 0.5 : 0);
          if (wale > 0.8) {
            pctx.fillStyle = 'rgba(0, 0, 0, 0.014)';
            pctx.fillRect(x, y, 1, 1);
          } else if (x % 3 === 1 && y % 2 === 0) {
            pctx.fillStyle = 'rgba(255, 255, 255, 0.014)';
            pctx.fillRect(x, y, 1, 1);
          }
        }
      }
    }
  }
  return ctx.createPattern(weavePatternCanvas, 'repeat');
}

/**
 * Generates a subtle 256x256 grayscale cotton-knit bump texture for MeshStandardMaterial.
 */
export function createCottonBumpCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) {
      for (let x = 0; x < 256; x += 2) {
        const rib = (x % 4 === 0 ? 10 : -6) + Math.sin((x * 0.4 + y * 0.25)) * 6;
        const v = Math.max(0, Math.min(255, Math.round(128 + rib)));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }
  return c;
}

export interface RenderTextureOptions {
  color: TShirtColorOption;
  frontElements: CustomDesignElement[];
  backElements: CustomDesignElement[];
  activeSide?: 'front' | 'back';
  showPrintGuide?: boolean;
}

/**
 * Paints the complete 2048x1024 UV texture for the 3D T-shirt GLB model.
 */
export async function paintTShirtTextureCanvas(
  canvas: HTMLCanvasElement,
  options: RenderTextureOptions
): Promise<void> {
  const { color, frontElements, backElements, activeSide, showPrintGuide } = options;

  if (canvas.width !== TEX_WIDTH) canvas.width = TEX_WIDTH;
  if (canvas.height !== TEX_HEIGHT) canvas.height = TEX_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Preload all image/sticker assets for both sides in parallel
  const allEls = [...frontElements, ...backElements];
  const loadedImages = new Map<string, HTMLImageElement | null>();

  await Promise.all(
    allEls.map(async (el) => {
      if (el.type === 'image' && el.src) {
        loadedImages.set(el.id, await getCachedImage(el.src));
      } else if (el.type === 'sticker' && el.stickerId) {
        const url = buildStickerDataUrl(el.stickerId, el.color);
        loadedImages.set(el.id, await getCachedImage(url));
      }
    })
  );

  // 1. Base fabric fill
  ctx.fillStyle = color.hex;
  ctx.fillRect(0, 0, TEX_WIDTH, TEX_HEIGHT);

  // 2. Subtle 240 GSM combed cotton weave micro-texture
  const pattern = getCottonWeavePattern(ctx);
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, TEX_WIDTH, TEX_HEIGHT);
  }

  const drawSide = (
    rect: { x: number; y: number; w: number; h: number },
    elements: CustomDesignElement[],
    isGuideVisible: boolean
  ) => {
    if (isGuideVisible) {
      ctx.save();
      ctx.strokeStyle = color.isLight ? 'rgba(255, 63, 108, 0.52)' : 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

      // Center alignment crosshair guides on the 3D print area
      ctx.strokeStyle = color.isLight ? 'rgba(255, 63, 108, 0.24)' : 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(rect.x + rect.w / 2, rect.y);
      ctx.lineTo(rect.x + rect.w / 2, rect.y + rect.h);
      ctx.moveTo(rect.x, rect.y + rect.h / 2);
      ctx.lineTo(rect.x + rect.w, rect.y + rect.h / 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();

    for (const el of elements) {
      const cx = rect.x + (el.x / 100) * rect.w;
      const cy = rect.y + (el.y / 100) * rect.h;
      const elW = (el.width / 100) * rect.w;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(((el.rotation || 0) * Math.PI) / 180);

      if (el.type === 'text' && el.text) {
        const fSize = Math.max(14, Math.round(((el.fontSize || 26) / 220) * rect.w * 1.48));
        ctx.font = `${el.fontStyle || 'normal'} ${el.fontWeight || '800'} ${fSize}px ${
          el.fontFamily || 'Inter, sans-serif'
        }`;
        ctx.fillStyle = el.color || color.defaultTextColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const lines = wrapCanvasText(ctx, el.text, Math.max(60, elW));
        const lineH = fSize * 1.16;
        const startY = -((lines.length - 1) * lineH) / 2;
        lines.forEach((line, idx) => ctx.fillText(line, 0, startY + idx * lineH));
      } else if (el.type === 'image' && el.src) {
        const img = loadedImages.get(el.id);
        if (img) {
          const aspect = img.naturalHeight ? img.naturalHeight / img.naturalWidth : 1;
          const drawH = elW * aspect;
          ctx.drawImage(img, -elW / 2, -drawH / 2, elW, drawH);
        }
      } else if (el.type === 'sticker' && el.stickerId) {
        const img = loadedImages.get(el.id);
        if (img) {
          ctx.drawImage(img, -elW / 2, -elW / 2, elW, elW);
        }
      }

      ctx.restore();
    }

    ctx.restore();
  };

  drawSide(FRONT_PRINT_RECT, frontElements, Boolean(showPrintGuide && activeSide === 'front'));
  drawSide(BACK_PRINT_RECT, backElements, Boolean(showPrintGuide && activeSide === 'back'));

  // 3. Apply subtle fabric drape folds & cotton knit grain OVER both fabric and printed artwork
  // so DTG prints sit naturally in the cotton fibers and follow surface creases.
  const applyFabricDrape = (centerX: number) => {
    const foldOffsets = [
      { dx: -145, dy: 260, w: 68, h: 420, alpha: 0.032 },
      { dx: 138, dy: 290, w: 62, h: 410, alpha: 0.028 },
      { dx: -48, dy: 520, w: 54, h: 280, alpha: 0.022 },
      { dx: 64, dy: 500, w: 50, h: 290, alpha: 0.024 },
    ];
    for (const f of foldOffsets) {
      const grad = ctx.createRadialGradient(
        centerX + f.dx,
        f.dy,
        8,
        centerX + f.dx,
        f.dy,
        f.h * 0.52
      );
      grad.addColorStop(0, `rgba(0, 0, 0, ${f.alpha})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(centerX + f.dx - f.w, f.dy - f.h * 0.55, f.w * 2, f.h * 1.1);
    }

    // Subtle double-needle bottom hem stitching
    ctx.save();
    ctx.strokeStyle = color.isLight ? 'rgba(0, 0, 0, 0.09)' : 'rgba(255, 255, 255, 0.11)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(centerX - 360, 944);
    ctx.lineTo(centerX + 360, 944);
    ctx.moveTo(centerX - 360, 952);
    ctx.lineTo(centerX + 360, 952);
    ctx.stroke();
    ctx.restore();
  };

  applyFabricDrape(512);
  applyFabricDrape(1536);

  if (pattern) {
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, TEX_WIDTH, TEX_HEIGHT);
    ctx.restore();
  }
}
