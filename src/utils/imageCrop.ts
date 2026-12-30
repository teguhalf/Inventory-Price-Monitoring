export interface CropAreaPixels {
  x: number;
  y: number;
  width: number;
  height: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function supportsWebP(): boolean {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    return canvas.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
}

/**
 * Crops the source image to the exact 1:1 area and standardizes output to 1024x1024.
 * Uses WebP compression when supported by the browser, otherwise JPEG.
 */
export async function createCroppedSquareBlob(
  imageSrc: string,
  cropArea: CropAreaPixels,
  targetSize = 1024
): Promise<{ blob: Blob; previewUrl: string }> {
  const image = await loadImage(imageSrc);
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.drawImage(
    image,
    cropArea.x,
    cropArea.y,
    cropArea.width,
    cropArea.height,
    0,
    0,
    targetSize,
    targetSize
  );

  const mimeType = supportsWebP() ? 'image/webp' : 'image/jpeg';
  const quality = 0.88;

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (!result) {
          reject(new Error('Gagal memproses gambar.'));
          return;
        }
        resolve(result);
      },
      mimeType,
      quality
    );
  });

  const previewUrl = URL.createObjectURL(blob);
  return { blob, previewUrl };
}
