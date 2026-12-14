import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const ICONS_DIR = join(process.cwd(), 'public', 'icons');
mkdirSync(ICONS_DIR, { recursive: true });

// Crisp geometric SVG icon matching the application brand mark
const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#0f172a"/>
  <rect x="48" y="48" width="416" height="416" rx="76" fill="#1d4ed8"/>
  <text x="256" y="308" text-anchor="middle" font-family="system-ui,Segoe UI,Arial,sans-serif" font-size="210" font-weight="700" fill="#ffffff">UB</text>
</svg>
`;
writeFileSync(join(ICONS_DIR, 'icon.svg'), svgIcon, 'utf8');

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);
  return Buffer.concat([len, typeBytes, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function drawRoundedRectMask(nx, ny, margin, radius) {
  const min = margin;
  const max = 1 - margin;
  if (nx < min || nx > max || ny < min || ny > max) {
    return false;
  }
  const cx = Math.max(min + radius, Math.min(max - radius, nx));
  const cy = Math.max(min + radius, Math.min(max - radius, ny));
  const dx = nx - cx;
  const dy = ny - cy;
  return dx * dx + dy * dy <= radius * radius;
}

// 5x7 bitmap glyphs for 'U' and 'B' so PNG icons render crisp 'UB' lettering with zero external native deps
const GLYPH_U = ['10001', '10001', '10001', '10001', '10001', '10001', '01110'];

const GLYPH_B = ['11110', '10001', '10001', '11110', '10001', '10001', '11110'];

function isGlyphPixel(nx, ny, maskable) {
  const scale = maskable ? 0.44 : 0.54;
  const left = 0.5 - scale * 0.5;
  const top = 0.5 - scale * 0.36;
  const gx = (nx - left) / scale;
  const gy = (ny - top) / (scale * 0.72);
  if (gx < 0 || gx > 1 || gy < 0 || gy > 1) {
    return false;
  }

  const row = Math.min(6, Math.floor(gy * 7));
  // Split horizontally: U (0..0.44), gap (0.44..0.56), B (0.56..1.0)
  if (gx < 0.44) {
    const col = Math.min(4, Math.floor((gx / 0.44) * 5));
    return GLYPH_U[row][col] === '1';
  }
  if (gx > 0.56) {
    const col = Math.min(4, Math.floor(((gx - 0.56) / 0.44) * 5));
    return GLYPH_B[row][col] === '1';
  }
  return false;
}

function generateIcon(size, filename, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5) / size;
      const offset = (y * size + x) * 4;

      let r = 15;
      let g = 23;
      let b = 42;
      let a = 255;

      const inInner = maskable
        ? drawRoundedRectMask(nx, ny, 0.12, 0.14)
        : drawRoundedRectMask(nx, ny, 0.08, 0.15);

      if (!maskable && !drawRoundedRectMask(nx, ny, 0.0, 0.18)) {
        a = 0;
      } else if (isGlyphPixel(nx, ny, maskable)) {
        r = 255;
        g = 255;
        b = 255;
      } else if (inInner) {
        r = 29;
        g = 78;
        b = 216;
      }

      rgba[offset] = r;
      rgba[offset + 1] = g;
      rgba[offset + 2] = b;
      rgba[offset + 3] = a;
    }
  }

  const pngBuffer = encodePng(size, size, rgba);
  if (filename) {
    writeFileSync(join(ICONS_DIR, filename), pngBuffer);
  }
  return pngBuffer;
}

function writeIco(entries, outputPath) {
  // Windows ICONDIR header (6 bytes) + ICONDIRENTRY (16 bytes each) + PNG image payloads
  const count = entries.length;
  const headerSize = 6 + count * 16;
  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = icon
  header.writeUInt16LE(count, 4);

  let offset = headerSize;
  const buffers = [header];
  for (let i = 0; i < count; i++) {
    const { size, png } = entries[i];
    const entryOffset = 6 + i * 16;
    header[entryOffset] = size >= 256 ? 0 : size;
    header[entryOffset + 1] = size >= 256 ? 0 : size;
    header[entryOffset + 2] = 0;
    header[entryOffset + 3] = 0;
    header.writeUInt16LE(1, entryOffset + 4); // planes
    header.writeUInt16LE(32, entryOffset + 6); // bpp
    header.writeUInt32LE(png.length, entryOffset + 8);
    header.writeUInt32LE(offset, entryOffset + 12);
    offset += png.length;
    buffers.push(png);
  }

  writeFileSync(outputPath, Buffer.concat(buffers));
}

generateIcon(180, 'apple-touch-icon-180x180.png', false);
generateIcon(192, 'icon-192x192.png', false);
generateIcon(512, 'icon-512x512.png', false);
generateIcon(512, 'icon-maskable-512x512.png', true);

writeIco(
  [
    { size: 256, png: generateIcon(256, null, false) },
    { size: 48, png: generateIcon(48, null, false) },
    { size: 32, png: generateIcon(32, null, false) },
    { size: 16, png: generateIcon(16, null, false) },
  ],
  join(ICONS_DIR, 'icon.ico'),
);
console.log('Generated PWA icons + Windows icon.ico in public/icons');
