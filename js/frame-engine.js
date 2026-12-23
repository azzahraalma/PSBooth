/**
 * PSbooth - Smart 4R Frame Engine & Canva Slot Auto-Detector
 * Menangani:
 * 1. Frame 4R utama "Taman Hiburan Gratis - PSTORE" (6 slot presisi piksel)
 * 2. Variasi frame Pasar Malam PSTORE tambahan (4 foto & 3 foto 4R)
 * 3. Auto-deteksi slot foto dari file Canva baru (baik PNG transparan maupun kotak putih!)
 * 4. Komposisi foto 4R resolusi cetak tinggi (object-fit: cover, anti gepeng, zero leak)
 */

const DB_NAME = 'psbooth_frames_db_v1';
const STORE_NAME = 'custom_frames';

// Kanvas offscreen reusable (mencegah memory leak Safari iPad saat dipakai ribuan sesi)
const sharedPreviewCanvas = document.createElement('canvas');
const sharedExportCanvas = document.createElement('canvas');

/**
 * Koordinat presisi piksel dari scan PNG asli (682 x 1024):
 * Slot 1: (32, 208, 299, 200)  | Slot 2: (350, 208, 299, 200)
 * Slot 3: (32, 425, 299, 194)  | Slot 4: (350, 425, 299, 194)
 * Slot 5: (32, 636, 299, 208)  | Slot 6: (350, 636, 299, 208)
 */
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
    id: 'pasar-malam-marque-4',
    name: 'Karnaval PSTORE',
    subtitle: '4 Foto',
    badge: '4 FOTO',
    procedural: 'carnival-4',
    aspectRatio: 2 / 3,
    slotAspect: 520 / 560,
    bleed: 0.005,
    isBuiltin: true,
    slots: [
      { x: 76 / 1200, y: 310 / 1800, w: 504 / 1200, h: 550 / 1800 },
      { x: 620 / 1200, y: 310 / 1800, w: 504 / 1200, h: 550 / 1800 },
      { x: 76 / 1200, y: 900 / 1800, w: 504 / 1200, h: 550 / 1800 },
      { x: 620 / 1200, y: 900 / 1800, w: 504 / 1200, h: 550 / 1800 }
    ]
  },
  {
    id: 'tiket-emas-wide-3',
    name: 'Wahana PSTORE',
    subtitle: '3 Foto',
    badge: '3 FOTO',
    procedural: 'golden-3',
    aspectRatio: 2 / 3,
    slotAspect: 1020 / 375,
    bleed: 0.005,
    isBuiltin: true,
    slots: [
      { x: 90 / 1200, y: 300 / 1800, w: 1020 / 1200, h: 375 / 1800 },
      { x: 90 / 1200, y: 715 / 1800, w: 1020 / 1200, h: 375 / 1800 },
      { x: 90 / 1200, y: 1130 / 1800, w: 1020 / 1200, h: 375 / 1800 }
    ]
  },
  {
    id: 'bianglala-royal-4',
    name: 'Bianglala PSTORE',
    subtitle: '4 Foto',
    badge: '4 FOTO',
    procedural: 'royal-4-landscape',
    aspectRatio: 2 / 3,
    slotAspect: 510 / 345,
    bleed: 0.005,
    isBuiltin: true,
    slots: [
      { x: 76 / 1200, y: 360 / 1800, w: 504 / 1200, h: 345 / 1800 },
      { x: 620 / 1200, y: 360 / 1800, w: 504 / 1200, h: 345 / 1800 },
      { x: 76 / 1200, y: 755 / 1800, w: 504 / 1200, h: 345 / 1800 },
      { x: 620 / 1200, y: 755 / 1800, w: 504 / 1200, h: 345 / 1800 }
    ]
  }
];

const imageCache = new Map();

/**
 * Menggambar ornamen Pasar Malam PSTORE untuk variasi frame bawaan (1200x1800 transparan di slot foto)
 */
