/**
 * Bộ sinh mã QR Code chuẩn ISO/IEC 18004 (Byte mode, ECC Level M, Version 1–10)
 * Thuần JavaScript nội bộ, không phụ thuộc thư viện hay mạng ngoài.
 */

// Bảng GF(256) với đa thức nguyên thủy 0x11d (285)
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

function rsGeneratorPoly(degree) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data, eccCount) {
  const gen = rsGeneratorPoly(eccCount);
  const res = new Uint8Array(eccCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    res.copyWithin(0, 1);
    res[eccCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < eccCount; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return res;
}

// Cấu hình ECC Level M cho Version 1..10: [dataCodewords, eccPerBlock, numBlocksGroup1, dataPerBlock1, numBlocksGroup2, dataPerBlock2]
const VERSION_M_TABLE = {
  1: [16, 10, 1, 16, 0, 0],
  2: [28, 16, 1, 28, 0, 0],
  3: [44, 26, 1, 44, 0, 0],
  4: [64, 18, 2, 32, 0, 0],
  5: [86, 24, 2, 43, 0, 0],
  6: [108, 16, 4, 27, 0, 0],
  7: [124, 18, 4, 31, 0, 0],
  8: [154, 22, 2, 38, 2, 39],
  9: [182, 22, 3, 36, 2, 37],
  10: [216, 26, 4, 43, 1, 44],
};

// Vị trí Alignment Pattern cho Version 1..10
const ALIGNMENT_POSITIONS = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

// Format info 15-bit cho ECC Level M (00) và mask 0..7 (đã XOR với 0x5412)
const FORMAT_BITS_M = [
  0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0,
];

// Version info 18-bit cho Version 7..10
const VERSION_BITS = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
};

function encodeUtf8Bytes(str) {
  if (typeof TextEncoder !== 'undefined') {
    return Array.from(new TextEncoder().encode(str));
  }
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return bytes;
}

function selectVersion(byteLen) {
  for (let v = 1; v <= 10; v++) {
    const dataCap = VERSION_M_TABLE[v][0];
    const headerBits = v <= 9 ? 4 + 8 : 4 + 16;
    const neededBytes = Math.ceil((headerBits + byteLen * 8) / 8);
    if (neededBytes <= dataCap) return v;
  }
  throw new Error('URL quá dài để tạo mã QR (tối đa ~213 ký tự).');
}

function buildCodewords(bytes, version) {
  const [dataCap, eccPerBlock, b1, d1, b2, d2] = VERSION_M_TABLE[version];
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  // Mode: Byte (0100)
  pushBits(0b0100, 4);
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = dataCap * 8;
  const termLen = Math.min(4, maxBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    dataBytes.push(byte);
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataBytes.length < dataCap) {
    dataBytes.push(padBytes[padIdx % 2]);
    padIdx++;
  }

  // Chia block & tính ECC
  const dataBlocks = [];
  const eccBlocks = [];
  let offset = 0;
  for (let i = 0; i < b1; i++) {
    const slice = new Uint8Array(dataBytes.slice(offset, offset + d1));
    offset += d1;
    dataBlocks.push(slice);
    eccBlocks.push(rsComputeEcc(slice, eccPerBlock));
  }
  for (let i = 0; i < b2; i++) {
    const slice = new Uint8Array(dataBytes.slice(offset, offset + d2));
    offset += d2;
    dataBlocks.push(slice);
    eccBlocks.push(rsComputeEcc(slice, eccPerBlock));
  }

  const finalBytes = [];
  const maxDataLen = Math.max(d1, d2);
  for (let i = 0; i < maxDataLen; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) finalBytes.push(block[i]);
    }
  }
  for (let i = 0; i < eccPerBlock; i++) {
    for (const block of eccBlocks) {
      finalBytes.push(block[i]);
    }
  }

  return finalBytes;
}

function createEmptyMatrix(size) {
  const modules = Array.from({ length: size }, () => new Uint8Array(size));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
  return { modules, isFunc, size };
}

function setFuncModule(grid, r, c, val) {
  if (r < 0 || c < 0 || r >= grid.size || c >= grid.size) return;
  grid.modules[r][c] = val ? 1 : 0;
  grid.isFunc[r][c] = 1;
}

function placeFinderPattern(grid, top, left) {
  for (let r = -1; r <= 7; r++) {
    for (let c = -1; c <= 7; c++) {
      const rr = top + r;
      const cc = left + c;
      if (rr < 0 || cc < 0 || rr >= grid.size || cc >= grid.size) continue;
      const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
      const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
      const inInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      setFuncModule(grid, rr, cc, inOuter && (onBorder || inInner));
    }
  }
}

function placeAlignmentPattern(grid, centerR, centerC) {
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      const dist = Math.max(Math.abs(r), Math.abs(c));
      setFuncModule(grid, centerR + r, centerC + c, dist !== 1);
    }
  }
}

