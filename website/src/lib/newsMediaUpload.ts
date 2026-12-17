import { supabase } from './supabase';
import {
  NEWS_MEDIA_BUCKET,
  isValidAccioNewsMediaUrl,
} from '../news-content';

const MAX_IMAGE_SIDE_PX = 1600;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ACCEPTED_INPUT_TYPES = new Set([
  'image/webp',
  'image/png',
  'image/jpeg',
  'image/jpg',
]);

export interface UploadedNewsMedia {
  url: string;
  path: string;
  mimeType: 'image/webp' | 'image/png' | 'image/jpeg';
  sizeBytes: number;
  width: number;
  height: number;
}

function loadHtmlImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível decodificar a imagem selecionada.'));
    };
    img.src = objectUrl;
  });
}

function canvasHasTransparency(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  try {
    const { data } = ctx.getImageData(0, 0, width, height);
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 250) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/png' | 'image/jpeg',
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function compressNewsImage(file: File): Promise<{
  blob: Blob;
  mimeType: 'image/webp' | 'image/png' | 'image/jpeg';
  ext: 'webp' | 'png' | 'jpg';
  width: number;
  height: number;
}> {
  if (!ACCEPTED_INPUT_TYPES.has(file.type)) {
    throw new Error(
      'Formato não suportado. Use apenas imagens PNG, JPEG ou WebP (SVG e GIF são bloqueados).',
    );
  }

  const img = await loadHtmlImage(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  if (!srcWidth || !srcHeight) {
    throw new Error('Dimensões inválidas na imagem enviada.');
  }

  const scale = Math.min(1, MAX_IMAGE_SIDE_PX / Math.max(srcWidth, srcHeight));
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D indisponível para otimização da imagem.');
  }

  ctx.drawImage(img, 0, 0, width, height);
  const hasAlpha = file.type === 'image/png' || file.type === 'image/webp'
    ? canvasHasTransparency(ctx, width, height)
    : false;

  if (hasAlpha) {
    const pngBlob = await canvasToBlob(canvas, 'image/png');
    if (pngBlob && pngBlob.size <= MAX_UPLOAD_BYTES) {
      return { blob: pngBlob, mimeType: 'image/png', ext: 'png', width, height };
    }
    const alphaWebp = await canvasToBlob(canvas, 'image/webp', 0.84);
    if (alphaWebp && alphaWebp.size <= MAX_UPLOAD_BYTES) {
      return { blob: alphaWebp, mimeType: 'image/webp', ext: 'webp', width, height };
    }
    throw new Error('Imagem PNG com transparência excede o limite de 5 MB mesmo após redimensionamento.');
  }

  const webpBlob = await canvasToBlob(canvas, 'image/webp', 0.82);
  if (webpBlob && webpBlob.size <= MAX_UPLOAD_BYTES) {
    return { blob: webpBlob, mimeType: 'image/webp', ext: 'webp', width, height };
  }

  const webpSmaller = await canvasToBlob(canvas, 'image/webp', 0.72);
  if (webpSmaller && webpSmaller.size <= MAX_UPLOAD_BYTES) {
    return { blob: webpSmaller, mimeType: 'image/webp', ext: 'webp', width, height };
  }

  const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', 0.84);
  if (jpegBlob && jpegBlob.size <= MAX_UPLOAD_BYTES) {
    return { blob: jpegBlob, mimeType: 'image/jpeg', ext: 'jpg', width, height };
  }

  throw new Error('A imagem excede o limite de 5 MB mesmo após compressão.');
}

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().toLowerCase();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function uploadNewsImage(
  file: File,
  onProgress?: (stage: string) => void,
): Promise<UploadedNewsMedia> {
  onProgress?.('Otimizando imagem...');
  const compressed = await compressNewsImage(file);

  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const objectPath = `${year}/${month}/${generateUuidV4()}.${compressed.ext}`;

  onProgress?.('Enviando para o arquivo ministerial...');
  const { error } = await supabase.storage
    .from(NEWS_MEDIA_BUCKET)
    .upload(objectPath, compressed.blob, {
      contentType: compressed.mimeType,
      upsert: false,
      cacheControl: '3600',
    });

  if (error) {
    throw new Error(
      error.message || 'Falha ao enviar imagem para o Storage (verifique permissão admin/super_admin).',
    );
  }

  const { data } = supabase.storage
    .from(NEWS_MEDIA_BUCKET)
    .getPublicUrl(objectPath);

  const publicUrl = data?.publicUrl?.trim() || '';
  if (!isValidAccioNewsMediaUrl(publicUrl)) {
    throw new Error('URL pública gerada fora do padrão esperado de accio-news-media.');
  }

  return {
    url: publicUrl,
    path: objectPath,
    mimeType: compressed.mimeType,
    sizeBytes: compressed.blob.size,
    width: compressed.width,
    height: compressed.height,
  };
}

