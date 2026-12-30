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

export async function createFramedLiveGifBlob({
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
export {
  createFramedLiveGifBlob as createFramedAnimatedGifBlob,
  createFramedLiveGifBlob as createAnimatedGifBlob
};

