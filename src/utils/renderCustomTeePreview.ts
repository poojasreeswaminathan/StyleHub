import { CustomDesignElement } from '../types';
import {
  buildStickerDataUrl,
  TShirtColorOption,
} from '../data/customTshirt';

/** Exact T-shirt SVG path matching TShirtMockup.tsx (viewBox 0 0 420 500) — used for mini color strip & fallback */
export const TSHIRT_BODY_PATH =
  'M145 48 C162 72 258 72 275 48 L312 58 C328 63 346 74 360 92 L408 156 C411 161 410 168 404 172 L352 208 C346 212 339 210 335 204 L314 172 L314 446 C314 456 306 464 296 464 L124 464 C114 464 106 456 106 446 L106 172 L85 204 C81 210 74 212 68 208 L16 172 C10 168 9 161 12 156 L60 92 C74 74 92 63 108 58 Z';

export const PRINT_AREA_PCT = {
  left: 26,
  top: 23,
  width: 48,
  height: 55,
} as const;

/**
 * Exact print area coordinates on the 864x1152 photorealistic studio T-shirt photographs.
 */
const STUDIO_PRINT_BOX = {
  front: { left: 0.295, top: 0.285, width: 0.41, height: 0.41 },
  back: { left: 0.295, top: 0.245, width: 0.41, height: 0.41 },
} as const;

/**
 * Compresses/resizes an uploaded image file so it fits comfortably inside localStorage
 * while preserving transparency for PNG/WebP logos.
 */