function generateProceduralPasarMalamFrame(variant, slots) {
  const W = 1200;
  const H = 1800;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Palet warna sesuai tema Pasar Malam
  const palettes = {
    'carnival-4': {
      skyTop: '#070D1F',
      skyBot: '#131E3D',
      marqueeBg: '#8E1118',
      marqueeBorder: '#FFB800',
      slotStroke: '#C81D25',
      accent: '#FFD54F',
      title: 'TAMAN HIBURAN',
      sub: 'GRATIS PSTORE'
    },
    'golden-3': {
      skyTop: '#0B091A',
      skyBot: '#1E1535',
      marqueeBg: '#1D1338',
      marqueeBorder: '#FFC93C',
      slotStroke: '#FFB800',
      accent: '#FFE082',
      title: 'TAMAN HIBURAN',
      sub: 'GRATIS PSTORE'
    },
    'royal-4-landscape': {
      skyTop: '#081226',
      skyBot: '#17284A',
      marqueeBg: '#9E1920',
      marqueeBorder: '#FFC107',
      slotStroke: '#E53935',
      accent: '#FFE082',
      title: 'TAMAN HIBURAN',
      sub: 'GRATIS PSTORE'
    }
  };
  const pal = palettes[variant] || palettes['carnival-4'];

  // 1. Background langit malam berbintang
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, pal.skyTop);
  bgGrad.addColorStop(1, pal.skyBot);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Bintang-bintang berkilau
  ctx.fillStyle = '#FFE58F';
  const stars = [
    [95, 70, 5], [220, 45, 7], [340, 95, 4], [890, 55, 6], [1040, 80, 7],
    [1120, 145, 5], [75, 165, 6], [980, 185, 4], [150, 1480, 5], [1060, 1440, 6],
    [600, 1340, 5], [310, 1390, 4], [880, 1380, 5]
  ];
  for (const [sx, sy, sr] of stars) {
    drawFourPointStar(ctx, sx, sy, sr * 2.4, sr * 0.65);
  }

  // 2. Bingkai luar lampu marquee pasar malam
  ctx.save();
  roundRectPath(ctx, 26, 220, W - 52, H - 256, 56);
  ctx.strokeStyle = pal.slotStroke;
  ctx.lineWidth = 28;
  ctx.stroke();
  ctx.strokeStyle = '#5B0B10';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.restore();

  // Bohlam lampu sekeliling frame luar
  drawMarqueeBulbsRect(ctx, 26, 220, W - 52, H - 256, 62);

  // 3. Bendera karnaval (bunting) kiri & kanan atas
  drawCarnivalBunting(ctx, 0, 85, 340, 155, ['#FFF3D6', '#D32F2F', '#FFB300']);
  drawCarnivalBunting(ctx, W, 85, W - 340, 155, ['#FFF3D6', '#D32F2F', '#FFB300']);

  // Kabel lampu gantung atas
  drawHangingStringLights(ctx, 0, 55, 370, 12);
  drawHangingStringLights(ctx, W, 55, W - 370, 12);

  // 4. Tenda sirkus puncak & Papan Marquee Header
  drawCircusTopTent(ctx, W / 2, 22, 220, 85);

  ctx.save();
  roundRectPath(ctx, 210, 78, W - 420, 168, 84);
  ctx.fillStyle = pal.marqueeBg;
  ctx.shadowColor = 'rgba(255, 184, 0, 0.45)';
  ctx.shadowBlur = 28;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 10;
  ctx.strokeStyle = pal.marqueeBorder;
  ctx.stroke();
  ctx.restore();

  // Bohlam kecil di papan judul
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const bx = W / 2 + Math.cos(angle) * ((W - 440) / 2);
    const by = 162 + Math.sin(angle) * 74;
    drawGlowBulb(ctx, bx, by, 7);
  }

  // Judul Pasar Malam PSTORE
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFF8E7';
  ctx.font = '900 62px "Trebuchet MS", "Segoe UI", sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowOffsetY = 4;
  ctx.fillText(pal.title, W / 2, 154);

  // Pita bawah PSTORE
  roundRectPath(ctx, W / 2 - 210, 178, 420, 58, 22);
  ctx.fillStyle = '#6A0B10';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#FFC93C';
  ctx.stroke();

  ctx.fillStyle = '#FFE082';
  ctx.font = '800 30px "Segoe UI", sans-serif';
  ctx.fillText('★  ' + pal.sub + '  ★', W / 2, 217);
  ctx.restore();

  // Tiket emas dekoratif kiri & kanan
  drawGoldenTicket(ctx, 118, 212, -0.24);
  drawGoldenTicket(ctx, W - 118, 212, 0.24);

  // 5. Dekorasi Bawah: Bianglala, Tenda PSTORE, Pagar Karnaval
  drawBottomCarnivalScene(ctx, W, H, variant);

  // 6. Lubangi (punch out) slot foto menjadi transparan murni + bingkai slot
  for (const s of slots) {
    const sx = Math.round(s.x * W);
    const sy = Math.round(s.y * H);
    const sw = Math.round(s.w * W);
    const sh = Math.round(s.h * H);
    const radius = 34;

    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    roundRectPath(ctx, sx, sy, sw, sh, radius);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.restore();

    // Garis border slot tajam di sekeliling lubang transparan
    ctx.save();
    roundRectPath(ctx, sx, sy, sw, sh, radius);
    ctx.lineWidth = 12;
    ctx.strokeStyle = pal.slotStroke;
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#FFD54F';
    ctx.stroke();
    ctx.restore();
  }

  // Gambar sedikit ornamen balon/bianglala di depan sudut bawah agar berlayer 3D cantik!
  drawForegroundOverlapProps(ctx, W, H);

  return c.toDataURL('image/png');
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawFourPointStar(ctx, cx, cy, outerR, innerR) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawGlowBulb(ctx, x, y, r) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 2.3);
  g.addColorStop(0, '#FFFDE7');
  g.addColorStop(0.45, '#FFD54F');
  g.addColorStop(1, 'rgba(255, 160, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFF9C4';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMarqueeBulbsRect(ctx, x, y, w, h, step) {
  for (let px = x + 44; px <= x + w - 44; px += step) {
    drawGlowBulb(ctx, px, y, 8);
    drawGlowBulb(ctx, px, y + h, 8);
  }
  for (let py = y + 54; py <= y + h - 54; py += step) {
    drawGlowBulb(ctx, x, py, 8);
    drawGlowBulb(ctx, x + w, py, 8);
  }
}

function drawHangingStringLights(ctx, x1, y1, x2, y2) {
  ctx.save();
  ctx.strokeStyle = '#FFB300';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + 45, x2, y2);
  ctx.stroke();
  for (let t = 0.15; t <= 0.88; t += 0.18) {
    const u = 1 - t;
    const cx = (x1 + x2) / 2;
    const cy = Math.max(y1, y2) + 45;
    const bx = u * u * x1 + 2 * u * t * cx + t * t * x2;
    const by = u * u * y1 + 2 * u * t * cy + t * t * y2 + 8;
    drawGlowBulb(ctx, bx, by, 8);
  }
  ctx.restore();
}

