/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const MAX_COVER_DIMENSION = 480;
const FALLBACK_COVER_DIMENSION = 360;
const MAX_DATA_URL_LENGTH = 240_000;

export function normalizeManualCoverUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) return trimmed;
  if (trimmed.startsWith('data:image/')) {
    return trimmed.length <= 350_000 ? trimmed : null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function loadImageElementFromUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('画像の読み込みに失敗しました。別の画像ファイルをお試しください。'));
    img.src = src;
  });
}

function renderCompressedJpeg(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number
): string {
  const srcWidth = img.naturalWidth || img.width || 300;
  const srcHeight = img.naturalHeight || img.height || 400;
  const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('画像の変換処理を開始できませんでした。');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * 端末またはカメラから選択された表紙画像を適切なサイズ・容量のJPEG Data URLへ変換する
 */
export async function processCoverImageFile(file: File): Promise<string> {
  const isImageMime = file.type.startsWith('image/');
  const isImageExt = /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);
  if (!isImageMime && !isImageExt) {
    throw new Error('画像ファイル（JPEG / PNG / WebP 等）を選択してください。');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElementFromUrl(objectUrl);
    let dataUrl = renderCompressedJpeg(img, MAX_COVER_DIMENSION, 0.82);
    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      dataUrl = renderCompressedJpeg(img, FALLBACK_COVER_DIMENSION, 0.68);
    }
    if (dataUrl.length > 350_000) {
      throw new Error('画像サイズが大きすぎるため保存できません。別の画像をお試しください。');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