export async function compressUploadedImage(file: File, maxDim = 520): Promise<string> {
  if (file.type === 'image/svg+xml') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read SVG file.'));
      reader.readAsDataURL(file);
    });
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const keepAlpha = file.type === 'image/png' || file.type === 'image/webp';
        resolve(
          keepAlpha
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL('image/jpeg', 0.85)
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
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

async function drawDesignElements(
  ctx: CanvasRenderingContext2D,
  elements: CustomDesignElement[],
  paX: number,
  paY: number,
  paW: number,
  paH: number,
  defaultTextColor: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(paX, paY, paW, paH);
  ctx.clip();

  for (const el of elements) {
    const cx = paX + (el.x / 100) * paW;
    const cy = paY + (el.y / 100) * paH;
    const elW = (el.width / 100) * paW;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(((el.rotation || 0) * Math.PI) / 180);

    if (el.type === 'text' && el.text) {
      const fSize = Math.max(8, Math.round(((el.fontSize || 24) / 220) * paW * 1.45));
      ctx.font = `${el.fontStyle || 'normal'} ${el.fontWeight || '800'} ${fSize}px ${
        el.fontFamily || 'Inter, sans-serif'
      }`;
      ctx.fillStyle = el.color || defaultTextColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lines = wrapCanvasText(ctx, el.text, Math.max(40, elW));
      const lineH = fSize * 1.18;
      const startY = -((lines.length - 1) * lineH) / 2;
      lines.forEach((line, idx) => ctx.fillText(line, 0, startY + idx * lineH));
    } else if (el.type === 'image' && el.src) {
      const loaded = await loadImage(el.src);
      if (loaded) {
        const aspect = loaded.naturalHeight ? loaded.naturalHeight / loaded.naturalWidth : 1;
        const drawH = elW * aspect;
        ctx.drawImage(loaded, -elW / 2, -drawH / 2, elW, drawH);
      }
    } else if (el.type === 'sticker' && el.stickerId) {
      const stickerUrl = buildStickerDataUrl(el.stickerId, el.color);
      const loaded = await loadImage(stickerUrl);
      if (loaded) {
        ctx.drawImage(loaded, -elW / 2, -elW / 2, elW, elW);
      }
    }

    ctx.restore();
  }

  ctx.restore();
}

export interface RenderPreviewOptions {
  width?: number;
  height?: number;
  showBadge?: boolean;
}

/**
 * Generates a photorealistic static studio product mockup of the customized T-shirt
 * using real studio cotton garment photography, garment masking, and fabric-blended print.
 */
export async function renderCustomTeePreview(
  color: TShirtColorOption,
  side: 'front' | 'back',
  elements: CustomDesignElement[],
  options?: RenderPreviewOptions
): Promise<string> {
  const width = options?.width ?? 360;
  const height = options?.height ?? 480;
  const showBadge = options?.showBadge ?? true;

  const photoPath =
    side === 'front'
      ? '/images/mockups/tshirt-front-studio.jpg'
      : '/images/mockups/tshirt-back-studio.jpg';
  const maskPath =
    side === 'front'
      ? '/images/mockups/tshirt-front-mask.png'
      : '/images/mockups/tshirt-back-mask.png';

  const [photoImg, maskImg] = await Promise.all([loadImage(photoPath), loadImage(maskPath)]);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  if (photoImg && maskImg) {
    // Draw photorealistic studio T-shirt base fitted cleanly to canvas (3:4 portrait)
    ctx.drawImage(photoImg, 0, 0, width, height);

    // Read mask pixels on an offscreen canvas
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = width;
    maskCanvas.height = height;
    const mctx = maskCanvas.getContext('2d');

    if (mctx) {
      mctx.drawImage(maskImg, 0, 0, width, height);
      const photoData = ctx.getImageData(0, 0, width, height);
      const maskData = mctx.getImageData(0, 0, width, height);
      const p = photoData.data;
      const m = maskData.data;

      const isWhite = color.id === 'white' || color.hex.toLowerCase() === '#ffffff';
      const [tr, tg, tb] = hexToRgb(color.hex);

      // Keep normalized fabric luminance array for realistic DTG print fold integration
      const lumMap = new Float32Array(width * height);

      for (let i = 0, px = 0; i < p.length; i += 4, px++) {
        const lum = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
        const normLum = Math.min(1.06, Math.max(0, lum / 244));
        lumMap[px] = normLum;

        if (!isWhite) {
          const alpha = m[i] / 255;
          if (alpha > 0.01) {
            // Preserve cotton creases & highlights on dark fabrics (e.g. Black) via gentle specular lift
            const shade = color.isLight ? normLum : Math.pow(normLum, 1.15) * 1.06;
            const highlightLift = !color.isLight && normLum > 0.94 ? (normLum - 0.94) * 95 : 0;

            const dyedR = Math.min(255, tr * shade + highlightLift);
            const dyedG = Math.min(255, tg * shade + highlightLift);
            const dyedB = Math.min(255, tb * shade + highlightLift);

            p[i] = Math.round(p[i] * (1 - alpha) + dyedR * alpha);
            p[i + 1] = Math.round(p[i + 1] * (1 - alpha) + dyedG * alpha);
            p[i + 2] = Math.round(p[i + 2] * (1 - alpha) + dyedB * alpha);
          }
        }
      }

      ctx.putImageData(photoData, 0, 0);

      // Composite customer design onto an offscreen transparent layer first
      const box = STUDIO_PRINT_BOX[side];
      const paX = box.left * width;
      const paY = box.top * height;
      const paW = box.width * width;
      const paH = box.height * height;

      const designCanvas = document.createElement('canvas');
      designCanvas.width = width;
      designCanvas.height = height;
      const dctx = designCanvas.getContext('2d');

      if (dctx && elements.length > 0) {
        await drawDesignElements(dctx, elements, paX, paY, paW, paH, color.defaultTextColor);

        // Modulate design pixels gently with garment folds/cotton shadows so print sits in the fabric
        const baseData = ctx.getImageData(0, 0, width, height);
        const desData = dctx.getImageData(0, 0, width, height);
        const bd = baseData.data;
        const dd = desData.data;

        for (let i = 0, px = 0; i < bd.length; i += 4, px++) {
          const da = dd[i + 3] / 255;
          if (da > 0.005) {
            const foldShade = 0.84 + 0.18 * lumMap[px];
            const pr = Math.min(255, dd[i] * foldShade);
            const pg = Math.min(255, dd[i + 1] * foldShade);
            const pb = Math.min(255, dd[i + 2] * foldShade);

            bd[i] = Math.round(bd[i] * (1 - da) + pr * da);
            bd[i + 1] = Math.round(bd[i + 1] * (1 - da) + pg * da);
            bd[i + 2] = Math.round(bd[i + 2] * (1 - da) + pb * da);
          }
        }
        ctx.putImageData(baseData, 0, 0);
      }
    }

    if (showBadge) {
      ctx.fillStyle = '#ff3f6c';
      ctx.beginPath();
      ctx.roundRect(14, 14, 68, 22, 11);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 10px Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CUSTOM', 48, 25);
    }

    return canvas.toDataURL('image/png');
  }

  // Fallback to vector renderer only if studio photograph assets fail to load
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(1, '#f4f5f8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const scale = Math.min(width / 420, height / 500) * 0.96;
  const offsetX = (width - 420 * scale) / 2;
  const offsetY = (height - 500 * scale) / 2;

  const isFront = side === 'front';
  const collarInnerPath = isFront
    ? 'M145 48 C164 82 256 82 275 48'
    : 'M145 48 C164 62 256 62 275 48';
  const collarOuterPath = isFront
    ? 'M135 50 C158 94 262 94 285 50'
    : 'M136 50 C158 72 262 72 284 50';

  const svgMarkup = `
    <svg xmlns="http://www.w3.org/2000/svg" width="420" height="500" viewBox="0 0 420 500">
      <defs>
        <linearGradient id="bodyGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${color.shade}"/>
          <stop offset="22%" stop-color="${color.hex}"/>
          <stop offset="50%" stop-color="${color.highlight}"/>
          <stop offset="78%" stop-color="${color.hex}"/>
          <stop offset="100%" stop-color="${color.shade}"/>
        </linearGradient>
      </defs>
      <path d="${TSHIRT_BODY_PATH}" fill="url(#bodyGrad)" stroke="${color.stroke}" stroke-width="2"/>
      <path d="${collarOuterPath}" fill="none" stroke="${color.stroke}" stroke-width="1.5" opacity="0.7"/>
      <path d="${collarInnerPath}" fill="${color.shade}" stroke="${color.stroke}" stroke-width="1.2" opacity="0.7"/>
    </svg>
  `;

  const shirtImg = await loadImage(
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`
  );
  if (shirtImg) {
    ctx.drawImage(shirtImg, offsetX, offsetY, 420 * scale, 500 * scale);
  }

  const paX = offsetX + (PRINT_AREA_PCT.left / 100) * 420 * scale;
  const paY = offsetY + (PRINT_AREA_PCT.top / 100) * 500 * scale;
  const paW = (PRINT_AREA_PCT.width / 100) * 420 * scale;
  const paH = (PRINT_AREA_PCT.height / 100) * 500 * scale;

  await drawDesignElements(ctx, elements, paX, paY, paW, paH, color.defaultTextColor);

  if (showBadge) {
    ctx.fillStyle = '#ff3f6c';
    ctx.beginPath();
    ctx.roundRect(14, 14, 68, 22, 11);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 10px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CUSTOM', 48, 25);
  }

  return canvas.toDataURL('image/png');
}

/**
 * Combines BOTH customized Front View (left) and Back View (right) photorealistic
 * T-shirt mockups into ONE high-resolution studio PNG Blob.
 */
export async function renderCombinedFullTeePng(
  color: TShirtColorOption,
  frontElements: CustomDesignElement[],
  backElements: CustomDesignElement[]
): Promise<Blob> {
  const cardW = 864;
  const cardH = 1152;
  const padX = 48;
  const gap = 36;
  const topPad = 84;
  const bottomPad = 48;

  const totalW = padX * 2 + cardW * 2 + gap; // 1860px
  const totalH = topPad + cardH + bottomPad; // 1284px

  const [frontDataUrl, backDataUrl] = await Promise.all([
    renderCustomTeePreview(color, 'front', frontElements, {
      width: cardW,
      height: cardH,
      showBadge: false,
    }),
    renderCustomTeePreview(color, 'back', backElements, {
      width: cardW,
      height: cardH,
      showBadge: false,
    }),
  ]);

  const [frontImg, backImg] = await Promise.all([
    loadImage(frontDataUrl),
    loadImage(backDataUrl),
  ]);

  if (!frontImg || !backImg) {
    throw new Error('Unable to render combined Front & Back T-shirt PNG.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = totalW;
  canvas.height = totalH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize combined PNG canvas.');
  }

  // Clean studio background
  ctx.fillStyle = '#f6f7fa';
  ctx.fillRect(0, 0, totalW, totalH);

  const drawMockupCard = (img: HTMLImageElement, x: number, label: string) => {
    // Card background & subtle border
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, topPad, cardW, cardH, 18);
    ctx.fill();
    ctx.stroke();

    // Clip and draw complete uncropped T-shirt mockup
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, topPad, cardW, cardH, 18);
    ctx.clip();
    ctx.drawImage(img, x, topPad, cardW, cardH);
    ctx.restore();

    // Crisp studio view label above each garment
    ctx.fillStyle = '#1a1d24';
    ctx.font = '800 26px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + cardW / 2, topPad / 2 + 4);
  };

  drawMockupCard(frontImg, padX, 'FRONT VIEW');
  drawMockupCard(backImg, padX + cardW + gap, 'BACK VIEW');

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size === 0) {
          reject(new Error('Failed to encode combined Front & Back PNG.'));
          return;
        }
        resolve(blob);
      },
      'image/png'
    );
  });
}
