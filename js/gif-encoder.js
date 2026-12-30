/**
 * High-Quality Photographic Animated GIF89a Encoder (Zero External Dependencies)
 *
 * Menggunakan:
 * 1. Per-Frame Adaptive Median-Cut 256-Color Local Palette (RGB555 histogram)
 *    -> Seluruh 256 warna didedikasikan khusus untuk warna asli wajah & ruangan di tiap foto!
 * 2. Serpentine Floyd-Steinberg Error-Diffusion Dithering
 *    -> Gradasi kulit wajah sangat halus seperti foto asli, bebas belang/posterisasi!
 * 3. Tanpa watermark teks apa pun (100% bersih).
 */

/**
 * Membangun palet 256 warna optimal khusus untuk 1 frame menggunakan algoritma Median-Cut
 * pada ruang histogram RGB555 (32x32x32 = 32768 bucket) + LUT pemetaan langsung O(1).
 */
function buildAdaptivePaletteAndLUT(rgba, pixelCount) {
  const hist = new Uint32Array(32768);
  // Sampling langkah 2 piksel untuk kecepatan tinggi dengan akurasi warna identik
  const step = pixelCount > 120000 ? 8 : 4;
  for (let i = 0; i < pixelCount * 4; i += step) {
    const key = ((rgba[i] >> 3) << 10) | ((rgba[i + 1] >> 3) << 5) | (rgba[i + 2] >> 3);
    hist[key]++;
  }

  const colors = [];
  for (let k = 0; k < 32768; k++) {
    const count = hist[k];
    if (count > 0) {
      colors.push({
        r: ((k >> 10) & 31) * 8 + 4,
        g: ((k >> 5) & 31) * 8 + 4,
        b: (k & 31) * 8 + 4,
        count
      });
    }
  }

  if (colors.length === 0) {
    return {
      palette: new Uint8Array(256 * 3),
      lut: new Uint8Array(32768)
    };
  }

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
    // Bobot perseptual mata manusia (hijau > merah > biru)
    const maxSpan = Math.max(rRange * 1.1, gRange * 1.3, bRange);
    return { items, rRange, gRange, bRange, pop, score: maxSpan * Math.sqrt(pop) };
  };

  const boxes = [makeBox(colors)];

  while (boxes.length < 256) {
    // Pilih box dengan rentang warna * populasi terbesar yang masih bisa dibagi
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
    const rSpan = target.rRange * 1.1;
    const gSpan = target.gRange * 1.3;
    const bSpan = target.bRange;

    if (gSpan >= rSpan && gSpan >= bSpan) {
      target.items.sort((a, b) => a.g - b.g);
    } else if (rSpan >= bSpan) {
      target.items.sort((a, b) => a.r - b.r);
    } else {
      target.items.sort((a, b) => a.b - b.b);
    }

    // Bagi di titik median populasi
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

    const leftItems = target.items.slice(0, splitAt);
    const rightItems = target.items.slice(splitAt);
    boxes[bestIdx] = makeBox(leftItems);
    boxes.push(makeBox(rightItems));
  }

  // Hitung rata-rata tertimbang tiap box menjadi 256 warna palet
  const palette = new Uint8Array(256 * 3);
  const usedCount = boxes.length;
  for (let i = 0; i < usedCount; i++) {
    let rSum = 0, gSum = 0, bSum = 0, total = 0;
    for (const c of boxes[i].items) {
      rSum += c.r * c.count;
      gSum += c.g * c.count;
      bSum += c.b * c.count;
      total += c.count;
    }
    palette[i * 3] = Math.round(rSum / total);
    palette[i * 3 + 1] = Math.round(gSum / total);
    palette[i * 3 + 2] = Math.round(bSum / total);
  }

  // Cache pencarian nearest-color pada tabel RGB555 (hanya dihitung on-demand untuk warna yang benar-benar muncul!)
  const lut = new Int16Array(32768);
  lut.fill(-1);

  const findNearestIndex = (r, g, b) => {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const cached = lut[key];
    if (cached !== -1) return cached;

    const qr = ((key >> 10) & 31) * 8 + 4;
    const qg = ((key >> 5) & 31) * 8 + 4;
    const qb = (key & 31) * 8 + 4;

    let bestI = 0;
    let bestDist = 1e9;
    for (let i = 0; i < usedCount; i++) {
      const dr = qr - palette[i * 3];
      const dg = qg - palette[i * 3 + 1];
      const db = qb - palette[i * 3 + 2];
      // Jarak warna perseptual
      const dist = dr * dr * 2 + dg * dg * 4 + db * db;
      if (dist < bestDist) {
        bestDist = dist;
        bestI = i;
        if (dist === 0) break;
      }
    }
    lut[key] = bestI;
    return bestI;
  };

  return { palette, findNearestIndex };
}

/**
 * Kuantisasi piksel dengan Serpentine Floyd-Steinberg Dithering lembut (redaman 75% agar bebas bintik kasar)
 */
