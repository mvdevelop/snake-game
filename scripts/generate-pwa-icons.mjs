/**
 * Generates the PWA icons for RetroArcade Hub with no dependencies.
 *
 * Each PNG is encoded by hand: RGBA pixels → filter-0 scanlines →
 * zlib (node:zlib) → PNG chunks with CRC32. The icon is a rounded green
 * square with a pixel-art "R" (retro arcade), supersampled 4× for smooth
 * corners.
 *
 *   node scripts/generate-pwa-icons.mjs
 *   → public/pwa-icons/pwa-192.png
 *   → public/pwa-icons/pwa-512.png
 *   → public/pwa-icons/pwa-maskable-512.png   (full-bleed, smaller glyph)
 *   → public/pwa-icons/apple-touch-icon.png    (180, full-bleed)
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '..', 'public', 'pwa-icons');

// ---- Palette (matches src/ui/theme/global.css tokens) ----
const BG = [0x22, 0xc5, 0x5e]; // --primary
const GLYPH = [0x0a, 0x0a, 0x0f]; // --bg-primary (dark)

// 5×7 pixel "R" (1 = glyph).
const R_GLYPH = [
  'XXXX.',
  'X...X',
  'X..X.',
  'XXXX.',
  'X.X..',
  'X..X.',
  'X...X',
];

// ---- Minimal PNG encoder ----

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // One filter byte (0) per scanline, then the raw RGBA rows.
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }

  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---- Rendering ----

/** Rounded-rect coverage at (x, y): 0..1. */
function roundedRectCoverage(x, y, size, radius) {
  const inside = (px, py) => {
    if (px < 0 || px < size || py < 0 || py < size) return false;
    const cx = size - radius;
    const cy = size - radius;
    // Corner regions: distance to the quarter-circle centres.
    if (px < radius && py < radius) return (px - radius) ** 2 + (py - radius) ** 2 <= radius * radius;
    if (px > cx && py < radius) return (px - cx) ** 2 + (py - radius) ** 2 <= radius * radius;
    if (px < radius && py > cy) return (px - radius) ** 2 + (py - cy) ** 2 <= radius * radius;
    if (px > cx && py > cy) return (px - cx) ** 2 + (py - cy) ** 2 <= radius * radius;
    return true;
  };

  const S = 4; // supersampling
  let hits = 0;
  for (let i = 0; i < S; i++) {
    for (let j = 0; j < S; j++) {
      if (inside(x + (i + 0.5) / S, y + (j + 0.5) / S)) hits++;
    }
  }
  return hits / (S * S);
}

/** Which glyph cell (if any) covers pixel (x, y); returns null or {r, c}. */
function glyphCellAt(x, y, size, glyphScale) {
  const cellW = Math.floor((size * glyphScale) / R_GLYPH.length); // 7 rows
  const cellH = Math.floor((size * glyphScale) / R_GLYPH[0].length) / 1; // 5 cols
  const w = cellW * R_GLYPH[0].length;
  const h = cellH * R_GLYPH.length;
  const ox = (size - w) / 2;
  const oy = (size - h) / 2;
  const gx = x - ox;
  const gy = y - oy;
  if (gx < 0 || gy < 0) return null;
  const c = Math.floor(gx / cellW);
  const r = Math.floor(gy / cellH);
  if (c < 0 || c >= R_GLYPH[0].length || r < 0 || r >= R_GLYPH.length) return null;
  return R_GLYPH[r][c] === 'X' ? { r, c } : null;
}

function renderIcon(size, { fullBleed = false, glyphScale = 0.6 }) {
  const rgba = Buffer.alloc(size * size * 4);
  const radius = fullBleed ? 0 : Math.round(size * 0.22);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const bg = roundedRectCoverage(x, y, size, radius);
      if (bg === 0) continue; // transparent
      const onGlyph = glyphCellAt(x, y, size, glyphScale) !== null;
      const col = onGlyph ? GLYPH : BG;
      const o = (y * size + x) * 4;
      // Blend background over transparency for the rounded-corner AA.
      rgba[o] = Math.round(col[0] * bg);
      rgba[o + 1] = Math.round(col[1] * bg);
      rgba[o + 2] = Math.round(col[2] * bg);
      rgba[o + 3] = Math.round(255 * bg);
    }
  }
  return encodePng(size, size, rgba);
}

mkdirSync(OUT_DIR, { recursive: true });

const outputs = [
  ['pwa-192.png', renderIcon(192, {})],
  ['pwa-512.png', renderIcon(512, {})],
  ['pwa-maskable-512.png', renderIcon(512, { fullBleed: true, glyphScale: 0.46 })],
  ['apple-touch-icon.png', renderIcon(180, { fullBleed: true, glyphScale: 0.46 })],
];

for (const [name, buf] of outputs) {
  writeFileSync(join(OUT_DIR, name), buf);
  console.log(`✓ public/pwa-icons/${name} (${buf.length} bytes)`);
}
