/**
 * Smart Frame Engine — Khusus 3 Frame Resmi Canva PSTORE
 * 1. Taman Hiburan PSTORE (6 Foto • 4R)
 * 2. Taman Bahagia PSTORE (6 Foto • 4R)
 * 3. Taman Hiburan Strip (3 Foto • Strip)
 */

const sharedPreviewCanvas = document.createElement('canvas');
const sharedExportCanvas = document.createElement('canvas');

export const BUILTIN_FRAMES = [
  {
    id: 'taman-hiburan-pstore-6',
    name: 'Taman Hiburan PSTORE',
    subtitle: '6 Foto',
    badge: '6 FOTO',
    src: './assets/frames/taman-hiburan-pstore-6.png',
    aspectRatio: 682 / 1024,
    slotAspect: 299 / 200,
    bleed: 0.0055,
    isBuiltin: true,
    slots: [
      { x: 32 / 682, y: 208 / 1024, w: 299 / 682, h: 200 / 1024 },
      { x: 350 / 682, y: 208 / 1024, w: 299 / 682, h: 200 / 1024 },
      { x: 32 / 682, y: 425 / 1024, w: 299 / 682, h: 194 / 1024 },
      { x: 350 / 682, y: 425 / 1024, w: 299 / 682, h: 194 / 1024 },
      { x: 32 / 682, y: 636 / 1024, w: 299 / 682, h: 208 / 1024 },
      { x: 350 / 682, y: 636 / 1024, w: 299 / 682, h: 208 / 1024 }
    ]
  },
  {
    id: 'taman-bahagia-pstore-6',
    name: 'Taman Bahagia PSTORE',
    subtitle: '6 Foto',
    badge: '6 FOTO',
    src: './assets/frames/taman-bahagia-pstore-6.png',
    aspectRatio: 682 / 1024,
    slotAspect: 295 / 244,
    bleed: 0.006,
    isBuiltin: true,
    slots: [
      { x: 33 / 682, y: 166 / 1024, w: 293 / 682, h: 228 / 1024 },
      { x: 353 / 682, y: 167 / 1024, w: 296 / 682, h: 227 / 1024 },
      { x: 32 / 682, y: 425 / 1024, w: 293 / 682, h: 230 / 1024 },
      { x: 352 / 682, y: 425 / 1024, w: 298 / 682, h: 230 / 1024 },
      { x: 32 / 682, y: 684 / 1024, w: 294 / 682, h: 276 / 1024 },
      { x: 352 / 682, y: 685 / 1024, w: 298 / 682, h: 275 / 1024 }
    ]
  },
  {
    id: 'taman-hiburan-strip-3',
    name: 'Taman Hiburan Strip',
    subtitle: '3 Foto',
    badge: '3 FOTO',
    src: './assets/frames/taman-hiburan-strip-3.png',
    aspectRatio: 447 / 1024,
    slotAspect: 353 / 182.3,
    bleed: 0.006,
    isBuiltin: true,
    slots: [
      { x: 47 / 447, y: 217 / 1024, w: 353 / 447, h: 183 / 1024 },
      { x: 47 / 447, y: 418 / 1024, w: 353 / 447, h: 182 / 1024 },
      { x: 47 / 447, y: 618 / 1024, w: 353 / 447, h: 182 / 1024 }
    ]
  }
];

const imageCache = new Map();

export async function loadFrameImage(frame) {
  if (imageCache.has(frame.id)) {
    return imageCache.get(frame.id);
  }
  const src = frame.src || frame.dataUrl;
  const img = new Image();
  img.decoding = 'async';
  const loaded = await new Promise((resolve, reject) => {
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Gagal memuat frame ${frame.name}`));
    img.src = src;
  });
  imageCache.set(frame.id, loaded);
  return loaded;
}

/**
 * Merender komposisi foto ke dalam slot frame Canva (untuk Preview, Cetak 4R HD, maupun tiap frame GIF!)
 */
export async function composeStripToCanvas({
  frame,
  photos,
  targetCanvas = null,
  mode = 'preview', // 'preview' | 'gif' | 'export'
  customHeight = 0
}) {
  const frameImg = await loadFrameImage(frame);
  const aspect = frame.aspectRatio || frameImg.naturalWidth / frameImg.naturalHeight || 2 / 3;

  const H =
    customHeight > 0
      ? customHeight
      : mode === 'export'
      ? 2400
      : mode === 'gif'
      ? 780
      : 840;
  const W = Math.round(H * aspect);

  const canvas = targetCanvas || (mode === 'export' ? sharedExportCanvas : sharedPreviewCanvas);
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }

  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.fillStyle = '#0B1023';
  ctx.fillRect(0, 0, W, H);

  const bleed = typeof frame.bleed === 'number' ? frame.bleed : 0.0055;

  frame.slots.forEach((slot, idx) => {
    const bx = Math.round((slot.x - bleed) * W);
    const by = Math.round((slot.y - bleed) * H);
    const bw = Math.round((slot.w + bleed * 2) * W);
    const bh = Math.round((slot.h + bleed * 2) * H);

    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, by, bw, bh);
    ctx.clip();

    const photoSource = photos[idx];
    if (photoSource) {
      drawImageCover(ctx, photoSource, bx, by, bw, bh);
    } else {
      ctx.fillStyle = '#141A30';
      ctx.fillRect(bx, by, bw, bh);
    }
    ctx.restore();
  });

  // Gambar Frame Canva di layer paling atas agar semua ornamen menindih tepi foto dengan rapi
  ctx.drawImage(frameImg, 0, 0, W, H);

  return canvas;
}

export function drawImageCover(ctx, source, dx, dy, dw, dh) {
  const sw = source.naturalWidth || source.videoWidth || source.width;
  const sh = source.naturalHeight || source.videoHeight || source.height;
  if (!sw || !sh) return;

  const srcRatio = sw / sh;
  const dstRatio = dw / dh;

  let sx = 0, sy = 0, sWidth = sw, sHeight = sh;
  if (srcRatio > dstRatio) {
    sWidth = sh * dstRatio;
    sx = (sw - sWidth) / 2;
  } else {
    sHeight = sw / dstRatio;
    sy = (sh - sHeight) / 2;
  }

  ctx.drawImage(source, sx, sy, sWidth, sHeight, dx, dy, dw, dh);
}
