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

export function generateQRMatrix(text) {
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

export function renderQRToCanvas(canvas, urlText) {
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
