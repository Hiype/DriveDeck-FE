import jsQR from 'jsqr';

export interface QrDimensions {
  width: number;
  height: number;
}

export function computeScaledQrDimensions(
  width: number,
  height: number,
  maxDimension = 1200
): QrDimensions {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: 0, height: 0 };
  }
  const safeMax = Number.isFinite(maxDimension) && maxDimension > 0 ? maxDimension : 1200;
  const largest = Math.max(width, height);
  if (largest <= safeMax) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const scale = safeMax / largest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function decodeQrFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  decoder: typeof jsQR = jsQR
): string | null {
  if (!data || width <= 0 || height <= 0 || data.length < width * height * 4) {
    return null;
  }
  const result = decoder(data, width, height, { inversionAttempts: 'attemptBoth' });
  const text = result?.data?.trim();
  return text ? text : null;
}

export async function decodeQrFromImageFile(file: File): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image'));
      el.src = objectUrl;
    });

    const { width, height } = computeScaledQrDimensions(img.naturalWidth || img.width, img.naturalHeight || img.height);
    if (width <= 0 || height <= 0) {
      return null;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const imgData = ctx.getImageData(0, 0, width, height);
    return decodeQrFromRgba(imgData.data, width, height);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
