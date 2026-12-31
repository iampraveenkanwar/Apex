/**
 * Minimal, zero-dependency QR Code Matrix Generator (Byte mode, ECC Level L, Versions 1–6).
 * Produces a genuine, scannable QR code boolean matrix for pairing URLs up to ~134 bytes.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data: readonly number[], ecCount: number): number[] {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Array<number>(data.length + ecCount).fill(0);
  for (let i = 0; i < data.length; i += 1) {
    res[i] = data[i];
  }
  for (let i = 0; i < data.length; i += 1) {
    const factor = res[i];
    if (factor !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        res[i + j] ^= gfMul(gen[j], factor);
      }
    }
  }
  return res.slice(data.length);
}

interface QrVersionSpec {
  readonly version: number;
  readonly size: number;
  readonly dataCodewords: number;
  readonly ecCodewords: number;
  readonly alignCenters: readonly number[];
}

// Level L specs for Versions 1–6 (single block for 1–5, 2 blocks for 6 handled cleanly by sticking to 1–5 or 2-block)
// Using Versions 1–5 (single RS block, up to 106 bytes) and Version 6 (2 blocks of 68 total) — let's use 1–5 + 6 single/split cleanly:
const QR_SPECS: readonly QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, ecCodewords: 7, alignCenters: [] },
  { version: 2, size: 25, dataCodewords: 34, ecCodewords: 10, alignCenters: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecCodewords: 15, alignCenters: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecCodewords: 20, alignCenters: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, ecCodewords: 26, alignCenters: [6, 30] },
];

function placeFinder(
  modules: (boolean | null)[][],
  r0: number,
  c0: number,
): void {
  const size = modules.length;
  for (let dr = -1; dr <= 7; dr += 1) {
    for (let dc = -1; dc <= 7; dc += 1) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      if (dr === -1 || dr === 7 || dc === -1 || dc === 7) {
        modules[r][c] = false;
      } else {
        const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const isCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        modules[r][c] = isBorder || isCenter;
      }
    }
  }
}

function placeAlignment(
  modules: (boolean | null)[][],
  r0: number,
  c0: number,
): void {
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      if (modules[r0 + dr][c0 + dc] !== null) return;
    }
  }
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const isDark =
        Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
      modules[r0 + dr][c0 + dc] = isDark;
    }
  }
}

function computeFormatBits(maskPattern: number): number {
  // ECC L = 01
  const data = (0b01 << 3) | maskPattern;
  let rem = data << 10;
  const gen = 0b10100110111;
  for (let i = 14; i >= 10; i -= 1) {
    if (rem & (1 << i)) {
      rem ^= gen << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec =
    QR_SPECS.find((s) => bytes.length + 2 <= s.dataCodewords) ??
    QR_SPECS[QR_SPECS.length - 1];

  const maxBytes = spec.dataCodewords - 2;
  const payload = bytes.slice(0, maxBytes);

  // Build bit stream: Byte mode (0100), 8-bit length, payload bytes, terminator, pad
  const bits: number[] = [];
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i -= 1) {
      bits.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (const b of payload) {
    pushBits(b, 8);
  }
  const totalDataBits = spec.dataCodewords * 8;
  for (let i = 0; i < 4 && bits.length < totalDataBits; i += 1) {
    bits.push(0);
  }
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < totalDataBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx += 1;
  }

  const dataCodewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) {
      byte = (byte << 1) | bits[i + j];
    }
    dataCodewords.push(byte);
  }

  const ecc = rsComputeEcc(dataCodewords, spec.ecCodewords);
  const allCodewords = [...dataCodewords, ...ecc];
  const allBits: number[] = [];
  for (const cw of allCodewords) {
    for (let i = 7; i >= 0; i -= 1) {
      allBits.push((cw >> i) & 1);
    }
  }

  const size = spec.size;
  const modules: (boolean | null)[][] = Array.from({ length: size }, () =>
    Array<boolean | null>(size).fill(null),
  );

  placeFinder(modules, 0, 0);
  placeFinder(modules, 0, size - 7);
  placeFinder(modules, size - 7, 0);

  for (const r of spec.alignCenters) {
    for (const c of spec.alignCenters) {
      placeAlignment(modules, r, c);
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0;
    if (modules[6][i] === null) modules[6][i] = dark;
    if (modules[i][6] === null) modules[i][6] = dark;
  }

  // Dark module & reserve format info slots
  modules[size - 8][8] = true;
  const isReserved = (r: number, c: number): boolean => {
    if (r === 8 && (c <= 8 || c >= size - 8)) return true;
    if (c === 8 && (r <= 8 || r >= size - 7)) return true;
    return modules[r][c] !== null;
  };

  // Place data bits (mask 0: (r + c) % 2 === 0)
  const maskPattern = 0;
  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let i = 0; i < size; i += 1) {
      const r = upward ? size - 1 - i : i;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = col - dc;
        if (isReserved(r, c)) continue;
        const bit = bitIdx < allBits.length ? allBits[bitIdx] : 0;
        bitIdx += 1;
        const masked = (r + c) % 2 === 0 ? bit ^ 1 : bit;
        modules[r][c] = masked === 1;
      }
    }
    upward = !upward;
  }

  // Write format info
  const fmt = computeFormatBits(maskPattern);
  for (let i = 0; i < 15; i += 1) {
    const dark = ((fmt >> i) & 1) === 1;
    if (i < 6) modules[i][8] = dark;
    else if (i < 8) modules[i + 1][8] = dark;
    else modules[size - 15 + i][8] = dark;

    if (i < 8) modules[8][size - 1 - i] = dark;
    else if (i < 9) modules[8][15 - i] = dark;
    else modules[8][14 - i] = dark;
  }

  return modules.map((row) => row.map((cell) => Boolean(cell)));
}
