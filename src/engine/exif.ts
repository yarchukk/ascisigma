/**
 * Parses JPEG EXIF Orientation tag (1-8) directly from a binary ArrayBuffer.
 * Returns 1 if not a JPEG, no EXIF data, or orientation tag is absent.
 */
export function parseExifOrientation(buffer: ArrayBuffer): number {
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) {
    return 1;
  }

  let offset = 2;
  const length = view.byteLength;

  while (offset + 4 <= length) {
    const marker = view.getUint16(offset, false);
    offset += 2;

    if (marker === 0xffe1) {
      // APP1 marker
      if (offset + 8 > length) return 1;
      const exifHeader = view.getUint32(offset + 2, false);
      if (exifHeader !== 0x45786966) {
        return 1; // Not "Exif"
      }

      const tiffOffset = offset + 8;
      if (tiffOffset + 8 > length) return 1;

      const byteOrder = view.getUint16(tiffOffset, false);
      const littleEndian = byteOrder === 0x4949;
      if (!littleEndian && byteOrder !== 0x4d4d) return 1;

      const firstIfdOffset = view.getUint32(tiffOffset + 4, littleEndian);
      const dirStart = tiffOffset + firstIfdOffset;
      if (dirStart + 2 > length) return 1;

      const entries = view.getUint16(dirStart, littleEndian);
      for (let i = 0; i < entries; i++) {
        const entryOffset = dirStart + 2 + i * 12;
        if (entryOffset + 12 > length) break;
        const tag = view.getUint16(entryOffset, littleEndian);
        if (tag === 0x0112) {
          const val = view.getUint16(entryOffset + 8, littleEndian);
          return val >= 1 && val <= 8 ? val : 1;
        }
      }
      return 1;
    } else if ((marker & 0xff00) !== 0xff00) {
      break;
    } else {
      if (offset + 2 > length) break;
      const segSize = view.getUint16(offset, false);
      if (segSize < 2) break;
      offset += segSize;
    }
  }

  return 1;
}

export interface TargetDimensions {
  width: number;
  height: number;
}

/**
 * Downscales large dimensions proportionally so the longest side never exceeds maxSide.
 */
export function computeDownscaledDimensions(
  rawWidth: number,
  rawHeight: number,
  maxSide: number = 1400
): TargetDimensions {
  if (rawWidth <= 0 || rawHeight <= 0) {
    return { width: 1, height: 1 };
  }
  const longest = Math.max(rawWidth, rawHeight);
  if (longest <= maxSide) {
    return { width: Math.round(rawWidth), height: Math.round(rawHeight) };
  }
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(rawWidth * scale)),
    height: Math.max(1, Math.round(rawHeight * scale)),
  };
}

export interface DecodedImageData {
  canvas: HTMLCanvasElement;
  imageData: ImageData;
  width: number;
  height: number;
  previewDataUrl: string;
  orientation: number;
}

/**
 * Loads an image File/Blob, honors EXIF orientation, downscales huge images,
 * and returns pixel ImageData + a clean upright preview URL.
 */
export async function decodeImageFile(file: Blob): Promise<DecodedImageData> {
  const buffer = await file.arrayBuffer();
  const orientation = parseExifOrientation(buffer);
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file. Please try PNG, JPG, WebP, or GIF.'));
      el.src = objectUrl;
    });

    const rawW = img.naturalWidth || img.width;
    const rawH = img.naturalHeight || img.height;
    if (!rawW || !rawH) {
      throw new Error('Image has zero dimensions.');
    }

    // Orientations 5..8 swap width and height
    const rotated = orientation >= 5 && orientation <= 8;
    const orientedW = rotated ? rawH : rawW;
    const orientedH = rotated ? rawW : rawH;

    const { width, height } = computeDownscaledDimensions(orientedW, orientedH, 1400);
    const drawW = rotated ? height : width;
    const drawH = rotated ? width : height;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }

    ctx.save();
    switch (orientation) {
      case 2:
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
        break;
      case 3:
        ctx.translate(width, height);
        ctx.rotate(Math.PI);
        break;
      case 4:
        ctx.translate(0, height);
        ctx.scale(1, -1);
        break;
      case 5:
        ctx.rotate(0.5 * Math.PI);
        ctx.scale(1, -1);
        break;
      case 6:
        ctx.rotate(0.5 * Math.PI);
        ctx.translate(0, -width);
        break;
      case 7:
        ctx.rotate(0.5 * Math.PI);
        ctx.translate(height, -width);
        ctx.scale(-1, 1);
        break;
      case 8:
        ctx.rotate(-0.5 * Math.PI);
        ctx.translate(-height, 0);
        break;
      default:
        break;
    }

    ctx.drawImage(img, 0, 0, drawW, drawH);
    ctx.restore();

    const imageData = ctx.getImageData(0, 0, width, height);
    const previewDataUrl = canvas.toDataURL('image/png');

    return {
      canvas,
      imageData,
      width,
      height,
      previewDataUrl,
      orientation,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function decodeCanvasDirectly(sourceCanvas: HTMLCanvasElement): DecodedImageData {
  const { width, height } = computeDownscaledDimensions(
    sourceCanvas.width,
    sourceCanvas.height,
    1400
  );
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  ctx.drawImage(sourceCanvas, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  return {
    canvas,
    imageData,
    width,
    height,
    previewDataUrl: canvas.toDataURL('image/png'),
    orientation: 1,
  };
}
