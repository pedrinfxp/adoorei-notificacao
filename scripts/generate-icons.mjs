import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ICONS_DIR = path.resolve(process.cwd(), "icons");
fs.mkdirSync(ICONS_DIR, { recursive: true });

// CRC32 helper for PNG chunks
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([lenBuf, combined, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Signed distance to a rounded box centered at (0,0) with half-extents (bx, by) and corner radius r
function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inDist = Math.min(Math.max(qx, qy), 0);
  return outDist + inDist - r;
}

/**
 * Renders the Adoorei app icon (solid black background, white heart body + magenta top-right lobe).
 * Solid background ensures iOS applies its native squircle mask cleanly without white/transparent fringes.
 */
function renderAdooreiIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const aa = 1.5 / (size * 0.5); // anti-alias feather in normalized [-1, 1] coords

  // Heart geometry parameters in normalized space
  const s = 0.305;
  const tipRounding = 0.065;
  const yOffset = 0.075; // visually center the heart vertically
  const angle = -0.04; // subtle tilt matching the Adoorei mark
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  // Colors
  const bgR = 5, bgG = 5, bgB = 7;
  const whiteR = 255, whiteG = 255, whiteB = 255;
  const pinkR = 247, pinkG = 8, pinkB = 122; // #F7087A vibrant Adoorei magenta

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      // Normalized coords in [-1, 1]
      const nx = ((px + 0.5) / size) * 2 - 1;
      const ny = ((py + 0.5) / size) * 2 - 1 - yOffset;

      // Apply slight tilt
      const rx = nx * cosA - ny * sinA;
      const ry = nx * sinA + ny * cosA;

      // Rotate +45 deg into (u, v) heart construction space
      const invSqrt2 = Math.SQRT1_2;
      const u = (rx + ry) * invSqrt2;
      const v = (ry - rx) * invSqrt2;

      // Heart base = rounded diamond + left circle + right circle
      const dBox = sdRoundedBox(u, v, s, s, tipRounding);
      const dLeft = Math.hypot(u + s, v) - s;
      const dRight = Math.hypot(u, v + s) - s;
      const dHeart = Math.min(dBox, dLeft, dRight);

      // Pink lobe circle aligned to top-right lobe and clipped cleanly inside heart (zero white fringe)
      const dPink = Math.hypot(u + 0.01, v + s - 0.005) - (s + 0.018);

      const heartAlpha = 1 - smoothstep(-aa, aa, dHeart);
      const pinkAlpha = 1 - smoothstep(-aa, aa, dPink);

      // Composite: background -> white heart -> pink lobe clipped to heart
      let r = bgR;
      let g = bgG;
      let b = bgB;

      // White heart layer
      r = r * (1 - heartAlpha) + whiteR * heartAlpha;
      g = g * (1 - heartAlpha) + whiteG * heartAlpha;
      b = b * (1 - heartAlpha) + whiteB * heartAlpha;

      // Pink lobe layer strictly clipped to heart silhouette
      const lobeMask = pinkAlpha * heartAlpha;
      r = r * (1 - lobeMask) + pinkR * lobeMask;
      g = g * (1 - lobeMask) + pinkG * lobeMask;
      b = b * (1 - lobeMask) + pinkB * lobeMask;

      const idx = (py * size + px) * 4;
      rgba[idx] = Math.round(r);
      rgba[idx + 1] = Math.round(g);
      rgba[idx + 2] = Math.round(b);
      rgba[idx + 3] = 255;
    }
  }

  return encodePNG(size, size, rgba);
}

// Generate SVG icon for crisp in-UI preview
const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">
  <defs>
    <clipPath id="heartClip">
      <path d="M-24 -24 H24 V16 A8 8 0 0 1 16 24 H-24 Z"/>
      <circle cx="-24" cy="0" r="24"/>
      <circle cx="0" cy="-24" r="24"/>
    </clipPath>
  </defs>
  <rect width="120" height="120" rx="28" fill="#050507"/>
  <g transform="translate(60 64.5) rotate(-2.3) rotate(45)">
    <g clip-path="url(#heartClip)">
      <rect x="-52" y="-52" width="104" height="104" fill="#FFFFFF"/>
      <circle cx="0.9" cy="-23.8" r="24.2" fill="#F7087A"/>
    </g>
  </g>
</svg>
`;

fs.writeFileSync(path.join(ICONS_DIR, "adoorei.svg"), svgContent, "utf8");
fs.writeFileSync(path.join(ICONS_DIR, "icon-512.png"), renderAdooreiIcon(512));
fs.writeFileSync(path.join(ICONS_DIR, "icon-192.png"), renderAdooreiIcon(192));
fs.writeFileSync(path.join(ICONS_DIR, "apple-touch-icon.png"), renderAdooreiIcon(180));
fs.writeFileSync(path.join(ICONS_DIR, "favicon-32.png"), renderAdooreiIcon(32));

console.log("Generated icons in", ICONS_DIR);