function ditherFrameToIndices(rgba, width, height, palette, findNearestIndex) {
  const total = width * height;
  const indices = new Uint8Array(total);

  // Buffer error 2 baris saja (sangat hemat memori!)
  let curErrR = new Float32Array(width + 2);
  let curErrG = new Float32Array(width + 2);
  let curErrB = new Float32Array(width + 2);
  let nxtErrR = new Float32Array(width + 2);
  let nxtErrG = new Float32Array(width + 2);
  let nxtErrB = new Float32Array(width + 2);

  const bleed = 0.72; // Redam sedikit error agar warna gelap tetap bersih tidak berbintik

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

      const r = Math.max(0, Math.min(255, Math.round(rgba[o] + curErrR[ex])));
      const g = Math.max(0, Math.min(255, Math.round(rgba[o + 1] + curErrG[ex])));
      const b = Math.max(0, Math.min(255, Math.round(rgba[o + 2] + curErrB[ex])));

      const idx = findNearestIndex(r, g, b);
      indices[p] = idx;

      const er = (r - palette[idx * 3]) * bleed;
      const eg = (g - palette[idx * 3 + 1]) * bleed;
      const eb = (b - palette[idx * 3 + 2]) * bleed;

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

    // Tukar baris error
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
 * Membuat GIF animasi di mana seluruh foto bergerak/bergantian langsung DI DALAM FRAME CANVA!
 */
export async function createFramedAnimatedGifBlob({
  frame,
  photos,
  composeStripToCanvas,
  height = 760,
  delayMs = 460
}) {
  const valid = photos.filter(Boolean);
  if (valid.length === 0) throw new Error('Tidak ada foto untuk dibuat GIF');

  const slotCount = frame.slots.length;
  const workCanvas = document.createElement('canvas');

  // Render frame pertama untuk menentukan ukuran pasti W x H dari frame Canva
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
  const pixelCount = W * H;
  const delayCs = Math.max(12, Math.round(delayMs / 10));

  const bytes = [];
  writeAscii(bytes, 'GIF89a');
  writeUint16LE(bytes, W);
  writeUint16LE(bytes, H);
  bytes.push(0x70, 0x00, 0x00);

  // NETSCAPE2.0 Infinite Loop
  bytes.push(0x21, 0xff, 0x0b);
  writeAscii(bytes, 'NETSCAPE2.0');
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

  // Setiap langkah animasi menggeser urutan shot di dalam slot frame sehingga tiap kotak di frame hidup bergerak!
  const totalSteps = valid.length;
  for (let step = 0; step < totalSteps; step++) {
    const cycledPhotos = new Array(slotCount);
    for (let s = 0; s < slotCount; s++) {
      cycledPhotos[s] = valid[(s + step) % valid.length];
    }

    await composeStripToCanvas({
      frame,
      photos: cycledPhotos,
      targetCanvas: workCanvas,
      mode: 'gif',
      customHeight: height
    });

    const rgba = ctx.getImageData(0, 0, W, H).data;
    const { palette, findNearestIndex } = buildAdaptivePaletteAndLUT(rgba, pixelCount);
    const indexed = ditherFrameToIndices(rgba, W, H, palette, findNearestIndex);

    bytes.push(0x21, 0xf9, 0x04, 0x04);
    writeUint16LE(bytes, delayCs);
    bytes.push(0x00, 0x00);

    bytes.push(0x2c);
    writeUint16LE(bytes, 0);
    writeUint16LE(bytes, 0);
    writeUint16LE(bytes, W);
    writeUint16LE(bytes, H);
    bytes.push(0x87);

    for (let i = 0; i < 768; i++) {
      bytes.push(palette[i]);
    }

    lzwEncode(indexed, bytes);
    await new Promise((r) => setTimeout(r, 0));
  }

  bytes.push(0x3b);
  workCanvas.width = 0;
  workCanvas.height = 0;

  return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
}

export async function createAnimatedGifBlob(
  photoCanvases,
  { maxWidth = 560, delayMs = 420 } = {}
) {
  const valid = photoCanvases.filter(Boolean);
  if (valid.length === 0) throw new Error('Tidak ada foto untuk dibuat GIF');

  const first = valid[0];
  const aspect = first.width / first.height || 1.5;
  const W = Math.min(maxWidth, first.width || 560);
  const H = Math.max(120, Math.round(W / aspect));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = W;
  workCanvas.height = H;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const bytes = [];

  // 1. GIF89a Header & Logical Screen Descriptor (tanpa Global Color Table; tiap frame punya Local Color Table 256 warna sendiri!)
  writeAscii(bytes, 'GIF89a');
  writeUint16LE(bytes, W);
  writeUint16LE(bytes, H);
  bytes.push(0x70, 0x00, 0x00);

  // 2. NETSCAPE2.0 Infinite Loop Extension
  bytes.push(0x21, 0xff, 0x0b);
  writeAscii(bytes, 'NETSCAPE2.0');
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

  const delayCs = Math.max(10, Math.round(delayMs / 10));
  const pixelCount = W * H;

  for (const srcCanvas of valid) {
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(srcCanvas, 0, 0, W, H);

    const rgba = ctx.getImageData(0, 0, W, H).data;
    const { palette, findNearestIndex } = buildAdaptivePaletteAndLUT(rgba, pixelCount);
    const indexed = ditherFrameToIndices(rgba, W, H, palette, findNearestIndex);

    // Graphic Control Extension
    bytes.push(0x21, 0xf9, 0x04, 0x04);
    writeUint16LE(bytes, delayCs);
    bytes.push(0x00, 0x00);

    // Image Descriptor dengan Local Color Table 256 warna (0x87 = LCT flag 1 | size 7 -> 256 entries)
    bytes.push(0x2c);
    writeUint16LE(bytes, 0);
    writeUint16LE(bytes, 0);
    writeUint16LE(bytes, W);
    writeUint16LE(bytes, H);
    bytes.push(0x87);

    // Tulis 256-warna Local Color Table khusus frame ini (768 bytes)
    for (let i = 0; i < 768; i++) {
      bytes.push(palette[i]);
    }

    lzwEncode(indexed, bytes);

    await new Promise((r) => setTimeout(r, 0));
  }

  bytes.push(0x3b);

  workCanvas.width = 0;
  workCanvas.height = 0;

  return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
}