function placeFunctionPatterns(grid, version) {
  const s = grid.size;
  placeFinderPattern(grid, 0, 0);
  placeFinderPattern(grid, 0, s - 7);
  placeFinderPattern(grid, s - 7, 0);

  // Timing patterns
  for (let i = 8; i < s - 8; i++) {
    setFuncModule(grid, 6, i, i % 2 === 0);
    setFuncModule(grid, i, 6, i % 2 === 0);
  }

  // Dark module
  setFuncModule(grid, s - 8, 8, 1);

  // Alignment patterns
  const pos = ALIGNMENT_POSITIONS[version] || [];
  for (const r of pos) {
    for (const c of pos) {
      if ((r <= 8 && c <= 8) || (r <= 8 && c >= s - 9) || (r >= s - 9 && c <= 8)) {
        continue;
      }
      placeAlignmentPattern(grid, r, c);
    }
  }

  // Reserve format info areas
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      setFuncModule(grid, 8, i, 0);
      setFuncModule(grid, i, 8, 0);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFuncModule(grid, 8, s - 1 - i, 0);
    if (i < 7) setFuncModule(grid, s - 1 - i, 8, 0);
  }

  // Version info (Version >= 7)
  if (version >= 7) {
    const vBits = VERSION_BITS[version];
    for (let i = 0; i < 18; i++) {
      const bit = (vBits >> i) & 1;
      const a = Math.floor(i / 3);
      const b = i % 3;
      setFuncModule(grid, a, s - 11 + b, bit);
      setFuncModule(grid, s - 11 + b, a, bit);
    }
  }
}

function placeDataBits(grid, codewords) {
  const s = grid.size;
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let right = s - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < s; step++) {
      const r = upward ? s - 1 - step : step;
      for (let colOffset = 0; colOffset < 2; colOffset++) {
        const c = right - colOffset;
        if (grid.isFunc[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        grid.modules[r][c] = bit;
      }
    }
    upward = !upward;
  }
}

function applyMaskAndFormat(grid, maskId) {
  const s = grid.size;
  for (let r = 0; r < s; r++) {
    for (let c = 0; c < s; c++) {
      if (grid.isFunc[r][c]) continue;
      let invert = false;
      switch (maskId) {
        case 0: invert = (r + c) % 2 === 0; break;
        case 1: invert = r % 2 === 0; break;
        case 2: invert = c % 3 === 0; break;
        case 3: invert = (r + c) % 3 === 0; break;
        case 4: invert = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; break;
        case 5: invert = ((r * c) % 2) + ((r * c) % 3) === 0; break;
        case 6: invert = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0; break;
        case 7: invert = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0; break;
      }
      if (invert) grid.modules[r][c] ^= 1;
    }
  }

  const fmt = FORMAT_BITS_M[maskId];
  for (let i = 0; i <= 5; i++) setFuncModule(grid, 8, i, (fmt >> i) & 1);
  setFuncModule(grid, 8, 7, (fmt >> 6) & 1);
  setFuncModule(grid, 8, 8, (fmt >> 7) & 1);
  setFuncModule(grid, 7, 8, (fmt >> 8) & 1);
  for (let i = 9; i < 15; i++) setFuncModule(grid, 14 - i, 8, (fmt >> i) & 1);

  for (let i = 0; i < 8; i++) setFuncModule(grid, 8, s - 1 - i, (fmt >> (14 - i)) & 1);
  for (let i = 0; i < 7; i++) setFuncModule(grid, s - 1 - i, 8, (fmt >> i) & 1);
}

function scorePenalty(modules) {
  const s = modules.length;
  let penalty = 0;

  // Rule 1: 5+ consecutive same-color modules
  for (let r = 0; r < s; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < s; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < s; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < s; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < s - 1; r++) {
    for (let c = 0; c < s - 1; c++) {
      const sum =
        modules[r][c] + modules[r][c + 1] + modules[r + 1][c] + modules[r + 1][c + 1];
      if (sum === 0 || sum === 4) penalty += 3;
    }
  }

  return penalty;
}

/**
 * Tạo ma trận QR Code (0 = trắng, 1 = đen) cho chuỗi văn bản/URL bất kỳ.
 * @param {string} text
 * @returns {{ version: number, size: number, modules: Uint8Array[] }}
 */
export function generateQrMatrix(text) {
  const value = String(text ?? '').trim();
  if (!value) {
    throw new Error('Vui lòng nhập đường dẫn URL để tạo mã QR.');
  }

  const bytes = encodeUtf8Bytes(value);
  const version = selectVersion(bytes.length);
  const size = 21 + (version - 1) * 4;
  const codewords = buildCodewords(bytes, version);

  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestModules = null;

  for (let maskId = 0; maskId < 8; maskId++) {
    const grid = createEmptyMatrix(size);
    placeFunctionPatterns(grid, version);
    placeDataBits(grid, codewords);
    applyMaskAndFormat(grid, maskId);

    const p = scorePenalty(grid.modules);
    if (p < bestPenalty) {
      bestPenalty = p;
      bestMask = maskId;
      bestModules = grid.modules;
    }
  }

  return { version, size, mask: bestMask, modules: bestModules };
}

/**
 * Vẽ mã QR sắc nét lên thẻ <canvas> với quiet-zone trắng 4 module.
 * @param {HTMLCanvasElement} canvas
 * @param {string} text
 * @param {{ targetSize?: number, quietZone?: number }} [options]
 */
export function renderQrToCanvas(canvas, text, options = {}) {
  const { targetSize = 240, quietZone = 4 } = options;
  const { size, modules } = generateQrMatrix(text);
  const totalModules = size + quietZone * 2;
  const scale = Math.max(4, Math.floor(targetSize / totalModules));
  const pixelSize = totalModules * scale;

  canvas.width = pixelSize;
  canvas.height = pixelSize;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, pixelSize, pixelSize);

  ctx.fillStyle = '#111827';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) {
        ctx.fillRect((c + quietZone) * scale, (r + quietZone) * scale, scale, scale);
      }
    }
  }
}