function drawCarnivalBunting(ctx, x1, y1, x2, y2, colors) {
  ctx.save();
  const steps = 5;
  for (let i = 0; i < steps; i++) {
    const t1 = i / steps;
    const t2 = (i + 1) / steps;
    const ax = x1 + (x2 - x1) * t1;
    const ay = y1 + (y2 - y1) * t1;
    const bx = x1 + (x2 - x1) * t2;
    const by = y1 + (y2 - y1) * t2;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2 + 54;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineTo(mx, my);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#FFD54F';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function drawCircusTopTent(ctx, cx, topY, halfW, h) {
  ctx.save();
  const stripes = 6;
  for (let i = 0; i < stripes; i++) {
    const xL = cx - halfW + (i * (halfW * 2)) / stripes;
    const xR = cx - halfW + ((i + 1) * (halfW * 2)) / stripes;
    ctx.fillStyle = i % 2 === 0 ? '#D32F2F' : '#FFF3E0';
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(xL, topY + h);
    ctx.lineTo(xR, topY + h);
    ctx.closePath();
    ctx.fill();
  }
  // Bendera puncak
  ctx.strokeStyle = '#FFD54F';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx, topY - 18);
  ctx.lineTo(cx, topY + 4);
  ctx.stroke();
  ctx.fillStyle = '#E53935';
  ctx.beginPath();
  ctx.moveTo(cx, topY - 18);
  ctx.lineTo(cx + 38, topY - 10);
  ctx.lineTo(cx, topY - 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawGoldenTicket(ctx, cx, cy, angle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  roundRectPath(ctx, -46, -26, 92, 52, 10);
  ctx.fillStyle = '#FFC93C';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#B26A00';
  ctx.stroke();
  ctx.fillStyle = '#B71C1C';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★ VIP ★', 0, 8);
  ctx.restore();
}

function drawBottomCarnivalScene(ctx, W, H, variant) {
  const baseTop = variant === 'royal-4-landscape' ? 1175 : 1515;

  // Tirai pagar sirkus merah-krem di bawah tengah
  ctx.save();
  const stripeW = 48;
  for (let x = 60; x < W - 60; x += stripeW) {
    ctx.fillStyle = Math.floor(x / stripeW) % 2 === 0 ? '#B71C1C' : '#FFE8C2';
    ctx.fillRect(x, H - 155, stripeW, 130);
  }
  ctx.fillStyle = '#FFB300';
  ctx.fillRect(50, H - 165, W - 100, 14);
  ctx.restore();

  // Bianglala besar (Ferris Wheel) di kanan bawah
  const fx = W - 210;
  const fy = baseTop + 70;
  const fr = 155;
  ctx.save();
  ctx.strokeStyle = '#FFB800';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(fx, fy, fr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(fx, fy, fr * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const gx = fx + Math.cos(a) * fr;
    const gy = fy + Math.sin(a) * fr;
    ctx.strokeStyle = '#FFD54F';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(gx, gy);
    ctx.stroke();

    // Gondola bianglala
    roundRectPath(ctx, gx - 18, gy - 12, 36, 28, 8);
    ctx.fillStyle = i % 2 === 0 ? '#D32F2F' : '#FFB300';
    ctx.fill();
  }
  ctx.restore();

  // Booth PSTORE kiri bawah
  const bx = 175;
  const by = H - 230;
  ctx.save();
  ctx.fillStyle = '#6D0910';
  ctx.fillRect(bx - 125, by, 250, 195);
  ctx.strokeStyle = '#FFB800';
  ctx.lineWidth = 7;
  ctx.strokeRect(bx - 125, by, 250, 195);

  // Atap tenda booth
  for (let i = 0; i < 6; i++) {
    const x1 = bx - 140 + i * 46.6;
    ctx.fillStyle = i % 2 === 0 ? '#D32F2F' : '#FFF3E0';
    ctx.beginPath();
    ctx.moveTo(bx, by - 95);
    ctx.lineTo(x1, by);
    ctx.lineTo(x1 + 46.6, by);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 38px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PSTORE', bx, by + 95);
  ctx.fillStyle = '#FFE082';
  ctx.font = '700 18px "Segoe UI", sans-serif';
  ctx.fillText('TAMAN HIBURAN', bx, by + 132);
  ctx.restore();

  if (variant === 'royal-4-landscape') {
    ctx.save();
    roundRectPath(ctx, W / 2 - 280, 1210, 560, 130, 32);
    ctx.fillStyle = 'rgba(142, 17, 24, 0.94)';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#FFC93C';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFF8E1';
    ctx.font = '900 34px "Segoe UI", sans-serif';
    ctx.fillText('TAMAN HIBURAN GRATIS', W / 2, 1266);
    ctx.fillStyle = '#FFD54F';
    ctx.font = '800 26px "Segoe UI", sans-serif';
    ctx.fillText('PSTORE', W / 2, 1312);
    ctx.restore();
  }
}

function drawForegroundOverlapProps(ctx, W, H) {
  // Balon karnaval sudut kiri bawah
  ctx.save();
  const balloons = [
    { x: 52, y: H - 370, rx: 36, ry: 46, color: '#FFF0D4' },
    { x: 96, y: H - 332, rx: 34, ry: 43, color: '#D32F2F' }
  ];
  for (const b of balloons) {
    ctx.strokeStyle = '#FFE082';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y + b.ry);
    ctx.lineTo(b.x + 12, b.y + b.ry + 65);
    ctx.stroke();

    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.ellipse(b.x, b.y, b.rx, b.ry, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.beginPath();
    ctx.ellipse(b.x - b.rx * 0.32, b.y - b.ry * 0.28, b.rx * 0.22, b.ry * 0.32, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Memuat objek HTMLImageElement untuk sebuah frame dan menyimpannya di cache
 */
export async function loadFrameImage(frame) {
  if (imageCache.has(frame.id)) {
    return imageCache.get(frame.id);
  }
  let src = frame.src || frame.dataUrl;
  if (!src && frame.procedural) {
    src = generateProceduralPasarMalamFrame(frame.procedural, frame.slots);
    frame.src = src;
  }
  const img = new Image();
  img.decoding = 'async';
  const loaded = await new Promise((resolve, reject) => {
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(new Error(`Gagal memuat frame ${frame.name}: ${err?.message || ''}`));
    img.src = src;
  });
  imageCache.set(frame.id, loaded);
  return loaded;
}

/**
 * AUTO-DETECTOR SLOT FRAME CANVA:
 * Mendeteksi otomatis kotak-kotak foto dari gambar frame Canva yang diupload user:
 * - Mendukung PNG transparan (Canva Pro Transparent Background)
 * - Mendukung PNG/JPG non-transparan dengan kotak putih (#FFFFFF) dari Canva Free
 *   dan otomatis melubangi kotak putih tersebut menjadi transparan murni!
 */
export async function analyzeUploadedCanvaFrame(fileOrDataUrl, customName = '') {
  const rawUrl = typeof fileOrDataUrl === 'string'
    ? fileOrDataUrl
    : await readFileAsDataURL(fileOrDataUrl);

  const img = new Image();
  await new Promise((res, rej) => {
    img.onload = res;
    img.onerror = rej;
    img.src = rawUrl;
  });

  const natW = img.naturalWidth;
  const natH = img.naturalHeight;

  // Analisis cepat pada resolusi downsample (~360px lebar)
  const scanW = Math.min(380, natW);
  const scanH = Math.max(120, Math.round((scanW * natH) / natW));
  const scanCanvas = document.createElement('canvas');
  scanCanvas.width = scanW;
  scanCanvas.height = scanH;
  const sctx = scanCanvas.getContext('2d', { willReadFrequently: true });
  sctx.drawImage(img, 0, 0, scanW, scanH);
  const imgData = sctx.getImageData(0, 0, scanW, scanH).data;

  // 1. Cari komponen transparan terlebih dahulu
  let slots = findPhotoSlotComponents(imgData, scanW, scanH, 'transparent');
  let finalDataUrl = rawUrl;
  let knockedOutWhite = false;

  // 2. Jika tidak ada slot transparan (misal export Canva Free dengan kotak putih),
  //    cari kotak putih interior dan lubangi otomatis menjadi PNG transparan!
  if (slots.length === 0) {
    const whiteSlots = findPhotoSlotComponents(imgData, scanW, scanH, 'white');
    if (whiteSlots.length > 0) {
      slots = whiteSlots;
      finalDataUrl = punchOutWhiteSlotsToTransparentPNG(img, slots);
      knockedOutWhite = true;
    }
  }

  // Fallback aman jika desain sangat tidak standar: default 1 slot tengah
  if (slots.length === 0) {
    slots = [{ x: 0.08, y: 0.18, w: 0.84, h: 0.64 }];
  }

  // Urutkan baris atas ke bawah, lalu kolom kiri ke kanan
  slots = sortSlotsReadingOrder(slots);

  // Hitung rata-rata rasio aspek slot
  const avgSlotAspect =
    slots.reduce((acc, s) => acc + (s.w * natW) / (s.h * natH), 0) / slots.length;

  const cleanName =
    customName.trim() ||
    (typeof fileOrDataUrl !== 'string' && fileOrDataUrl?.name
      ? fileOrDataUrl.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')
      : 'Custom Frame Canva');

  return {
    id: 'custom-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
    name: cleanName,
    subtitle: `${slots.length} Pose • Custom Canva${knockedOutWhite ? ' (Auto-Cutout)' : ''}`,
    badge: `${slots.length} FOTO`,
    dataUrl: finalDataUrl,
    aspectRatio: natW / natH,
    slotAspect: avgSlotAspect,
    bleed: 0.0055,
    isBuiltin: false,
    slots
  };
}

function findPhotoSlotComponents(data, W, H, mode) {
  const total = W * H;
  const visited = new Uint8Array(total);
  const minArea = Math.floor(total * 0.018); // minimal 1.8% luas frame

  const matches = (idx) => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const a = data[o + 3];
    if (mode === 'transparent') {
      return a < 185;
    }
    return a >= 210 && r >= 242 && g >= 242 && b >= 242;
  };

  const candidates = [];
  const stack = [];

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const startIdx = y * W + x;
      if (visited[startIdx] || !matches(startIdx)) continue;

      let minX = x, maxX = x, minY = y, maxY = y;
      let count = 0;
      let touchesOuterEdge = false;

      visited[startIdx] = 1;
      stack.push(startIdx);

      while (stack.length > 0) {
        const cur = stack.pop();
        const cy = (cur / W) | 0;
        const cx = cur - cy * W;
        count++;

        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        if (cx === 0 || cy === 0 || cx === W - 1 || cy === H - 1) {
          touchesOuterEdge = true;
        }

        if (cx + 1 < W) {
          const ni = cur + 1;
          if (!visited[ni] && matches(ni)) { visited[ni] = 1; stack.push(ni); }
        }
        if (cx - 1 >= 0) {
          const ni = cur - 1;
          if (!visited[ni] && matches(ni)) { visited[ni] = 1; stack.push(ni); }
        }
        if (cy + 1 < H) {
          const ni = cur + W;
          if (!visited[ni] && matches(ni)) { visited[ni] = 1; stack.push(ni); }
        }
        if (cy - 1 >= 0) {
          const ni = cur - W;
          if (!visited[ni] && matches(ni)) { visited[ni] = 1; stack.push(ni); }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const boxArea = bw * bh;
      const fillRatio = count / boxArea;

      // Abaikan background putih penuh di sekeliling gambar luar
      if (mode === 'white' && touchesOuterEdge && boxArea > total * 0.6) continue;
      // Abaikan sudut luar frame transparan yang bukan kotak foto
      if (touchesOuterEdge && fillRatio < 0.45) continue;

      if (count >= minArea && fillRatio >= 0.52 && bw >= W * 0.14 && bh >= H * 0.08) {
        candidates.push({
          minX, minY, maxX, maxY,
          x: minX / W,
          y: minY / H,
          w: bw / W,
          h: bh / H,
          area: boxArea
        });
      }
    }
  }

  // Buang komponen kecil yang berada di dalam bounding box slot yang lebih besar
  return candidates.filter((c, idx) => {
    return !candidates.some((other, oIdx) => {
      if (idx === oIdx || other.area <= c.area) return false;
      const ix1 = Math.max(c.minX, other.minX);
      const iy1 = Math.max(c.minY, other.minY);
      const ix2 = Math.min(c.maxX, other.maxX);
      const iy2 = Math.min(c.maxY, other.maxY);
      if (ix2 <= ix1 || iy2 <= iy1) return false;
      const inter = (ix2 - ix1) * (iy2 - iy1);
      return inter / ((c.maxX - c.minX) * (c.maxY - c.minY)) > 0.75;
    });
  }).map(({ x, y, w, h }) => ({ x, y, w, h }));
}

function punchOutWhiteSlotsToTransparentPNG(img, slots) {
  const maxDim = 1800;
  let W = img.naturalWidth;
  let H = img.naturalHeight;
  if (Math.max(W, H) > maxDim) {
    const scale = maxDim / Math.max(W, H);
    W = Math.round(W * scale);
    H = Math.round(H * scale);
  }
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, W, H);

  const imgData = ctx.getImageData(0, 0, W, H);
  const d = imgData.data;

  for (const s of slots) {
    const x0 = Math.max(0, Math.floor(s.x * W));
    const y0 = Math.max(0, Math.floor(s.y * H));
    const x1 = Math.min(W - 1, Math.ceil((s.x + s.w) * W));
    const y1 = Math.min(H - 1, Math.ceil((s.y + s.h) * H));

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const o = (y * W + x) * 4;
        const minChannel = Math.min(d[o], d[o + 1], d[o + 2]);
        if (minChannel >= 242) {
          d[o + 3] = 0;
        } else if (minChannel >= 218) {
          // Soft anti-alias feathering di tepi garis frame
          const alphaFactor = (242 - minChannel) / 24;
          d[o + 3] = Math.round(d[o + 3] * alphaFactor);
        }
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return c.toDataURL('image/png');
}

export function sortSlotsReadingOrder(slots) {
  const copy = [...slots];
  copy.sort((a, b) => a.y - b.y);
  const rows = [];
  for (const s of copy) {
    const cy = s.y + s.h / 2;
    const matchedRow = rows.find((r) => Math.abs(r.cy - cy) < Math.min(r.avgH, s.h) * 0.45);
    if (matchedRow) {
      matchedRow.items.push(s);
      matchedRow.cy =
        matchedRow.items.reduce((sum, it) => sum + it.y + it.h / 2, 0) / matchedRow.items.length;
    } else {
      rows.push({ cy, avgH: s.h, items: [s] });
    }
  }
  rows.sort((a, b) => a.cy - b.cy);
  const ordered = [];
  for (const r of rows) {
    r.items.sort((a, b) => a.x - b.x);
    ordered.push(...r.items);
  }
  return ordered;
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.readAsDataURL(file);
  });
}

/**
 * MERENDER HASIL AKHIR / PREVIEW STRIP 4R:
 * - Setiap foto digambar menggunakan center-crop (object-fit: cover) agar 100% proporsional
 *   dan pas masuk ke slot frame tanpa gepeng!
 * - Frame Canva digambar di layer paling atas sehingga balon, bianglala, & border melapisi foto dengan rapi.
 */
export async function composeStripToCanvas({
  frame,
  photos,
  targetCanvas = null,
  mode = 'preview', // 'preview' (600x900) | 'export' (1600x2400)
  activeSlotIndex = -1
}) {
  const frameImg = await loadFrameImage(frame);
  const aspect = frame.aspectRatio || frameImg.naturalWidth / frameImg.naturalHeight || 2 / 3;

  const baseHeight = mode === 'export' ? 2400 : 840;
  const H = baseHeight;
  const W = Math.round(H * aspect);

  const canvas = targetCanvas || (mode === 'export' ? sharedExportCanvas : sharedPreviewCanvas);
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }

  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Latar dasar gelap
  ctx.fillStyle = '#0B1023';
  ctx.fillRect(0, 0, W, H);

  const bleed = typeof frame.bleed === 'number' ? frame.bleed : 0.005;

  // 1. Gambar setiap foto ke dalam slot masing-masing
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
      // Placeholder slot kosong saat preview live
      const g = ctx.createLinearGradient(bx, by, bx, by + bh);
      g.addColorStop(0, idx === activeSlotIndex ? '#2A1832' : '#161D35');
      g.addColorStop(1, idx === activeSlotIndex ? '#431B26' : '#0E1324');
      ctx.fillStyle = g;
      ctx.fillRect(bx, by, bw, bh);

      ctx.fillStyle = idx === activeSlotIndex ? '#FFD54F' : 'rgba(255, 232, 180, 0.35)';
      ctx.font = `800 ${Math.round(bh * 0.22)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`#${idx + 1}`, bx + bw / 2, by + bh / 2);
    }
    ctx.restore();
  });

  // 2. Gambar Frame Canva di ATAS foto (agar border merah, balon, bianglala menutup tepi foto)
  ctx.drawImage(frameImg, 0, 0, W, H);

  return canvas;
}

