export interface RemoveBackgroundProgress {
  stage: string;
  percent: number | null;
}

export interface RemoveBackgroundOptions {
  onProgress?: (progress: RemoveBackgroundProgress) => void;
}

export interface RemoveBackgroundResult {
  ok: boolean;
  imageDataUrl?: string;
  provider?: string;
  code?: string;
  error?: string;
}

/**
 * Downscales a transparent PNG data URL to keep localStorage cart payloads compact
 * while preserving full alpha transparency.
 */
export function fitTransparentPng(dataUrl: string, maxDim = 520): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
      if (scale >= 1) {
        resolve(dataUrl);
        return;
      }
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    throw new Error('Unsupported image format. Please upload a PNG, JPG, or WebP image.');
  }
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read processed transparent PNG.'));
    reader.readAsDataURL(blob);
  });
}

function formatProgressStage(key: string): string {
  if (key.startsWith('fetch:')) return 'Downloading AI model...';
  if (key.startsWith('compute:')) return 'Removing background...';
  return 'Processing image...';
}

/**
 * Runs genuine in-browser neural-network background removal using @imgly/background-removal
 * (lazy-loaded on demand, zero API keys or backend charges). Never returns the original image on failure.
 */
export async function removeImageBackground(
  imageDataUrl: string,
  _fileName?: string,
  options?: RemoveBackgroundOptions
): Promise<RemoveBackgroundResult> {
  if (!imageDataUrl) {
    return {
      ok: false,
      code: 'INVALID_IMAGE',
      error: 'No image found to process.',
    };
  }

  if (imageDataUrl.startsWith('data:image/svg+xml')) {
    return {
      ok: false,
      code: 'UNSUPPORTED_SVG',
      error: 'SVG files are already vector graphics. Upload a PNG, JPG, or WebP photo to remove its background.',
    };
  }

  let inputBlob: Blob;
  try {
    inputBlob = dataUrlToBlob(imageDataUrl);
  } catch (err) {
    return {
      ok: false,
      code: 'UNSUPPORTED_FORMAT',
      error:
        err instanceof Error
          ? err.message
          : 'Unsupported image format. Please upload a PNG, JPG, or WebP image.',
    };
  }

  try {
    options?.onProgress?.({ stage: 'Loading AI engine...', percent: null });
    const { removeBackground } = await import('@imgly/background-removal');

    const outputBlob = await removeBackground(inputBlob, {
      model: 'isnet_fp16',
      output: {
        format: 'image/png',
        quality: 0.92,
      },
      progress: (key: string, current: number, total: number) => {
        const percent =
          total > 0 ? Math.min(99, Math.max(0, Math.round((current / total) * 100))) : null;
        options?.onProgress?.({
          stage: formatProgressStage(key),
          percent,
        });
      },
    });

    if (!outputBlob || outputBlob.size === 0) {
      return {
        ok: false,
        code: 'EMPTY_OUTPUT',
        error: 'Background removal produced an empty output.',
      };
    }

    const rawPngUrl = await blobToDataUrl(outputBlob);
    const compactPng = await fitTransparentPng(rawPngUrl, 520);

    return {
      ok: true,
      imageDataUrl: compactPng,
      provider: '@imgly/background-removal',
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const lower = rawMsg.toLowerCase();
    const isNetworkOrCdn =
      lower.includes('fetch') ||
      lower.includes('network') ||
      lower.includes('failed to load') ||
      lower.includes('cdn') ||
      lower.includes('cors');

    return {
      ok: false,
      code: isNetworkOrCdn ? 'MODEL_DOWNLOAD_FAILED' : 'BG_REMOVAL_FAILED',
      error: isNetworkOrCdn
        ? 'Could not download the AI background removal model. Please check your internet connection and try again.'
        : `Background removal failed: ${rawMsg}`,
    };
  }
}
