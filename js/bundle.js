// Dibuat dari file-file di js/ (gabungan tanpa ES module)
(function () {
var M = {};
// ===== audio-fx.js =====
M['audio-fx'] = (function () {
'use strict';
/**
 * PSbooth - Web Audio Sound Effects (100% Offline, Tanpa File MP3 Eksternal)
 * Memberikan bunyi countdown "tit.. tit.. tit.." dan suara jepretan kamera studio yang renyah di iPad.
 */

let audioCtx = null;

function ensureAudioContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function unlockAudio() {
  ensureAudioContext();
}

function playCountdownTick(isFinalBeat = false) {
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(isFinalBeat ? 1046.5 : 659.25, now); // C6 atau E5

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.16, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, now + (isFinalBeat ? 0.16 : 0.095));

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + 0.18);
}

function playShutterSound() {
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // White noise burst untuk suara mekanik kamera
  const bufferSize = Math.floor(ctx.sampleRate * 0.085);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1800, now);
  filter.Q.setValueAtTime(0.9, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.28, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);

  // Klik kedua shutter ("ka-chik!")
  const osc = ctx.createOscillator();
  const cGain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(420, now + 0.035);
  osc.frequency.exponentialRampToValueAtTime(140, now + 0.08);
  cGain.gain.setValueAtTime(0.18, now + 0.035);
  cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
  osc.connect(cGain);
  cGain.connect(ctx.destination);
  osc.start(now + 0.035);
  osc.stop(now + 0.09);
}

function playSuccessChime() {
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6 fanfare pasar malam!
  notes.forEach((freq, i) => {
    const t = ctx.currentTime + i * 0.075;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.14, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  });
}

return { unlockAudio, playCountdownTick, playShutterSound, playSuccessChime };
})();
// ===== frame-engine.js =====
M['frame-engine'] = (function () {
'use strict';
/**
 * Smart Frame Engine — Khusus 3 Frame Resmi Canva PSTORE
 * 1. Taman Hiburan PSTORE (6 Foto • 4R)
 * 2. Taman Bahagia PSTORE (6 Foto • 4R)
 * 3. Taman Hiburan Strip (3 Foto • Strip)
 */

const sharedPreviewCanvas = document.createElement('canvas');
const sharedExportCanvas = document.createElement('canvas');

const BUILTIN_FRAMES = [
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

async function loadFrameImage(frame) {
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
async function composeStripToCanvas({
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

function drawImageCover(ctx, source, dx, dy, dw, dh) {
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

return { BUILTIN_FRAMES, loadFrameImage, composeStripToCanvas, drawImageCover };
})();
// ===== gpu-pipeline.js =====
M['gpu-pipeline'] = (function () {
'use strict';
/**
 * PSbooth - Professional WebGL GPU Camera Pipeline
 *
 * Fitur Utama:
 * 1. Crowd-Safe Beautify (Skin-Tone-Aware Edge-Preserving Bilateral Surface Blur + Studio Radiance)
 *    -> Bekerja otomatis di seluruh piksel kulit pada layar tanpa bergantung pada kotak face-tracking!
 *    -> Mau 1 orang atau 12 orang berdesakan, miring, tutup pipi, posisi bebas: SEMUA tetap halus,
 *       sementara mata, alis, rambut, bibir, dan teks tetap tajam (60 FPS stabil di iPad).
 * 2. 8 Filter Photobooth Profesional (Original, Brighten, Soft, Warm, Cool, Retro, B&W, Sweet Peach)
 * 3. Arsitektur Zero-Memory-Leak + Auto Recovery WebGL Context untuk pemakaian nonstop seharian.
 */

const PHOTOBOOTH_FILTERS = [
  {
    id: 'original',
    code: 0,
    name: 'Original',
    desc: 'Natural Studio',
    swatch: 'linear-gradient(135deg, #f8e8d8 0%, #c9a78e 100%)'
  },
  {
    id: 'brighten',
    code: 1,
    name: 'Brighten',
    desc: 'Cerah Bersih',
    swatch: 'linear-gradient(135deg, #ffffff 0%, #ffe9d6 55%, #ffd5c2 100%)'
  },
  {
    id: 'soft',
    code: 2,
    name: 'Soft',
    desc: 'Dreamy Glow',
    swatch: 'linear-gradient(135deg, #fff4f8 0%, #ebd6e8 55%, #d6c4e0 100%)'
  },
  {
    id: 'warm',
    code: 3,
    name: 'Warm',
    desc: 'Golden Malam',
    swatch: 'linear-gradient(135deg, #ffe29f 0%, #ffa99f 55%, #ff719a 100%)'
  },
  {
    id: 'cool',
    code: 4,
    name: 'Cool',
    desc: 'Porcelain Fresh',
    swatch: 'linear-gradient(135deg, #e0f4ff 0%, #b8dcff 55%, #9bb8f5 100%)'
  },
  {
    id: 'retro',
    code: 5,
    name: 'Retro',
    desc: '90s Film',
    swatch: 'linear-gradient(135deg, #f6d365 0%, #c79060 55%, #5f4b3b 100%)'
  },
  {
    id: 'bw',
    code: 6,
    name: 'B&W',
    desc: 'Classic Mono',
    swatch: 'linear-gradient(135deg, #f5f5f5 0%, #8e8e8e 50%, #1c1c1c 100%)'
  },
  {
    id: 'rosy',
    code: 7,
    name: 'Peach',
    desc: 'Korean Rosy',
    swatch: 'linear-gradient(135deg, #ffe6eb 0%, #ffb8c9 55%, #f395ad 100%)'
  }
];

const VERTEX_SHADER_SRC = `
  attribute vec2 a_pos;
  attribute vec2 a_uv;
  uniform float u_mirror;
  uniform vec2 u_cropScale;
  varying vec2 v_uv;

  void main() {
    gl_Position = vec4(a_pos, 0.0, 1.0);
    // Center-crop UV sesuai rasio slot frame agar tampilan live 100% sama dengan hasil masuk frame!
    vec2 centered = (a_uv - 0.5) * u_cropScale + 0.5;
    if (u_mirror > 0.5) {
      centered.x = 1.0 - centered.x;
    }
    v_uv = centered;
  }
`;

const FRAGMENT_SHADER_SRC = `
  precision mediump float;
  varying vec2 v_uv;
  uniform sampler2D u_tex;
  uniform vec2 u_texel;
  uniform float u_beautify;   // 0.0 = off, >0.0 = kekuatan beautify (misal 0.75)
  uniform int u_filter;       // 0..7
  uniform float u_time;

  // Hitung kemungkinan piksel kulit (YCbCr + Warmth) yang inklusif untuk semua warna kulit Indonesia
  float computeSkinMask(vec3 rgb) {
    float y  = dot(rgb, vec3(0.299, 0.587, 0.114));
    float cb = (rgb.b - y) * 0.564 + 0.5;
    float cr = (rgb.r - y) * 0.713 + 0.5;

    // Rentang YCbCr kulit manusia diperhalus dengan smoothstep agar transisi sangat natural
    float cbMask = smoothstep(0.24, 0.33, cb) * (1.0 - smoothstep(0.49, 0.57, cb));
    float crMask = smoothstep(0.51, 0.56, cr) * (1.0 - smoothstep(0.71, 0.79, cr));
    float yMask  = smoothstep(0.08, 0.18, y) * (1.0 - smoothstep(0.93, 0.99, y));
    float warmDominance = smoothstep(-0.03, 0.06, rgb.r - rgb.b);

    return clamp(cbMask * crMask * yMask * warmDominance * 1.25, 0.0, 1.0);
  }

  // Soft S-curve untuk kontras ala kamera studio
  vec3 applySCurve(vec3 c, float amount) {
    vec3 curved = c * c * (3.0 - 2.0 * c);
    return mix(c, curved, amount);
  }

  // Hash ringan untuk efek fine grain di filter Retro
  float randHash(vec2 co) {
    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
  }

  void main() {
    vec3 base = texture2D(u_tex, v_uv).rgb;
    vec3 col = base;

    // =========================================================================
    // 1. CROWD-SAFE GPU BEAUTIFY (Edge-Preserving Bilateral Skin Smoothing)
    //    Menghaluskan tekstur kulit untuk SEMUA orang di posisi mana saja,
    //    tanpa mengaburkan mata, alis, bibir, maupun rambut!
    // =========================================================================
    float skinMask = 0.0;
    if (u_beautify > 0.01) {
      skinMask = computeSkinMask(base);
      // Tetap berikan sedikit denoise halus global (18%) agar noise kamera low-light hilang
      float activeStrength = u_beautify * mix(0.18, 1.0, skinMask);

      vec2 step1 = u_texel * 2.1;
      vec2 step2 = u_texel * 4.4;

      vec3 sum = base * 1.6;
      float wSum = 1.6;

      // 12-tap dual-ring bilateral sampling
      vec2 offs[12];
      offs[0]  = vec2( step1.x,  0.0);
      offs[1]  = vec2(-step1.x,  0.0);
      offs[2]  = vec2( 0.0,  step1.y);
      offs[3]  = vec2( 0.0, -step1.y);
      offs[4]  = vec2( step1.x,  step1.y);
      offs[5]  = vec2(-step1.x,  step1.y);
      offs[6]  = vec2( step1.x, -step1.y);
      offs[7]  = vec2(-step1.x, -step1.y);
      offs[8]  = vec2( step2.x,  0.0);
      offs[9]  = vec2(-step2.x,  0.0);
      offs[10] = vec2( 0.0,  step2.y);
      offs[11] = vec2( 0.0, -step2.y);

      // Ambang batas edge-preserving: pori-pori & noda wajah menyatu, garis mata/rambut tetap tajam
      float sigmaColor = mix(0.085, 0.145, u_beautify);

      for (int i = 0; i < 12; i++) {
        vec3 s = texture2D(u_tex, clamp(v_uv + offs[i], 0.001, 0.999)).rgb;
        vec3 diff = s - base;
        float dist2 = dot(diff, diff);
        float spatialW = (i < 8) ? 0.92 : 0.58;
        float rangeW = exp(-dist2 / (2.0 * sigmaColor * sigmaColor));
        float w = spatialW * rangeW;
        sum += s * w;
        wSum += w;
      }

      vec3 smoothed = sum / wSum;
      col = mix(base, smoothed, clamp(activeStrength * 0.92, 0.0, 0.92));

      // Studio Complexion Radiance: angkat sedikit bayangan wajah & cerahkan rona kulit alami
      float skinLift = skinMask * u_beautify;
      vec3 radiant = pow(max(col, vec3(0.0001)), vec3(0.93));
      // Sedikit rona sehat agar wajah tidak pucat di bawah lampu
      radiant.r = min(1.0, radiant.r * 1.018);
      radiant.b = min(1.0, radiant.b * 1.008);
      col = mix(col, radiant, skinLift * 0.52);
    }

    // =========================================================================
    // 2. PROFESSIONAL PHOTOBOOTH COLOR GRADING FILTERS
    // =========================================================================
    if (u_filter == 1) {
      // BRIGHTEN (Korean Studio Milk-Skin: cerah bersih, shadow terangkat lembut, highlight creamy)
      col = pow(max(col, vec3(0.0001)), vec3(0.84));
      col = col * 1.05;
      col = applySCurve(clamp(col, 0.0, 1.0), 0.18);
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, 1.05);
      col += vec3(0.015, 0.012, 0.016);
    }
    else if (u_filter == 2) {
      // SOFT (100% Tajam Tanpa Blur Spasial: soft pastel studio tone curve, highlight halus, shadow lembut)
      col = pow(max(col, vec3(0.0001)), vec3(0.89));
      // Redam highlight berlebih secara halus tanpa mengaburkan detail wajah/mata
      col = col / (1.0 + max(col - 0.78, vec3(0.0)) * 0.38);
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, 0.93);
      // Sentuhan rona creamy pastel lembut
      col.r = min(1.0, col.r * 1.025 + 0.012);
      col.g = min(1.0, col.g * 1.010 + 0.008);
      col.b = min(1.0, col.b * 1.018 + 0.014);
      col = mix(vec3(0.025), vec3(0.985), clamp(col, 0.0, 1.0));
    }
    else if (u_filter == 3) {
      // WARM (Golden Pasar Malam: hangat keemasan, skin tone madu, kontras kaya)
      col = pow(max(col, vec3(0.0001)), vec3(0.92));
      col.r = min(1.0, col.r * 1.075 + 0.018);
      col.g = min(1.0, col.g * 1.022 + 0.006);
      col.b = col.b * 0.915;
      col = applySCurve(clamp(col, 0.0, 1.0), 0.24);
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, 1.08);
    }
    else if (u_filter == 4) {
      // COOL (Porcelain Editorial: dingin segar ala majalah, tetap menjaga rona sehat kulit)
      float sMask = (u_beautify > 0.01) ? skinMask : computeSkinMask(base);
      col = pow(max(col, vec3(0.0001)), vec3(0.91));
      vec3 cooled = vec3(
        col.r * 0.955,
        min(1.0, col.g * 1.015 + 0.008),
        min(1.0, col.b * 1.085 + 0.022)
      );
      // Lindungi rona kulit agar tampak porselen bersih (tidak membiru pucat)
      col = mix(cooled, vec3(col.r * 0.995 + 0.01, cooled.g, cooled.b * 0.985), sMask * 0.45);
      col = applySCurve(clamp(col, 0.0, 1.0), 0.20);
    }
    else if (u_filter == 5) {
      // RETRO (90s Analog Film: faded matte blacks, warm golden highlights, olive-teal shadows, subtle vignette)
      col = applySCurve(clamp(col, 0.0, 1.0), 0.28);
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, 0.88);
      // Split toning: shadow sedikit teal/olive hangat, highlight creamy amber
      vec3 shadowTint = vec3(0.055, 0.052, 0.038);
      vec3 highTint   = vec3(1.06, 0.99, 0.86);
      col = col * mix(vec3(0.96, 0.98, 0.95), highTint, smoothstep(0.25, 0.85, luma)) + shadowTint * (1.0 - luma);
      // Matte black floor ala film analog
      col = mix(vec3(0.055, 0.045, 0.038), vec3(0.96, 0.93, 0.86), clamp(col, 0.0, 1.0));
      // Vignette film lembut + fine grain tipis
      vec2 vigUv = v_uv - 0.5;
      float vig = 1.0 - dot(vigUv, vigUv) * 0.45;
      float grain = (randHash(v_uv * 900.0 + fract(u_time)) - 0.5) * 0.022;
      col = clamp(col * vig + grain, 0.0, 1.0);
    }
    else if (u_filter == 6) {
      // B&W (Studio Portrait Monochrome: bobot merah-oranye tinggi agar kulit wajah cerah mulus bak porselen!)
      float mono = dot(col, vec3(0.41, 0.46, 0.13));
      mono = pow(max(mono, 0.0001), 0.92);
      // Rich silver-gelatin contrast curve
      float contrastMono = mono * mono * (3.0 - 2.0 * mono);
      mono = mix(mono, contrastMono, 0.34);
      // Sedikit tone silver-warm mewah (98% murni B&W)
      col = vec3(mono * 1.005, mono, mono * 0.995);
    }
    else if (u_filter == 7) {
      // PEACH / ROSY (Korean Rosy Studio: rona pink-peach lembut favorit photobooth)
      col = pow(max(col, vec3(0.0001)), vec3(0.88));
      col.r = min(1.0, col.r * 1.06 + 0.022);
      col.g = min(1.0, col.g * 0.995 + 0.008);
      col.b = min(1.0, col.b * 1.025 + 0.016);
      col = applySCurve(clamp(col, 0.0, 1.0), 0.18);
    }
    else {
      // ORIGINAL (sedikit peningkatan kejernihan mikro studio)
      col = applySCurve(clamp(col, 0.0, 1.0), 0.08);
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

class GPUCameraPipeline {
  constructor(canvas, video) {
    this.canvas = canvas;
    this.video = video;
    this.gl = null;
    this.ctx2d = null;
    this.program = null;
    this.texture = null;
    this.uniforms = {};

    this.isMirrored = true;
    this.beautifyEnabled = true;
    this.beautifyStrength = 0.78; // Default Studio Natural Smooth
    this.filterId = 'original';
    this.filterCode = 0;
    this.targetAspect = 1.5; // Default 3:2 sesuai slot frame Taman Hiburan PSTORE

    this.running = false;
    this.hasRenderedGL = false;
    this.rafId = 0;
    this.lastVideoTime = -1;
    this.startTime = performance.now();

    this._handleContextLost = this._handleContextLost.bind(this);
    this._handleContextRestored = this._handleContextRestored.bind(this);
    this._loop = this._loop.bind(this);

    this.canvas.addEventListener('webglcontextlost', this._handleContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this._handleContextRestored, false);

    this._initWebGL();
  }

  _initWebGL() {
    const opts = {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    };

    // Prioritaskan WebGL 1 terlebih dahulu untuk kompatibilitas terbaik dengan tekstur video MediaStream di Safari iPadOS
    const gl =
      this.canvas.getContext('webgl', opts) ||
      this.canvas.getContext('experimental-webgl', opts) ||
      this.canvas.getContext('webgl2', opts);

    if (!gl) {
      this.gl = null;
      this.ctx2d = this.canvas.getContext('2d');
      return;
    }

    this.gl = gl;

    const vs = this._compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = this._compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) {
      this.gl = null;
      this.ctx2d = this.canvas.getContext('2d');
      return;
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);

    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('WebGL link fallback ke Canvas2D:', gl.getProgramInfoLog(prog));
      this.gl = null;
      return;
    }

    this.program = prog;
    gl.useProgram(prog);

    // Fullscreen quad (posisi & UV terbalik Y untuk tekstur video HTML)
    const quadData = new Float32Array([
      -1, -1,  0, 1,
       1, -1,  1, 1,
      -1,  1,  0, 0,
      -1,  1,  0, 0,
       1, -1,  1, 1,
       1,  1,  1, 0
    ]);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, quadData, gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(prog, 'a_pos');
    const aUv = gl.getAttribLocation(prog, 'a_uv');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.texture = tex;

    this.uniforms = {
      u_tex: gl.getUniformLocation(prog, 'u_tex'),
      u_mirror: gl.getUniformLocation(prog, 'u_mirror'),
      u_cropScale: gl.getUniformLocation(prog, 'u_cropScale'),
      u_texel: gl.getUniformLocation(prog, 'u_texel'),
      u_beautify: gl.getUniformLocation(prog, 'u_beautify'),
      u_filter: gl.getUniformLocation(prog, 'u_filter'),
      u_time: gl.getUniformLocation(prog, 'u_time')
    };

    gl.uniform1i(this.uniforms.u_tex, 0);
  }

  _compileShader(gl, type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('Shader compile error:', gl.getShaderInfoLog(s));
      gl.deleteShader(s);
      return null;
    }
    return s;
  }

  _handleContextLost(e) {
    e.preventDefault();
    this.lastVideoTime = -1;
  }

  _handleContextRestored() {
    this._initWebGL();
    this.lastVideoTime = -1;
  }

  setFilter(filterId) {
    const found = PHOTOBOOTH_FILTERS.find((f) => f.id === filterId) || PHOTOBOOTH_FILTERS[0];
    this.filterId = found.id;
    this.filterCode = found.code;
    this.forceRedraw();
  }

  setBeautify(enabled, strength = this.beautifyStrength) {
    this.beautifyEnabled = Boolean(enabled);
    if (typeof strength === 'number') {
      this.beautifyStrength = Math.max(0.2, Math.min(1.0, strength));
    }
    this.forceRedraw();
  }

  setMirrored(mirrored) {
    this.isMirrored = Boolean(mirrored);
    this.forceRedraw();
  }

  setTargetAspect(aspect) {
    if (aspect && Number.isFinite(aspect) && aspect > 0.2) {
      this.targetAspect = aspect;
      this._syncCanvasResolution();
      this.forceRedraw();
    }
  }

  forceRedraw() {
    this.lastVideoTime = -1;
  }

  _syncCanvasResolution() {
    const vw = this.video.videoWidth || 1280;
    const vh = this.video.videoHeight || 720;
    // Gunakan resolusi tinggi tajam namun aman untuk memori GPU iPad
    const baseH = Math.min(1080, Math.max(720, vh));
    let outW = Math.round(baseH * this.targetAspect);
    let outH = baseH;
    if (outW > 1620) {
      outW = 1620;
      outH = Math.round(outW / this.targetAspect);
    }
    if (this.canvas.width !== outW || this.canvas.height !== outH) {
      this.canvas.width = outW;
      this.canvas.height = outH;
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.rafId = requestAnimationFrame(this._loop);
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  _loop() {
    if (!this.running) return;
    try {
      this.renderFrame();
    } catch (err) {
      // Jika WebGL gagal membaca video pada perangkat tertentu, tampilkan elemen <video> asli di bawahnya
      this.hasRenderedGL = false;
      this.canvas.style.opacity = '0';
      console.warn('Skip frame:', err);
    }
    if (this.running) {
      this.rafId = requestAnimationFrame(this._loop);
    }
  }

  renderFrame() {
    const v = this.video;
    if (!v || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return;

    this._syncCanvasResolution();

    const vw = v.videoWidth;
    const vh = v.videoHeight;
    const srcAspect = vw / vh;
    const dstAspect = this.canvas.width / this.canvas.height;

    // Hitung cropScale UV agar center-crop (anti gepeng)
    let scaleX = 1.0;
    let scaleY = 1.0;
    if (srcAspect > dstAspect) {
      scaleX = dstAspect / srcAspect;
    } else {
      scaleY = srcAspect / dstAspect;
    }

    if (this.gl && this.program) {
      const gl = this.gl;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.useProgram(this.program);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);

      gl.uniform1f(this.uniforms.u_mirror, this.isMirrored ? 1.0 : 0.0);
      gl.uniform2f(this.uniforms.u_cropScale, scaleX, scaleY);
      gl.uniform2f(this.uniforms.u_texel, 1.0 / vw, 1.0 / vh);
      gl.uniform1f(this.uniforms.u_beautify, this.beautifyEnabled ? this.beautifyStrength : 0.0);
      gl.uniform1i(this.uniforms.u_filter, this.filterCode);
      gl.uniform1f(this.uniforms.u_time, (performance.now() - this.startTime) * 0.001);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      this.hasRenderedGL = true;
      if (this.canvas.style.opacity === '0') {
        this.canvas.style.opacity = '1';
      }
    } else if (this.ctx2d) {
      // Fallback murni Canvas2D jika WebGL dimatikan
      const ctx = this.ctx2d;
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      ctx.save();
      ctx.filter = this._getFallbackCssFilter();
      if (this.isMirrored) {
        ctx.translate(cw, 0);
        ctx.scale(-1, 1);
      }
      const sw = vw * scaleX;
      const sh = vh * scaleY;
      const sx = (vw - sw) / 2;
      const sy = (vh - sh) / 2;
      ctx.drawImage(v, sx, sy, sw, sh, 0, 0, cw, ch);
      ctx.restore();
    }
  }

  _getFallbackCssFilter() {
    const smooth = this.beautifyEnabled ? 'contrast(0.98) brightness(1.04) ' : '';
    switch (this.filterId) {
      case 'brighten': return smooth + 'brightness(1.12) contrast(1.04) saturate(1.05)';
      case 'soft':     return smooth + 'brightness(1.07) contrast(0.94) saturate(0.96)';
      case 'warm':     return smooth + 'sepia(0.18) saturate(1.18) brightness(1.04)';
      case 'cool':     return smooth + 'hue-rotate(8deg) saturate(1.05) brightness(1.05)';
      case 'retro':    return smooth + 'sepia(0.32) contrast(1.08) saturate(0.9)';
      case 'bw':       return smooth + 'grayscale(1) contrast(1.18) brightness(1.05)';
      case 'rosy':     return smooth + 'saturate(1.12) brightness(1.07) hue-rotate(-5deg)';
      default:         return smooth || 'none';
    }
  }

  /**
   * Mengambil hasil jepretan foto langsung dari kanvas GPU yang sudah ter-Beautify & ter-Filter!
   * Menghasilkan kanvas snapshot ringan yang siap dimasukkan ke slot frame 4R.
   */
  capturePhotoCanvas() {
    try {
      this.renderFrame();
    } catch {}

    const cw = this.canvas.width || 1200;
    const ch = this.canvas.height || Math.round(1200 / (this.targetAspect || 1.5));
    const snap = document.createElement('canvas');
    snap.width = cw;
    snap.height = ch;
    const sctx = snap.getContext('2d');

    if (this.hasRenderedGL || this.ctx2d) {
      sctx.drawImage(this.canvas, 0, 0, cw, ch);
    } else if (this.video && this.video.videoWidth > 0) {
      const vw = this.video.videoWidth;
      const vh = this.video.videoHeight;
      const srcAspect = vw / vh;
      const dstAspect = cw / ch;
      let sw = vw, sh = vh;
      if (srcAspect > dstAspect) sw = vh * dstAspect;
      else sh = vw / dstAspect;
      const sx = (vw - sw) / 2;
      const sy = (vh - sh) / 2;
      sctx.save();
      if (this.isMirrored) {
        sctx.translate(cw, 0);
        sctx.scale(-1, 1);
      }
      sctx.drawImage(this.video, sx, sy, sw, sh, 0, 0, cw, ch);
      sctx.restore();
    }
    return snap;
  }

  /**
   * Mengambil mini-frame ringan (sudah ter-Beautify & ter-Filter) untuk klip Live Motion GIF per slot
   */
  captureMiniFrameCanvas(maxWidth = 380) {
    const srcW = this.canvas.width || 640;
    const srcH = this.canvas.height || 426;
    const aspect = srcW / srcH || this.targetAspect || 1.5;
    const mw = Math.min(maxWidth, srcW);
    const mh = Math.max(100, Math.round(mw / aspect));

    const mini = document.createElement('canvas');
    mini.width = mw;
    mini.height = mh;
    const mctx = mini.getContext('2d');
    mctx.imageSmoothingEnabled = true;

    if (this.hasRenderedGL || this.ctx2d) {
      mctx.drawImage(this.canvas, 0, 0, mw, mh);
    } else if (this.video && this.video.videoWidth > 0) {
      const vw = this.video.videoWidth;
      const vh = this.video.videoHeight;
      const srcAspect = vw / vh;
      let sw = vw, sh = vh;
      if (srcAspect > aspect) sw = vh * aspect;
      else sh = vw / aspect;
      const sx = (vw - sw) / 2;
      const sy = (vh - sh) / 2;
      mctx.save();
      if (this.isMirrored) {
        mctx.translate(mw, 0);
        mctx.scale(-1, 1);
      }
      mctx.drawImage(this.video, sx, sy, sw, sh, 0, 0, mw, mh);
      mctx.restore();
    }
    return mini;
  }
}

return { PHOTOBOOTH_FILTERS, GPUCameraPipeline };
})();
// ===== gif-encoder.js =====
M['gif-encoder'] = (function () {
'use strict';
/**
 * iPhone Live-Photo Style Framed GIF89a Encoder (Zero External Dependencies)
 *
 * Alur Animasi Persis Live Photo iPhone di Dalam Tiap Kotak Frame:
 * 1. Memutar 16 frame video gerakan halus (~14 FPS) dari awal ganti gaya / sebelum jepret.
 * 2. Efek kilat kamera lembut (Shutter Snap Beat) saat momen jepret.
 * 3. Berhenti & menahan hasil foto jepretan akhir yang tajam selama ~1.15 detik di bagian akhir!
 *
 * Menggunakan Shared Dual-Zone RGB666 Global Palette (194 warna khusus foto wajah + 60 warna frame)
 * sehingga warna konsisten tanpa kedip (zero flicker), tidak butek, proses cepat, & ukuran file efisien.
 */

function medianCutColors(colorEntries, maxBoxes) {
  if (colorEntries.length === 0) return [];

  const makeBox = (items) => {
    let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0, pop = 0;
    for (const c of items) {
      if (c.r < rMin) rMin = c.r;
      if (c.r > rMax) rMax = c.r;
      if (c.g < gMin) gMin = c.g;
      if (c.g > gMax) gMax = c.g;
      if (c.b < bMin) bMin = c.b;
      if (c.b > bMax) bMax = c.b;
      pop += c.count;
    }
    const rRange = rMax - rMin;
    const gRange = gMax - gMin;
    const bRange = bMax - bMin;
    const maxSpan = Math.max(rRange * 1.15, gRange * 1.25, bRange);
    return { items, rRange, gRange, bRange, pop, score: (maxSpan + 1) * Math.pow(pop, 0.55) };
  };

  const boxes = [makeBox(colorEntries)];

  while (boxes.length < maxBoxes) {
    let bestIdx = -1;
    let bestScore = 0;
    for (let i = 0; i < boxes.length; i++) {
      const bx = boxes[i];
      if (bx.items.length > 1 && bx.score > bestScore) {
        bestScore = bx.score;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;

    const target = boxes[bestIdx];
    const rSpan = target.rRange * 1.15;
    const gSpan = target.gRange * 1.25;
    const bSpan = target.bRange;

    if (gSpan >= rSpan && gSpan >= bSpan) {
      target.items.sort((a, b) => a.g - b.g);
    } else if (rSpan >= bSpan) {
      target.items.sort((a, b) => a.r - b.r);
    } else {
      target.items.sort((a, b) => a.b - b.b);
    }

    const halfPop = target.pop / 2;
    let acc = 0;
    let splitAt = 1;
    for (let i = 0; i < target.items.length - 1; i++) {
      acc += target.items[i].count;
      if (acc >= halfPop) {
        splitAt = i + 1;
        break;
      }
    }

    boxes[bestIdx] = makeBox(target.items.slice(0, splitAt));
    boxes.push(makeBox(target.items.slice(splitAt)));
  }

  return boxes.map((bx) => {
    let rSum = 0, gSum = 0, bSum = 0, total = 0;
    for (const c of bx.items) {
      rSum += c.r * c.count;
      gSum += c.g * c.count;
      bSum += c.b * c.count;
      total += c.count;
    }
    return [
      Math.round(rSum / total),
      Math.round(gSum / total),
      Math.round(bSum / total)
    ];
  });
}

/**
 * Membangun 1 Shared Global Palette 256 warna dari sampel frame awal gerakan & frame jepretan akhir
 */
function buildSharedDualZonePalette(sampleImageDatas, W, H, slots) {
  const slotRects = (slots || []).map((s) => ({
    x0: Math.floor(s.x * W),
    y0: Math.floor(s.y * H),
    x1: Math.ceil((s.x + s.w) * W),
    y1: Math.ceil((s.y + s.h) * H)
  }));

  const isInsideAnySlot = (x, y) => {
    for (let i = 0; i < slotRects.length; i++) {
      const r = slotRects[i];
      if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return true;
    }
    return false;
  };

  const photoHist = new Map();
  const frameHist = new Map();

  sampleImageDatas.forEach((rgba, sampleIdx) => {
    for (let y = 0; y < H; y += 2) {
      const rowOff = y * W;
      for (let x = 0; x < W; x += 2) {
        const inside = slotRects.length === 0 || isInsideAnySlot(x, y);
        // Frame grafis Canva statis cukup dihitung sekali di sampel pertama
        if (!inside && sampleIdx > 0) continue;

        const o = (rowOff + x) << 2;
        const r6 = rgba[o] >> 2;
        const g6 = rgba[o + 1] >> 2;
        const b6 = rgba[o + 2] >> 2;
        const key = (r6 << 12) | (g6 << 6) | b6;

        if (inside) {
          photoHist.set(key, (photoHist.get(key) || 0) + 1);
        } else {
          frameHist.set(key, (frameHist.get(key) || 0) + 1);
        }
      }
    }
  });

  const toEntries = (map) => {
    const arr = [];
    for (const [k, count] of map.entries()) {
      arr.push({
        r: ((k >> 12) & 63) * 4 + 2,
        g: ((k >> 6) & 63) * 4 + 2,
        b: (k & 63) * 4 + 2,
        count
      });
    }
    return arr;
  };

  const photoColors = medianCutColors(toEntries(photoHist), slotRects.length > 0 ? 194 : 254);
  const frameColors = slotRects.length > 0 ? medianCutColors(toEntries(frameHist), 60) : [];

  const palette = new Uint8Array(256 * 3);
  palette[0] = 255; palette[1] = 255; palette[2] = 255;
  palette[3] = 8;   palette[4] = 10;  palette[5] = 18;
  let idx = 2;

  for (const [r, g, b] of photoColors) {
    if (idx >= 256) break;
    palette[idx * 3] = r;
    palette[idx * 3 + 1] = g;
    palette[idx * 3 + 2] = b;
    idx++;
  }
  for (const [r, g, b] of frameColors) {
    if (idx >= 256) break;
    palette[idx * 3] = r;
    palette[idx * 3 + 1] = g;
    palette[idx * 3 + 2] = b;
    idx++;
  }
  const usedCount = idx;

  const lut = new Int16Array(262144);
  lut.fill(-1);

  const findNearestIndex = (r, g, b) => {
    const r6 = r >> 2;
    const g6 = g >> 2;
    const b6 = b >> 2;
    const key = (r6 << 12) | (g6 << 6) | b6;
    const cached = lut[key];
    if (cached !== -1) return cached;

    const qr = r6 * 4 + 2;
    const qg = g6 * 4 + 2;
    const qb = b6 * 4 + 2;

    let bestI = 0;
    let bestDist = 1e9;
    for (let i = 0; i < usedCount; i++) {
      const dr = qr - palette[i * 3];
      const dg = qg - palette[i * 3 + 1];
      const db = qb - palette[i * 3 + 2];
      const dist = dr * dr * 2 + dg * dg * 4 + db * db;
      if (dist < bestDist) {
        bestDist = dist;
        bestI = i;
        if (dist <= 12) break;
      }
    }
    lut[key] = bestI;
    return bestI;
  };

  return { palette, findNearestIndex };
}

function ditherFrameToIndices(rgba, width, height, palette, findNearestIndex) {
  const total = width * height;
  const indices = new Uint8Array(total);

  let curErrR = new Float32Array(width + 2);
  let curErrG = new Float32Array(width + 2);
  let curErrB = new Float32Array(width + 2);
  let nxtErrR = new Float32Array(width + 2);
  let nxtErrG = new Float32Array(width + 2);
  let nxtErrB = new Float32Array(width + 2);

  const clampErr = (e) => (e > 9 ? 9 : e < -9 ? -9 : e);

  for (let y = 0; y < height; y++) {
    nxtErrR.fill(0);
    nxtErrG.fill(0);
    nxtErrB.fill(0);

    const reverse = (y & 1) === 1;
    const xStart = reverse ? width - 1 : 0;
    const xEnd = reverse ? -1 : width;
    const xStep = reverse ? -1 : 1;

    for (let x = xStart; x !== xEnd; x += xStep) {
      const p = y * width + x;
      const o = p << 2;
      const ex = x + 1;

      const r = Math.max(0, Math.min(255, Math.round(rgba[o] + clampErr(curErrR[ex]))));
      const g = Math.max(0, Math.min(255, Math.round(rgba[o + 1] + clampErr(curErrG[ex]))));
      const b = Math.max(0, Math.min(255, Math.round(rgba[o + 2] + clampErr(curErrB[ex]))));

      const idx = findNearestIndex(r, g, b);
      indices[p] = idx;

      const er = clampErr((r - palette[idx * 3]) * 0.6);
      const eg = clampErr((g - palette[idx * 3 + 1]) * 0.6);
      const eb = clampErr((b - palette[idx * 3 + 2]) * 0.6);

      const fwd = ex + xStep;
      const bwd = ex - xStep;

      curErrR[fwd] += er * 0.4375;
      curErrG[fwd] += eg * 0.4375;
      curErrB[fwd] += eb * 0.4375;

      nxtErrR[bwd] += er * 0.1875;
      nxtErrG[bwd] += eg * 0.1875;
      nxtErrB[bwd] += eb * 0.1875;

      nxtErrR[ex] += er * 0.3125;
      nxtErrG[ex] += eg * 0.3125;
      nxtErrB[ex] += eb * 0.3125;

      nxtErrR[fwd] += er * 0.0625;
      nxtErrG[fwd] += eg * 0.0625;
      nxtErrB[fwd] += eb * 0.0625;
    }

    let tmp = curErrR; curErrR = nxtErrR; nxtErrR = tmp;
    tmp = curErrG; curErrG = nxtErrG; nxtErrG = tmp;
    tmp = curErrB; curErrB = nxtErrB; nxtErrB = tmp;
  }

  return indices;
}

function lzwEncode(indices, outBytes) {
  const minCodeSize = 8;
  outBytes.push(minCodeSize);

  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;

  const table = new Int32Array(4096 * 256);
  table.fill(-1);

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;

  let bitBuf = 0;
  let bitCount = 0;
  const subBlock = new Uint8Array(255);
  let subLen = 0;

  const flushSubBlock = () => {
    if (subLen > 0) {
      outBytes.push(subLen);
      for (let i = 0; i < subLen; i++) outBytes.push(subBlock[i]);
      subLen = 0;
    }
  };

  const emitCode = (code) => {
    bitBuf |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      subBlock[subLen++] = bitBuf & 0xff;
      if (subLen === 255) flushSubBlock();
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  emitCode(clearCode);

  if (indices.length === 0) {
    emitCode(eoiCode);
  } else {
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 8) | k;
      const found = table[key];
      if (found !== -1) {
        prefix = found;
      } else {
        emitCode(prefix);
        if (nextCode < 4096) {
          table[key] = nextCode++;
          if (nextCode > (1 << codeSize) && codeSize < 12) {
            codeSize++;
          }
        } else {
          emitCode(clearCode);
          table.fill(-1);
          codeSize = minCodeSize + 1;
          nextCode = eoiCode + 1;
        }
        prefix = k;
      }
    }
    emitCode(prefix);
    emitCode(eoiCode);
  }

  if (bitCount > 0) {
    subBlock[subLen++] = bitBuf & 0xff;
  }
  flushSubBlock();
  outBytes.push(0x00);
}

function writeUint16LE(arr, val) {
  arr.push(val & 0xff, (val >> 8) & 0xff);
}

function writeAscii(arr, str) {
  for (let i = 0; i < str.length; i++) arr.push(str.charCodeAt(i));
}

/**
 * Membuat kanvas dengan sedikit efek flash putih tipis & zoom-settle ala Live Photo iPhone saat momen jepret!
 */
function createShutterFlashBeatPhoto(srcCanvas) {
  const w = srcCanvas.width || 360;
  const h = srcCanvas.height || 240;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  // Slight 1.03x zoom settle sebelum mengunci ke 1.00x hasil jepretan
  const zw = w * 1.03;
  const zh = h * 1.03;
  ctx.drawImage(srcCanvas, (w - zw) / 2, (h - zh) / 2, zw, zh);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.fillRect(0, 0, w, h);
  return c;
}

async function createFramedLiveGifBlob({
  frame,
  photos,
  slotMotionClips,
  composeStripToCanvas,
  height = 740,
  videoStepDelayMs = 80,
  finalHoldMs = 1150
}) {
  const slotCount = frame.slots.length;
  const workCanvas = document.createElement('canvas');

  let preFramesCount = 0;
  for (let s = 0; s < slotCount; s++) {
    const clip = slotMotionClips?.[s];
    if (Array.isArray(clip) && clip.length > preFramesCount) {
      preFramesCount = clip.length;
    }
  }

  // Render komposisi jepretan akhir & komposisi awal gerakan untuk membangun Shared Dual-Zone Global Palette
  await composeStripToCanvas({
    frame,
    photos,
    targetCanvas: workCanvas,
    mode: 'gif',
    customHeight: height
  });

  const W = workCanvas.width;
  const H = workCanvas.height;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  const finalRgba = new Uint8ClampedArray(ctx.getImageData(0, 0, W, H).data);

  const sampleList = [finalRgba];
  if (preFramesCount > 1) {
    const earlyPhotos = frame.slots.map((_, s) => slotMotionClips?.[s]?.[0] || photos[s]);
    await composeStripToCanvas({
      frame,
      photos: earlyPhotos,
      targetCanvas: workCanvas,
      mode: 'gif',
      customHeight: height
    });
    sampleList.push(new Uint8ClampedArray(ctx.getImageData(0, 0, W, H).data));
  }

  const { palette, findNearestIndex } = buildSharedDualZonePalette(sampleList, W, H, frame.slots);

  const bytes = [];
  writeAscii(bytes, 'GIF89a');
  writeUint16LE(bytes, W);
  writeUint16LE(bytes, H);
  // 0xF7 = Global Color Table aktif (256 warna) -> hemat ukuran file & bebas kedip warna antar-frame!
  bytes.push(0xf7, 0x00, 0x00);
  for (let i = 0; i < 768; i++) {
    bytes.push(palette[i]);
  }

  // NETSCAPE2.0 Infinite Loop
  bytes.push(0x21, 0xff, 0x0b);
  writeAscii(bytes, 'NETSCAPE2.0');
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

  const encodeCurrentCanvasFrame = (delayMs) => {
    const delayCs = Math.max(6, Math.round(delayMs / 10));
    const rgba = ctx.getImageData(0, 0, W, H).data;
    const indexed = ditherFrameToIndices(rgba, W, H, palette, findNearestIndex);

    bytes.push(0x21, 0xf9, 0x04, 0x04);
    writeUint16LE(bytes, delayCs);
    bytes.push(0x00, 0x00);

    bytes.push(0x2c);
    writeUint16LE(bytes, 0);
    writeUint16LE(bytes, 0);
    writeUint16LE(bytes, W);
    writeUint16LE(bytes, H);
    bytes.push(0x00); // Memakai Shared Global Color Table

    lzwEncode(indexed, bytes);
  };

  // BAGIAN 1: Video Live Sebelum Jepret (semua gerakan natural sebelum shutter!)
  for (let t = 0; t < preFramesCount; t++) {
    const tickPhotos = new Array(slotCount);
    for (let s = 0; s < slotCount; s++) {
      const clip = slotMotionClips?.[s];
      if (Array.isArray(clip) && clip.length > 0) {
        const idx = Math.min(clip.length - 1, Math.floor((t * clip.length) / preFramesCount));
        tickPhotos[s] = clip[idx] || photos[s];
      } else {
        tickPhotos[s] = photos[s];
      }
    }

    await composeStripToCanvas({
      frame,
      photos: tickPhotos,
      targetCanvas: workCanvas,
      mode: 'gif',
      customHeight: height
    });
    encodeCurrentCanvasFrame(videoStepDelayMs);
    await new Promise((r) => setTimeout(r, 0));
  }

  // BAGIAN 2: Momen Kilat Jepret ("CHIK!" Shutter Flash Beat ala Live Photo iPhone)
  const flashPhotos = photos.map((p) => (p ? createShutterFlashBeatPhoto(p) : null));
  await composeStripToCanvas({
    frame,
    photos: flashPhotos,
    targetCanvas: workCanvas,
    mode: 'gif',
    customHeight: height
  });
  encodeCurrentCanvasFrame(70);
  flashPhotos.forEach((fp) => {
    if (fp) { fp.width = 0; fp.height = 0; }
  });

  // BAGIAN 3: Hasil Capture Jepretan Akhir yang Tajam Ditahan di Akhir (~1.15 detik)
  await composeStripToCanvas({
    frame,
    photos,
    targetCanvas: workCanvas,
    mode: 'gif',
    customHeight: height
  });
  encodeCurrentCanvasFrame(finalHoldMs);

  bytes.push(0x3b);
  workCanvas.width = 0;
  workCanvas.height = 0;

  return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
}

// Alias kompatibilitas mundur agar tidak pernah terjadi error import di cache Safari lama



return { createFramedLiveGifBlob };
})();
// ===== qr-generator.js =====
M['qr-generator'] = (function () {
'use strict';
/**
 * Pure-JS ISO/IEC 18004 QR Code Generator (Zero External Dependencies)
 * Mendukung Byte Mode Version 1..14 (ECC Level L) hingga ~450 karakter URL.
 * Merender matriks QR tajam langsung ke HTMLCanvasElement dalam < 2ms.
 */

// Tabel kapasitas Byte Mode ECC Level L [version]: [totalCodewords, ecCodewordsPerBlock, numBlocks1, dataCwBlock1, numBlocks2, dataCwBlock2]
const VERSION_TABLE_L = [
  null,
  [26,  7,  1, 19,  0, 0],   // v1 (max 17 bytes)
  [44,  10, 1, 34,  0, 0],   // v2 (max 32 bytes)
  [70,  15, 1, 55,  0, 0],   // v3 (max 53 bytes)
  [100, 20, 1, 80,  0, 0],   // v4 (max 78 bytes)
  [134, 26, 1, 108, 0, 0],   // v5 (max 106 bytes)
  [172, 18, 2, 68,  0, 0],   // v6 (max 134 bytes)
  [196, 20, 2, 78,  0, 0],   // v7 (max 154 bytes)
  [242, 24, 2, 97,  0, 0],   // v8 (max 192 bytes)
  [292, 30, 2, 116, 0, 0],   // v9 (max 230 bytes)
  [346, 18, 2, 68,  2, 69],  // v10 (max 271 bytes)
  [404, 20, 4, 81,  0, 0],   // v11 (max 321 bytes)
  [466, 24, 2, 92,  2, 93],  // v12 (max 367 bytes)
  [532, 26, 4, 107, 0, 0],   // v13 (max 425 bytes)
  [581, 30, 3, 115, 1, 116]  // v14 (max 458 bytes)
];

const ALIGNMENT_POS = [
  null,
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
  [6, 26, 46, 66]
];

// Galois Field GF(256) dengan polinomial primitif 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function reedSolomonGeneratorPoly(degree) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function reedSolomonRemainder(data, ecLen) {
  const gen = reedSolomonGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    for (let j = 0; j < ecLen; j++) {
      rem[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return rem;
}

function chooseVersion(byteLen) {
  for (let v = 1; v < VERSION_TABLE_L.length; v++) {
    const [, , nb1, dc1, nb2, dc2] = VERSION_TABLE_L[v];
    const totalDataCw = nb1 * dc1 + nb2 * dc2;
    const headerBits = 4 + (v <= 9 ? 8 : 16);
    const maxBytes = Math.floor((totalDataCw * 8 - headerBits) / 8);
    if (byteLen <= maxBytes) return v;
  }
  throw new Error('URL terlalu panjang untuk QR');
}

function encodeCodewords(utf8Bytes, version) {
  const [, ecLen, nb1, dc1, nb2, dc2] = VERSION_TABLE_L[version];
  const totalDataCw = nb1 * dc1 + nb2 * dc2;

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  // Mode indicator Byte = 0100
  pushBits(0b0100, 4);
  pushBits(utf8Bytes.length, version <= 9 ? 8 : 16);
  for (const b of utf8Bytes) pushBits(b, 8);

  // Terminator hingga 4 bit 0
  const maxBits = totalDataCw * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw = new Uint8Array(totalDataCw);
  for (let i = 0; i < bits.length / 8; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i * 8 + b];
    dataCw[i] = byte;
  }
  let padToggle = true;
  for (let i = bits.length / 8; i < totalDataCw; i++) {
    dataCw[i] = padToggle ? 0xec : 0x11;
    padToggle = !padToggle;
  }

  // Pecah ke blok & hitung ECC Reed-Solomon
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let i = 0; i < nb1; i++) {
    const blk = dataCw.subarray(offset, offset + dc1);
    offset += dc1;
    dataBlocks.push(blk);
    ecBlocks.push(reedSolomonRemainder(blk, ecLen));
  }
  for (let i = 0; i < nb2; i++) {
    const blk = dataCw.subarray(offset, offset + dc2);
    offset += dc2;
    dataBlocks.push(blk);
    ecBlocks.push(reedSolomonRemainder(blk, ecLen));
  }

  // Interleave data codewords lalu ECC codewords
  const out = [];
  const maxDc = Math.max(dc1, dc2);
  for (let i = 0; i < maxDc; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }
  for (let i = 0; i < ecLen; i++) {
    for (const blk of ecBlocks) {
      out.push(blk[i]);
    }
  }
  return out;
}

function generateQRMatrix(text) {
  const utf8 = new TextEncoder().encode(text);
  const version = chooseVersion(utf8.length);
  const size = version * 4 + 17;

  const modules = Array.from({ length: size }, () => new Uint8Array(size));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

  const setFunc = (r, c, dark) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = dark ? 1 : 0;
    isFunc[r][c] = 1;
  };

  // Finder patterns + white separators
  const drawFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        const dark = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 && (dist === 3 || dist <= 1);
        setFunc(top + dr, left + dc, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const aligns = ALIGNMENT_POS[version];
  for (const ar of aligns) {
    for (const ac of aligns) {
      if (
        (ar === 6 && ac === 6) ||
        (ar === 6 && ac === size - 7) ||
        (ar === size - 7 && ac === 6)
      ) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(ar + dr, ac + dc, dist !== 1);
        }
      }
    }
  }

  // Reserve format info & dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    setFunc(size - 1 - i, 8, false);
  }
  setFunc(size - 8, 8, true); // Dark module wajib

  // Version info (untuk Version >= 7)
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    const vBits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(b, a, bit);
      setFunc(a, b, bit);
    }
  }

  // Zigzag placement data + ECC
  const codewords = encodeCodewords(utf8, version);
  let bitIdx = 0;
  const totalBits = codewords.length * 8;

  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // Lompati kolom timing vertikal
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!isFunc[r][c]) {
          let dark = false;
          if (bitIdx < totalBits) {
            dark = ((codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx++;
          }
          // Terapkan Mask Pattern 0: (r + c) % 2 === 0
          if ((r + c) % 2 === 0) dark = !dark;
          modules[r][c] = dark ? 1 : 0;
        }
      }
    }
    upward = !upward;
  }

  // Tulis Format Information untuk ECC Level L (01) + Mask 0 (000) -> data5 = 0b01000 = 8
  const data5 = (0b01 << 3) | 0;
  let rem = data5;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
  const formatBits = ((data5 << 10) | rem) ^ 0x5412;

  const getFmtBit = (i) => ((formatBits >> i) & 1) === 1;

  for (let i = 0; i <= 5; i++) setFunc(8, i, getFmtBit(i));
  setFunc(8, 7, getFmtBit(6));
  setFunc(8, 8, getFmtBit(7));
  setFunc(7, 8, getFmtBit(8));
  for (let i = 9; i < 15; i++) setFunc(14 - i, 8, getFmtBit(i));

  for (let i = 0; i < 8; i++) setFunc(8, size - 1 - i, getFmtBit(i));
  for (let i = 8; i < 15; i++) setFunc(size - 15 + i, 8, getFmtBit(i));

  return modules;
}

function renderQRToCanvas(canvas, urlText) {
  const matrix = generateQRMatrix(urlText);
  const count = matrix.length;
  const quiet = 2;
  const totalModules = count + quiet * 2;
  const scale = 6;
  const pxSize = totalModules * scale;

  canvas.width = pxSize;
  canvas.height = pxSize;

  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, pxSize, pxSize);

  ctx.fillStyle = '#0F1322';
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (matrix[r][c]) {
        ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
  }
}

return { generateQRMatrix, renderQRToCanvas };
})();
// ===== app.js =====
M['app'] = (function () {
'use strict';
/**
 * Taman Hiburan Gratis PSTORE
 * Main Photobooth Controller (iPad Landscape • Minimalist Figma UI • Nonstop Kiosk)
 */

const {
  BUILTIN_FRAMES,
  loadFrameImage,
  composeStripToCanvas
} = M['frame-engine'];
const { GPUCameraPipeline, PHOTOBOOTH_FILTERS } = M['gpu-pipeline'];
const {
  unlockAudio,
  playCountdownTick,
  playShutterSound,
  playSuccessChime
} = M['audio-fx'];
const { createFramedLiveGifBlob } = M['gif-encoder'];
const { renderQRToCanvas } = M['qr-generator'];

const EDGE_FLASH_COLORS = [
  { id: 'warm',  name: 'Warm',  hex: '#FFE0B5' },
  { id: 'white', name: 'White', hex: '#FFFFFF' },
  { id: 'cool',  name: 'Cool',  hex: '#D6EEFF' },
  { id: 'rose',  name: 'Rose',  hex: '#FFD1DF' },
  { id: 'gold',  name: 'Gold',  hex: '#FFC966' },
  { id: 'lilac', name: 'Lilac', hex: '#E5D4FF' }
];

const SESSION_DURATION_SECONDS = 180; // 3 menit penuh per sesi (mulai foto pertama -> retake -> unduh/selesai)

const state = {
  folderFrames: [],
  frames: [],
  activeFrame: BUILTIN_FRAMES[0],
  photos: [],
  slotMotionClips: [],
  currentSlotIndex: 0,
  retakeOnlySlot: null,

  timerSeconds: 3,
  isCapturing: false,
  abortCapture: false,

  sessionActive: false,
  sessionRemainingSec: SESSION_DURATION_SECONDS,
  sessionIntervalId: 0,

  activeRightDrawer: null, // null | 'filters' | 'beautify' | 'flash'

  filterId: 'original',
  beautifyOn: true,
  beautifyStrength: 0.78,

  flashOn: false,
  flashColorHex: '#FFE0B5',
  flashIntensity: 85,

  isMirrored: true,

  currentGifBlob: null,
  currentGifObjectUrl: null,
  qrSessionSeq: 0
};

const dom = {
  video: document.getElementById('camera-video'),
  gpuCanvas: document.getElementById('camera-gpu-canvas'),
  cameraShell: document.getElementById('camera-frame-shell'),
  camBox: document.querySelector('.cam-frame-box'),
  parkOwnerImg: document.getElementById('park-owner-img'),
  edgeFlash: document.getElementById('camera-edge-flash'),
  shutterFlash: document.getElementById('camera-shutter-flash'),

  // Header
  timerBtns: document.querySelectorAll('.timer-btn'),
  sessionTimerPill: document.getElementById('session-timer-pill'),
  sessionTimerText: document.getElementById('session-timer-text'),
  btnFullscreen: document.getElementById('btn-fullscreen'),

  // Left Dock
  dockBtnFrame: document.getElementById('dock-btn-frame'),
  dockBtnFilter: document.getElementById('dock-btn-filter'),
  dockBtnBeautify: document.getElementById('dock-btn-beautify'),
  dockBtnFlash: document.getElementById('dock-btn-flash'),
  dockFlashDot: document.getElementById('dock-flash-dot'),
  dockBtnMirror: document.getElementById('dock-btn-mirror'),

  // Camera Overlays
  countdownOverlay: document.getElementById('countdown-overlay'),
  countdownNumber: document.getElementById('countdown-number'),
  permState: document.getElementById('camera-permission-state'),
  btnRetryCamera: document.getElementById('btn-retry-camera'),

  // Capture Footer
  poseDotsBar: document.getElementById('pose-dots-bar'),
  btnStartCapture: document.getElementById('btn-start-capture'),
  startCaptureLabel: document.getElementById('start-capture-label'),

  // Right Panels
  rightPanelSlot: document.getElementById('right-panel-slot'),
  panelFilters: document.getElementById('right-panel-filters'),
  filterOptionsGrid: document.getElementById('filter-options-grid'),

  panelBeautify: document.getElementById('right-panel-beautify'),
  btnBeautifySwitch: document.getElementById('btn-beautify-switch'),
  beautifyLevelBtns: document.querySelectorAll('.level-option-btn'),

  panelFlash: document.getElementById('right-panel-flash'),
  btnFlashSwitch: document.getElementById('btn-flash-switch'),
  flashColorsGrid: document.getElementById('flash-colors-grid'),
  flashIntensitySlider: document.getElementById('flash-intensity-slider'),
  flashIntensityVal: document.getElementById('flash-intensity-val'),

  // Frame Overlay
  frameOverlay: document.getElementById('frame-picker-overlay'),
  frameOverlayGrid: document.getElementById('frame-overlay-grid'),
  btnCloseFrameOverlay: document.getElementById('btn-close-frame-overlay'),

  // Result Modal
  resultOverlay: document.getElementById('result-overlay'),
  resultSessionPill: document.getElementById('result-session-pill'),
  resultTimerText: document.getElementById('result-timer-text'),
  tabView4R: document.getElementById('tab-view-4r'),
  tabViewGif: document.getElementById('tab-view-gif'),
  stage4RWrap: document.getElementById('stage-4r-wrap'),
  stageGifWrap: document.getElementById('stage-gif-wrap'),
  finalResultCanvas: document.getElementById('final-result-canvas'),
  slotRetakeLayer: document.getElementById('slot-retake-layer'),
  gifPreviewImg: document.getElementById('gif-preview-img'),

  qrCanvas: document.getElementById('qr-code-canvas'),
  qrLoadingMask: document.getElementById('qr-loading-mask'),
  qrCaptionLabel: document.getElementById('qr-caption-label'),

  btnDownload4R: document.getElementById('btn-download-4r'),
  btnDownloadGif: document.getElementById('btn-download-gif'),
  btnPrint4R: document.getElementById('btn-print-4r'),
  btnNewSession: document.getElementById('btn-new-session'),
  printImage4R: document.getElementById('print-image-4r')
};

let gpuPipeline = null;
let activeStream = null;
let wakeLockSentinel = null;

/* ==========================================================================
   INISIALISASI
   ========================================================================== */
async function initApp() {
  state.frames = [...BUILTIN_FRAMES];

  // Pasang seluruh event klik PALING PERTAMA agar tombol di iPad Pro dijamin 100% langsung merespons!
  renderFilterOptions();
  renderFlashColors();
  bindEvents();

  try {
    gpuPipeline = new GPUCameraPipeline(dom.gpuCanvas, dom.video);
    gpuPipeline.setBeautify(state.beautifyOn, state.beautifyStrength);
    gpuPipeline.setFilter(state.filterId);
    gpuPipeline.setMirrored(state.isMirrored);
  } catch (err) {
    console.warn('GPU pipeline fallback:', err);
  }

  if ('ResizeObserver' in window && dom.cameraShell) {
    const ro = new ResizeObserver(() => fitCameraBoxToSlotAspect());
    ro.observe(dom.cameraShell);
  }
  if (dom.parkOwnerImg) {
    dom.parkOwnerImg.addEventListener('load', fitCameraBoxToSlotAspect);
  }
  window.addEventListener('resize', fitCameraBoxToSlotAspect);

  await selectActiveFrame(state.frames[0]);
  await startRealCamera();

  window.addEventListener(
    'pointerdown',
    () => {
      unlockAudio();
      requestScreenWakeLock();
    },
    { once: true }
  );
}

/* ==========================================================================
   KAMERA LIVE STABIL (TANPA KAMERA SIMULASI)
   ========================================================================== */
function stopCurrentStream() {
  if (activeStream) {
    activeStream.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    activeStream = null;
  }
}

async function startRealCamera() {
  stopCurrentStream();
  dom.permState.classList.add('hidden');

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    dom.permState.classList.remove('hidden');
    return;
  }

  try {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      });
    } catch {
      // Fallback murni untuk Safari iPadOS jika resolusi spesifik ditolak
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user' }
      });
    }

    activeStream = stream;
    const track = stream.getVideoTracks()[0];
    if (track) {
      track.onended = () => {
        if (!document.hidden) setTimeout(() => startRealCamera(), 600);
      };
    }

    dom.video.setAttribute('playsinline', '');
    dom.video.setAttribute('webkit-playsinline', '');
    dom.video.muted = true;
    dom.video.classList.toggle('unmirrored', !state.isMirrored);
    dom.video.srcObject = stream;
    await dom.video.play();

    gpuPipeline.setMirrored(state.isMirrored);
    gpuPipeline.start();
  } catch {
    dom.permState.classList.remove('hidden');
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    requestScreenWakeLock();
    const ended =
      !activeStream || activeStream.getVideoTracks().every((t) => t.readyState === 'ended');
    if (ended) startRealCamera();
    else dom.video.play().catch(() => {});
  }
});

async function requestScreenWakeLock() {
  if ('wakeLock' in navigator && !wakeLockSentinel) {
    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
      });
    } catch {}
  }
}

/* ==========================================================================
   RASIO KAMERA & PILIH FRAME (TERKUNCI SETELAH MULAI FOTO)
   ========================================================================== */
function fitCameraBoxToSlotAspect() {
  if (!dom.cameraShell || !dom.camBox) return;
  const rect = dom.cameraShell.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const aspect = state.activeFrame?.slotAspect || 1.5;
  let w = rect.width;
  let h = w / aspect;
  if (h > rect.height) {
    h = rect.height;
    w = h * aspect;
  }
  const finalW = Math.floor(w);
  const finalH = Math.floor(h);
  dom.camBox.style.width = `${finalW}px`;
  dom.camBox.style.height = `${finalH}px`;

  // Hitung koordinat kiri & kanan kamera secara matematis langsung dari finalW (tanpa delay animasi CSS!)
  const camCenterX = rect.left + rect.width / 2;
  const exactCamLeft = camCenterX - finalW / 2;
  const exactCamRight = camCenterX + finalW / 2;

  // Posisikan Foto Owner PSTORE mepet rapi di sebelah kiri frame kamera (masih ada jarak tipis elegan)
  if (dom.parkOwnerImg && finalW > 0) {
    const ownerW = dom.parkOwnerImg.getBoundingClientRect().width || 225;
    const desiredOwnerLeft = Math.max(96, Math.round(exactCamLeft - ownerW - 4));
    dom.parkOwnerImg.style.left = `${desiredOwnerLeft}px`;
  }

  // Posisikan panel kanan menempel rapi di sebelah kanan kamera (tetap utuh 288-306px, tidak terpotong)
  if (dom.rightPanelSlot && window.innerWidth > 860) {
    const stageRect = dom.cameraShell.parentElement?.parentElement?.getBoundingClientRect();
    if (stageRect && finalW > 0) {
      const panelW = Math.min(304, Math.max(280, window.innerWidth - exactCamRight - 28));
      const desiredLeft = exactCamRight - stageRect.left + 14;
      const maxLeft = stageRect.width - panelW - 12;
      dom.rightPanelSlot.style.width = `${Math.floor(panelW)}px`;
      dom.rightPanelSlot.style.left = `${Math.max(0, Math.min(desiredLeft, maxLeft))}px`;
    }
  }
}

/* ==========================================================================
   TIMER SESI (DARI MULAI FOTO PERTAMA -> PREVIEW -> RETAKE -> SELESAI)
   ========================================================================== */
function formatMMSS(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function updateSessionTimerDisplay() {
  const formatted = formatMMSS(state.sessionRemainingSec);
  const isUrgent = state.sessionRemainingSec <= 30;

  dom.sessionTimerText.textContent = formatted;
  dom.resultTimerText.textContent = formatted;

  dom.sessionTimerPill.classList.toggle('hidden', !state.sessionActive);
  dom.resultSessionPill.classList.toggle('hidden', !state.sessionActive);

  dom.sessionTimerPill.classList.toggle('urgent', isUrgent);
  dom.resultSessionPill.classList.toggle('urgent', isUrgent);
}

function startSessionTimerIfNeeded() {
  if (state.sessionActive) return;
  state.sessionActive = true;
  state.sessionRemainingSec = SESSION_DURATION_SECONDS;
  updateSessionTimerDisplay();

  clearInterval(state.sessionIntervalId);
  state.sessionIntervalId = setInterval(() => {
    if (!state.sessionActive) return;
    state.sessionRemainingSec = Math.max(0, state.sessionRemainingSec - 1);
    updateSessionTimerDisplay();

    // Kunci ikon retake pada 15 detik terakhir agar sesi tidak menggantung di tengah retake
    if (state.sessionRemainingSec <= 15 && dom.slotRetakeLayer) {
      dom.slotRetakeLayer.classList.add('hidden');
    }

    if (state.sessionRemainingSec <= 0) {
      handleSessionTimeExpired();
    }
  }, 1000);
}

function stopSessionTimer() {
  state.sessionActive = false;
  clearInterval(state.sessionIntervalId);
  state.sessionIntervalId = 0;
  state.sessionRemainingSec = SESSION_DURATION_SECONDS;
  dom.sessionTimerPill.classList.add('hidden');
  dom.resultSessionPill.classList.add('hidden');
  dom.sessionTimerPill.classList.remove('urgent');
  dom.resultSessionPill.classList.remove('urgent');
  if (dom.slotRetakeLayer) {
    dom.slotRetakeLayer.classList.remove('hidden');
  }
}

async function handleSessionTimeExpired() {
  const allPhotosReady = state.photos.length > 0 && state.photos.every(Boolean);
  const isResultModalOpen = !dom.resultOverlay.classList.contains('hidden');

  // Jika waktu habis saat sedang proses Retake di kamera (padahal semua foto sudah lengkap),
  // batalkan retake dan tampilkan hasil akhirnya selama 15 detik ekstra untuk scan QR sebelum reset!
  if (state.isCapturing && state.retakeOnlySlot !== null && allPhotosReady) {
    state.abortCapture = true;
    state.retakeOnlySlot = null;
    state.sessionRemainingSec = 15;
    updateSessionTimerDisplay();
    if (dom.slotRetakeLayer) dom.slotRetakeLayer.classList.add('hidden');
    await openResultPreview();
    return;
  }

  // Jika sedang memotret sesi awal yang belum selesai atau waktu habis di layar hasil, reset ke sesi baru
  if (state.isCapturing) {
    state.abortCapture = true;
  }
  if (isResultModalOpen || !allPhotosReady) {
    finishAndResetSession();
  } else {
    // Jika semua foto sudah lengkap tapi belum sempat buka preview, beri 15 detik terakhir untuk unduh
    state.sessionRemainingSec = 15;
    updateSessionTimerDisplay();
    if (dom.slotRetakeLayer) dom.slotRetakeLayer.classList.add('hidden');
    await openResultPreview();
  }
}

function hasAnyTakenPhoto() {
  return state.photos.some(Boolean);
}

async function selectActiveFrame(frame) {
  state.activeFrame = frame;
  const slotCount = frame.slots.length;
  const slotAspect = frame.slotAspect || 1.5;

  if (gpuPipeline) {
    gpuPipeline.setTargetAspect(slotAspect);
  }
  fitCameraBoxToSlotAspect();

  releasePhotosMemory();
  state.photos = new Array(slotCount).fill(null);
  state.slotMotionClips = new Array(slotCount).fill(null);
  state.currentSlotIndex = 0;
  state.retakeOnlySlot = null;

  renderPoseDots();
  updateCaptureButtonState();
}

function freeClipArray(clip) {
  if (!Array.isArray(clip)) return;
  for (const c of clip) {
    if (c && c instanceof HTMLCanvasElement) {
      c.width = 0;
      c.height = 0;
    }
  }
}

function releasePhotosMemory() {
  for (const c of state.photos) {
    if (c && c instanceof HTMLCanvasElement) {
      c.width = 0;
      c.height = 0;
    }
  }
  if (Array.isArray(state.slotMotionClips)) {
    for (const clip of state.slotMotionClips) {
      freeClipArray(clip);
    }
  }
  if (state.currentGifObjectUrl) {
    URL.revokeObjectURL(state.currentGifObjectUrl);
    state.currentGifObjectUrl = null;
  }
  state.currentGifBlob = null;
}

async function openFramePickerOverlay() {
  // Tidak bisa ganti frame jika sedang memotret atau sudah mengambil foto
  if (state.isCapturing || hasAnyTakenPhoto()) return;

  await Promise.all(state.frames.map((f) => loadFrameImage(f)));
  dom.frameOverlayGrid.innerHTML = '';
  for (const frame of state.frames) {

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'frame-card' + (frame.id === state.activeFrame.id ? ' selected' : '');
    card.innerHTML = `
      <div class="frame-card-preview">
        <img src="${frame.src || frame.dataUrl}" alt="${escapeHtml(frame.name)}" />
      </div>
      <div class="frame-card-name">${escapeHtml(frame.name)}</div>
    `;

    card.addEventListener('click', async () => {
      await selectActiveFrame(frame);
      closeFramePickerOverlay();
    });

    dom.frameOverlayGrid.appendChild(card);
  }

  dom.frameOverlay.classList.remove('hidden');
}

function closeFramePickerOverlay() {
  dom.frameOverlay.classList.add('hidden');
}

/* ==========================================================================
   PANEL KANAN: FILTER, BEAUTIFY, & EDGE FLASH
   ========================================================================== */
function setRightDrawer(drawerName) {
  state.activeRightDrawer = drawerName;

  const isOpen = drawerName !== null;
  dom.rightPanelSlot.classList.toggle('is-open', isOpen);

  dom.panelFilters.classList.toggle('hidden', drawerName !== 'filters');
  dom.panelBeautify.classList.toggle('hidden', drawerName !== 'beautify');
  dom.panelFlash.classList.toggle('hidden', drawerName !== 'flash');

  dom.dockBtnFilter.classList.toggle('is-active', drawerName === 'filters');
  dom.dockBtnBeautify.classList.toggle('is-active', drawerName === 'beautify');
  dom.dockBtnFlash.classList.toggle('is-active', drawerName === 'flash');

  // Re-fit kamera setelah layout tengah menyesuaikan ruang panel kanan
  requestAnimationFrame(() => fitCameraBoxToSlotAspect());
}

function renderFilterOptions() {
  dom.filterOptionsGrid.innerHTML = '';
  for (const f of PHOTOBOOTH_FILTERS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-tile' + (f.id === state.filterId ? ' active' : '');
    btn.dataset.filterId = f.id;
    btn.innerHTML = `
      <span class="swatch-circle" style="background:${f.swatch}"></span>
      <span>${escapeHtml(f.name)}</span>
    `;
    btn.addEventListener('click', () => {
      state.filterId = f.id;
      gpuPipeline.setFilter(f.id);
      dom.filterOptionsGrid.querySelectorAll('.option-tile').forEach((el) => {
        el.classList.toggle('active', el.dataset.filterId === f.id);
      });
    });
    dom.filterOptionsGrid.appendChild(btn);
  }
}

function applyBeautifyState(enabled) {
  state.beautifyOn = Boolean(enabled);
  gpuPipeline.setBeautify(state.beautifyOn, state.beautifyStrength);

  dom.dockBtnBeautify.classList.toggle('is-on', state.beautifyOn);
  dom.btnBeautifySwitch.textContent = state.beautifyOn ? 'ON' : 'OFF';
  dom.btnBeautifySwitch.className = 'pill-toggle ' + (state.beautifyOn ? 'on' : 'off');
}

function handleDockBeautifyClick() {
  if (!state.beautifyOn) {
    // Dipencet ON -> nyalakan & langsung tampilkan menu pilihan Natural / Halus / Mulus di kanan!
    applyBeautifyState(true);
    setRightDrawer('beautify');
  } else if (state.activeRightDrawer !== 'beautify') {
    // Sudah ON tapi panel kanan belum di Beautify -> buka menu Beautify di kanan
    setRightDrawer('beautify');
  } else {
    // Panel Beautify sedang terbuka & ditekan lagi -> matikan OFF & tutup menu
    applyBeautifyState(false);
    setRightDrawer(null);
  }
}

function hexToRgba(hex, alpha) {
  const clean = String(hex).replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 255;
  const g = parseInt(clean.slice(2, 4), 16) || 255;
  const b = parseInt(clean.slice(4, 6), 16) || 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function renderFlashColors() {
  dom.flashColorsGrid.innerHTML = '';
  for (const c of EDGE_FLASH_COLORS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-tile' + (c.hex === state.flashColorHex ? ' active' : '');
    btn.dataset.hex = c.hex;
    btn.innerHTML = `
      <span class="flash-ring-dot" style="color:${c.hex}; background:${c.hex}33;"></span>
      <span>${escapeHtml(c.name)}</span>
    `;
    btn.addEventListener('click', () => {
      state.flashColorHex = c.hex;
      setFlashEnabled(true);
      dom.flashColorsGrid.querySelectorAll('.option-tile').forEach((el) => {
        el.classList.toggle('active', el.dataset.hex === c.hex);
      });
    });
    dom.flashColorsGrid.appendChild(btn);
  }
  syncFlashVisuals();
}

function setFlashEnabled(enabled) {
  state.flashOn = Boolean(enabled);
  syncFlashVisuals();
}

function syncFlashVisuals() {
  document.documentElement.style.setProperty('--flash-color', state.flashColorHex);
  document.documentElement.style.setProperty(
    '--flash-boost-bg',
    hexToRgba(state.flashColorHex, 0.36)
  );
  document.documentElement.style.setProperty(
    '--flash-opacity',
    (state.flashIntensity / 100).toFixed(2)
  );

  dom.edgeFlash.classList.toggle('hidden', !state.flashOn);
  dom.dockBtnFlash.classList.toggle('is-on', state.flashOn);
  dom.dockFlashDot.style.background = state.flashOn ? state.flashColorHex : 'transparent';

  dom.btnFlashSwitch.textContent = state.flashOn ? 'ON' : 'OFF';
  dom.btnFlashSwitch.className = 'pill-toggle ' + (state.flashOn ? 'on' : 'off');
}

/* ==========================================================================
   PEMOTRETAN & RETAKE PER KOTAK
   ========================================================================== */
function renderPoseDots() {
  dom.poseDotsBar.innerHTML = '';
  const total = state.activeFrame.slots.length;
  for (let i = 0; i < total; i++) {
    const dot = document.createElement('span');
    dot.className =
      'pose-dot' +
      (state.photos[i] ? ' filled' : '') +
      (i === state.currentSlotIndex ? ' current' : '');
    dom.poseDotsBar.appendChild(dot);
  }
}

function updateCaptureButtonState() {
  const lockedFrame = state.isCapturing || hasAnyTakenPhoto();
  dom.dockBtnFrame.style.opacity = lockedFrame ? '0.4' : '1';
  dom.dockBtnFrame.style.pointerEvents = lockedFrame ? 'none' : 'auto';

  if (state.isCapturing) {
    dom.btnStartCapture.classList.add('is-shooting');
    dom.startCaptureLabel.textContent = 'Batal';
  } else {
    dom.btnStartCapture.classList.remove('is-shooting');
    dom.startCaptureLabel.textContent = 'Mulai Foto';
  }
}

function setShootingFullscreen(enabled) {
  document.body.classList.toggle('shooting-fullscreen', Boolean(enabled));
  requestAnimationFrame(() => {
    fitCameraBoxToSlotAspect();
    if (gpuPipeline) gpuPipeline.forceRedraw();
  });
}

async function handleStartCapture() {
  unlockAudio();
  requestScreenWakeLock();

  if (state.isCapturing) {
    state.abortCapture = true;
    return;
  }

  // Mulai hitung mundur waktu sesi saat pertama kali klik Mulai Foto (dan terus berjalan saat Retake!)
  startSessionTimerIfNeeded();

  if (state.activeRightDrawer !== null) {
    setRightDrawer(null);
  }

  state.isCapturing = true;
  state.abortCapture = false;
  setShootingFullscreen(true);
  updateCaptureButtonState();

  try {
    // Mode Foto Ulang 1 Slot Spesifik dari Layar Preview
    if (state.retakeOnlySlot !== null) {
      const targetIdx = state.retakeOnlySlot;
      state.currentSlotIndex = targetIdx;
      renderPoseDots();

      const ok = await runCountdownAndSnap(targetIdx);
      state.retakeOnlySlot = null;
      state.isCapturing = false;
      setShootingFullscreen(false);
      updateCaptureButtonState();

      // Baik berhasil maupun dibatalkan, langsung kembali ke layar Preview 4R!
      if (ok || state.photos.every(Boolean)) {
        await openResultPreview();
      }
      return;
    }

    // Pemotretan otomatis seluruh slot kosong
    // Buffer gerakan pre-countdown dimulai SEJAK jeda antar-foto agar momen ganti gaya terekam penuh seperti Live Photo iPhone!
    let preWarmFrames = [];
    while (!state.abortCapture) {
      const nextEmpty = state.photos.findIndex((p) => !p);
      if (nextEmpty === -1) break;

      state.currentSlotIndex = nextEmpty;
      renderPoseDots();
      updateCaptureButtonState();

      const snapped = await runCountdownAndSnap(nextEmpty, preWarmFrames);
      preWarmFrames = [];
      if (!snapped || state.abortCapture) break;

      const remaining = state.photos.findIndex((p) => !p);
      if (remaining === -1) {
        playSuccessChime();
        state.isCapturing = false;
        setShootingFullscreen(false);
        updateCaptureButtonState();
        await sleep(220);
        await openResultPreview();
        return;
      }

      state.currentSlotIndex = remaining;
      renderPoseDots();

      // Rekam gerakan natural ganti gaya selama jeda 1.05 detik sebelum angka countdown berikutnya muncul!
      const warmTimer = setInterval(() => {
        if (!state.abortCapture && gpuPipeline) {
          preWarmFrames.push(gpuPipeline.captureMiniFrameCanvas(340));
        }
      }, 95);
      const cont = await interruptibleSleep(1050);
      clearInterval(warmTimer);
      if (!cont) {
        freeClipArray(preWarmFrames);
        break;
      }
    }
  } finally {
    state.isCapturing = false;
    state.abortCapture = false;
    setShootingFullscreen(false);
    dom.countdownOverlay.classList.add('hidden');
    dom.edgeFlash.classList.remove('boost');
    updateCaptureButtonState();
  }
}

async function runCountdownAndSnap(slotIdx, initialPreFrames = []) {
  dom.countdownOverlay.classList.remove('hidden');

  // Rekam seluruh gerakan live dari awal ganti gaya + sepanjang countdown (~11 FPS),
  // lalu pilih 16 frame merata dari awal sampai akhir sebelum jepret (tidak membuang gerakan awal!)
  const rawClip = [...initialPreFrames];
  const pushMiniSample = () => {
    if (state.abortCapture || !gpuPipeline) return;
    // Batas aman 90 frame (~8.5 detik) agar RAM tetap ringan di timer 10s
    if (rawClip.length < 90) {
      rawClip.push(gpuPipeline.captureMiniFrameCanvas(340));
    }
  };

  pushMiniSample();
  const clipTimer = setInterval(pushMiniSample, 95);

  try {
    for (let sec = state.timerSeconds; sec >= 1; sec--) {
      if (state.abortCapture) {
        clearInterval(clipTimer);
        freeClipArray(rawClip);
        dom.countdownOverlay.classList.add('hidden');
        return false;
      }

      dom.countdownNumber.textContent = String(sec);
      dom.countdownNumber.style.animation = 'none';
      void dom.countdownNumber.offsetWidth;
      dom.countdownNumber.style.animation = '';

      playCountdownTick(sec === 1);

      if (sec === 1 && state.flashOn) {
        const ok1 = await interruptibleSleep(560);
        if (!ok1) {
          freeClipArray(rawClip);
          return false;
        }
        dom.edgeFlash.classList.add('boost');
        const ok2 = await interruptibleSleep(440);
        if (!ok2) {
          freeClipArray(rawClip);
          return false;
        }
      } else {
        const ok = await interruptibleSleep(1000);
        if (!ok) {
          freeClipArray(rawClip);
          return false;
        }
      }
    }
  } finally {
    clearInterval(clipTimer);
  }

  dom.countdownOverlay.classList.add('hidden');

  const prev = state.photos[slotIdx];
  if (prev) {
    prev.width = 0;
    prev.height = 0;
  }
  const finalSnap = gpuPipeline.capturePhotoCanvas();
  state.photos[slotIdx] = finalSnap;

  // Resample merata menjadi 16 frame video mulus dari awal gerak sampai sesaat sebelum jepret,
  // dan bebaskan frame sisanya dari memori
  const TARGET_VIDEO_FRAMES = 16;
  let selectedPreFrames = [];
  if (rawClip.length <= TARGET_VIDEO_FRAMES) {
    selectedPreFrames = rawClip;
  } else {
    const pickedIndices = new Set();
    for (let i = 0; i < TARGET_VIDEO_FRAMES; i++) {
      pickedIndices.add(Math.floor((i * rawClip.length) / TARGET_VIDEO_FRAMES));
    }
    rawClip.forEach((canvasItem, idx) => {
      if (pickedIndices.has(idx)) {
        selectedPreFrames.push(canvasItem);
      } else if (canvasItem) {
        canvasItem.width = 0;
        canvasItem.height = 0;
      }
    });
  }

  if (state.slotMotionClips[slotIdx]) {
    freeClipArray(state.slotMotionClips[slotIdx]);
  }
  state.slotMotionClips[slotIdx] = selectedPreFrames;

  playShutterSound();
  triggerShutterFlash();
  dom.edgeFlash.classList.remove('boost');

  renderPoseDots();
  return true;
}

function triggerShutterFlash() {
  dom.shutterFlash.classList.add('fire');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      dom.shutterFlash.classList.remove('fire');
    });
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function interruptibleSleep(ms) {
  const step = 50;
  let elapsed = 0;
  while (elapsed < ms) {
    if (state.abortCapture) return false;
    await sleep(Math.min(step, ms - elapsed));
    elapsed += step;
  }
  return !state.abortCapture;
}

/* ==========================================================================
   LAYAR PREVIEW HASIL: IKON RETAKE DI TIAP SLOT + GIF + BARCODE QR UNDUH
   ========================================================================== */
function switchResultTab(mode) {
  const isGif = mode === 'gif';
  dom.tabView4R.classList.toggle('active', !isGif);
  dom.tabViewGif.classList.toggle('active', isGif);
  dom.stage4RWrap.classList.toggle('hidden', isGif);
  dom.stageGifWrap.classList.toggle('hidden', !isGif);
}

function renderSlotRetakeIcons() {
  dom.slotRetakeLayer.innerHTML = '';
  if (state.sessionActive && state.sessionRemainingSec <= 15) {
    dom.slotRetakeLayer.classList.add('hidden');
  } else {
    dom.slotRetakeLayer.classList.remove('hidden');
  }
  state.activeFrame.slots.forEach((slot, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'slot-retake-icon-btn';
    btn.setAttribute('aria-label', 'Ulang');

    // Tempatkan presisi di pojok kanan atas masing-masing kotak foto dalam frame 4R
    const rightPct = (1 - (slot.x + slot.w)) * 100;
    const topPct = slot.y * 100;
    btn.style.right = `calc(${rightPct.toFixed(2)}% + 8px)`;
    btn.style.top = `calc(${topPct.toFixed(2)}% + 8px)`;

    btn.innerHTML = `
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8"/>
        <path d="M3 3v5h5"/>
      </svg>
    `;

    btn.addEventListener('click', () => {
      dom.resultOverlay.classList.add('hidden');
      state.retakeOnlySlot = idx;
      state.currentSlotIndex = idx;
      handleStartCapture();
    });

    dom.slotRetakeLayer.appendChild(btn);
  });
}

async function openResultPreview() {
  switchResultTab('4r');

  // 1. Render hasil 4R tajam (1600 x 2400)
  await composeStripToCanvas({
    frame: state.activeFrame,
    photos: state.photos,
    targetCanvas: dom.finalResultCanvas,
    mode: 'export'
  });

  // 2. Pasang tombol ikon retake langsung di atas tiap slot foto
  renderSlotRetakeIcons();

  // Tampilkan modal preview segera agar responsif instan
  dom.resultOverlay.classList.remove('hidden');

  // 3. Buat Animasi GIF & Siapkan QR Code Unduh secara paralel
  const seq = ++state.qrSessionSeq;
  dom.qrLoadingMask.textContent = 'Memuat QR';
  dom.qrLoadingMask.classList.remove('hidden');
  dom.btnDownloadGif.disabled = true;

  try {
    if (state.currentGifObjectUrl) {
      URL.revokeObjectURL(state.currentGifObjectUrl);
      state.currentGifObjectUrl = null;
    }

    const gifBlob = await createFramedLiveGifBlob({
      frame: state.activeFrame,
      photos: state.photos,
      slotMotionClips: state.slotMotionClips,
      composeStripToCanvas,
      height: state.photos.length > 3 ? 520 : 740,
      videoStepDelayMs: 80,
      finalHoldMs: 1150
    });

    if (seq !== state.qrSessionSeq) return;

    state.currentGifBlob = gifBlob;
    state.currentGifObjectUrl = URL.createObjectURL(gifBlob);
    dom.gifPreviewImg.src = state.currentGifObjectUrl;
    dom.btnDownloadGif.disabled = false;

    await generateDownloadQRCode(seq, gifBlob);
  } catch (err) {
    console.warn('Pembuatan GIF/QR gagal:', err);
    if (seq === state.qrSessionSeq) {
      dom.qrLoadingMask.textContent = 'Offline';
    }
  }
}

async function canvasToJpegBase64(sourceCanvas, maxHeight = 1800) {
  const ratio = sourceCanvas.width / sourceCanvas.height;
  const h = Math.min(maxHeight, sourceCanvas.height);
  const w = Math.round(h * ratio);

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const ctx = tmp.getContext('2d');
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  const dataUrl = tmp.toDataURL('image/jpeg', 0.9);
  tmp.width = 0;
  tmp.height = 0;
  return dataUrl.split(',')[1];
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      resolve(res.split(',')[1] || '');
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function generateDownloadQRCode(seq, gifBlob) {
  const photoBase64 = await canvasToJpegBase64(dom.finalResultCanvas, 1800);
  let gifBase64 = gifBlob ? await blobToBase64(gifBlob) : '';
  const ukuran = photoBase64.length + gifBase64.length;
  console.log('Ukuran upload (MB):', (ukuran / 1e6).toFixed(2));
  if (ukuran > 4_000_000) gifBase64 = '';

  const isLocalDev =
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1' ||
    /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(location.hostname);

  let qrUrl = '';

  if (isLocalDev) {
    const res = await fetch('./api/local-share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photoBase64, gifBase64 })
    });
    if (!res.ok) throw new Error('Local QR share gagal');
    const data = await res.json();
    qrUrl = `${data.lanOrigin}/unduh.html?s=${encodeURIComponent(data.localId)}`;
  } else {
    const res = await fetch('./api/share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photoBase64, gifBase64 })
    });
    if (!res.ok) throw new Error('Cloud QR share gagal');
    const data = await res.json();
    const base = new URL('./unduh.html', location.href);
    base.searchParams.set('p', data.p);
    if (data.g) base.searchParams.set('g', data.g);
    qrUrl = base.toString();
  }

  if (seq !== state.qrSessionSeq) return;

  renderQRToCanvas(dom.qrCanvas, qrUrl);
  dom.qrLoadingMask.classList.add('hidden');
}

/* ==========================================================================
   UNDUH FOTO 4R, UNDUH GIF, CETAK, & SELESAI
   ========================================================================== */
function getFinal4RPngBlob() {
  return new Promise((resolve, reject) => {
    dom.finalResultCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Gagal membuat PNG'))),
      'image/png',
      1.0
    );
  });
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function handleDownload4R() {
  try {
    const blob = await getFinal4RPngBlob();
    const stamp = Date.now().toString().slice(-6);
    triggerBlobDownload(blob, `TamanHiburanGratis_PSTORE_${stamp}.png`);
  } catch (err) {
    console.error(err);
  }
}

function handleDownloadGif() {
  if (!state.currentGifBlob) return;
  const stamp = Date.now().toString().slice(-6);
  triggerBlobDownload(state.currentGifBlob, `TamanHiburanGratis_PSTORE_${stamp}.gif`);
}

async function handlePrint4R() {
  try {
    const blob = await getFinal4RPngBlob();
    const url = URL.createObjectURL(blob);
    dom.printImage4R.onload = () => {
      window.print();
      setTimeout(() => {
        URL.revokeObjectURL(url);
        dom.printImage4R.removeAttribute('src');
      }, 3000);
    };
    dom.printImage4R.src = url;
  } catch (err) {
    console.error(err);
  }
}

function finishAndResetSession() {
  state.qrSessionSeq++;
  stopSessionTimer();
  dom.resultOverlay.classList.add('hidden');
  releasePhotosMemory();

  state.photos = new Array(state.activeFrame.slots.length).fill(null);
  state.slotMotionClips = new Array(state.activeFrame.slots.length).fill(null);
  state.currentSlotIndex = 0;
  state.retakeOnlySlot = null;

  dom.finalResultCanvas.width = 1;
  dom.finalResultCanvas.height = 1;
  dom.gifPreviewImg.removeAttribute('src');

  renderPoseDots();
  updateCaptureButtonState();
}

/* ==========================================================================
   EVENT LISTENERS
   ========================================================================== */
function bindEvents() {
  // Timer 3s / 5s / 10s
  dom.timerBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.timerSeconds = Number(btn.dataset.timer) || 3;
      dom.timerBtns.forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  // Fullscreen
  dom.btnFullscreen.addEventListener('click', () => {
    const el = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    } else {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    }
  });

  // Dock Kiri: Frame, Filter, Beautify, Flash, Mirror
  dom.dockBtnFrame.addEventListener('click', openFramePickerOverlay);

  dom.dockBtnFilter.addEventListener('click', () => {
    setRightDrawer(state.activeRightDrawer === 'filters' ? null : 'filters');
  });

  dom.dockBtnBeautify.addEventListener('click', handleDockBeautifyClick);

  dom.btnBeautifySwitch.addEventListener('click', () => {
    const next = !state.beautifyOn;
    applyBeautifyState(next);
    if (!next) setRightDrawer(null);
  });

  dom.beautifyLevelBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.beautifyStrength = Number(btn.dataset.bStrength) || 0.78;
      applyBeautifyState(true);
      dom.beautifyLevelBtns.forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  dom.dockBtnFlash.addEventListener('click', () => {
    if (state.activeRightDrawer !== 'flash') {
      if (!state.flashOn) setFlashEnabled(true);
      setRightDrawer('flash');
    } else {
      setRightDrawer(null);
    }
  });

  dom.btnFlashSwitch.addEventListener('click', () => {
    setFlashEnabled(!state.flashOn);
  });

  dom.flashIntensitySlider.addEventListener('input', (e) => {
    state.flashIntensity = Number(e.target.value) || 85;
    dom.flashIntensityVal.textContent = `${state.flashIntensity}%`;
    if (!state.flashOn) setFlashEnabled(true);
    else syncFlashVisuals();
  });

  dom.dockBtnMirror.addEventListener('click', () => {
    state.isMirrored = !state.isMirrored;
    dom.dockBtnMirror.classList.toggle('is-on', state.isMirrored);
    dom.video.classList.toggle('unmirrored', !state.isMirrored);
    gpuPipeline.setMirrored(state.isMirrored);
  });

  // Tombol tutup panel kanan
  document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
    btn.addEventListener('click', () => setRightDrawer(null));
  });

  // Frame Overlay
  dom.btnCloseFrameOverlay.addEventListener('click', closeFramePickerOverlay);
  dom.frameOverlay.addEventListener('click', (e) => {
    if (e.target === dom.frameOverlay) closeFramePickerOverlay();
  });

  // Mulai Foto & Izin Kamera
  dom.btnStartCapture.addEventListener('click', handleStartCapture);
  dom.btnRetryCamera.addEventListener('click', startRealCamera);

  // Result Modal Tabs & Actions
  dom.tabView4R.addEventListener('click', () => switchResultTab('4r'));
  dom.tabViewGif.addEventListener('click', () => switchResultTab('gif'));
  dom.btnDownload4R.addEventListener('click', handleDownload4R);
  dom.btnDownloadGif.addEventListener('click', handleDownloadGif);
  dom.btnPrint4R.addEventListener('click', handlePrint4R);
  dom.btnNewSession.addEventListener('click', finishAndResetSession);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

initApp().catch((err) => console.error('Gagal menginisialisasi aplikasi:', err));

return {  };
})();
})();