/**
 * Menggambar source (HTMLCanvasElement / HTMLImageElement / ImageBitmap) secara object-fit: cover
 */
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

/**
 * Penyimpanan IndexedDB lokal di iPad untuk Custom Frame Canva tambahan
 * (Kapasitas besar puluhan MB, 100% offline-safe, tidak penuh seperti localStorage!)
 */
function openFramesDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadSavedCustomFrames() {
  try {
    const db = await openFramesDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveCustomFrameToDB(frameObj) {
  const db = await openFramesDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(frameObj);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteCustomFrameFromDB(frameId) {
  imageCache.delete(frameId);
  const db = await openFramesDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(frameId);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Memuat otomatis semua file PNG/JPG Canva tambahan yang ditaruh di folder assets/frames/
 * (melalui assets/frames/manifest.json yang di-generate saat npm run dev / npm run build Vercel).
 */
export async function loadFolderCanvaFrames() {
  try {
    const res = await fetch('./assets/frames/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return [];
    const payload = await res.json();
    const list = Array.isArray(payload?.frames) ? payload.frames : [];

    const extraFolderFrames = [];
    for (const item of list) {
      // taman-hiburan-pstore-6.png sudah terdaftar presisi di BUILTIN_FRAMES[0]
      if (item.filename === 'taman-hiburan-pstore-6.png') continue;

      try {
        const analyzed = await analyzeUploadedCanvaFrame(item.src, item.name);
        analyzed.id = item.id;
        analyzed.badge = `${analyzed.slots.length} FOTO`;
        analyzed.subtitle = `${analyzed.slots.length} Foto`;
        analyzed.isBuiltin = true;
        analyzed.isFromAssetsFolder = true;
        // Gunakan src langsung jika gambar sudah PNG transparan (hemat memori)
        if (!analyzed.subtitle.includes('Auto-Cutout')) {
          analyzed.src = item.src;
          delete analyzed.dataUrl;
        }
        extraFolderFrames.push(analyzed);
      } catch (err) {
        console.warn('Gagal menganalisis frame di assets/frames/:', item.filename, err);
      }
    }
    return extraFolderFrames;
  } catch {
    return [];
  }
}

export function clearCachedFrameImage(frameId) {
  imageCache.delete(frameId);
}
