/* =========================================================
   TalentOS Native App Icon Generator (/api/icon?size=192|512)
   Renders anti-aliased 3D layered emblem with proper Android
   adaptive maskable safe-zone scaling.
   ========================================================= */

const zlib = require("zlib");

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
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

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const abLenSq = abx * abx + aby * aby;
  const t = abLenSq > 0 ? Math.max(0, Math.min(1, (apx * abx + apy * aby) / abLenSq)) : 0;
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  return Math.hypot(px - cx, py - cy);
}

function insideDiamond(nx, ny, cy, rx, ry) {
  return Math.abs(nx) / rx + Math.abs(ny - cy) / ry <= 1.0;
}

function generateTalentOSIconPng(size, isMaskable) {
  const rowBytes = 1 + size * 3;
  const raw = Buffer.alloc(rowBytes * size);
  const scale = isMaskable ? 0.76 : 0.96; // Fits 80% adaptive safe circle cleanly

  for (let y = 0; y < size; y++) {
    const rowOffset = y * rowBytes;
    raw[rowOffset] = 0;

    for (let x = 0; x < size; x++) {
      const px = rowOffset + 1 + x * 3;
      const u = x / size;
      const v = y / size;

      // Rich midnight-slate to deep-indigo vertical & radial gradient
      const radial = Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.42) * 1.15);
      let r = Math.round(13 + radial * 18);
      let g = Math.round(20 + radial * 32);
      let b = Math.round(38 + radial * 64);

      // Subtle inner circular glow
      const distCenter = Math.hypot(u - 0.5, v - 0.5);
      if (distCenter < 0.38 * scale) {
        const glow = 1 - distCenter / (0.38 * scale);
        r = Math.min(255, Math.round(r + glow * 22));
        g = Math.min(255, Math.round(g + glow * 54));
        b = Math.min(255, Math.round(b + glow * 135));
      }

      // 2x2 Supersampling for smooth anti-aliased 3D TalentOS layers
      let topCover = 0;
      let strokeCover = 0;
      const offsets = [
        [-0.25, -0.25],
        [0.25, -0.25],
        [-0.25, 0.25],
        [0.25, 0.25],
      ];

      for (const [ox, oy] of offsets) {
        const nx = ((x + 0.5 + ox) / size - 0.5) / scale;
        const ny = ((y + 0.5 + oy) / size - 0.5) / scale;

        // Top diamond plate (filled bright royal blue)
        if (insideDiamond(nx, ny, -0.13, 0.30, 0.145)) {
          topCover += 0.25;
        }

        // Crisp white stroke outlines for all 3 stacked layers
        const strokeHalf = 0.024;
        const dTop = Math.min(
          distToSegment(nx, ny, 0, -0.275, 0.30, -0.13),
          distToSegment(nx, ny, 0.30, -0.13, 0, 0.015),
          distToSegment(nx, ny, 0, 0.015, -0.30, -0.13),
          distToSegment(nx, ny, -0.30, -0.13, 0, -0.275)
        );
        const dMid = Math.min(
          distToSegment(nx, ny, -0.30, 0.01, 0, 0.155),
          distToSegment(nx, ny, 0, 0.155, 0.30, 0.01)
        );
        const dBot = Math.min(
          distToSegment(nx, ny, -0.30, 0.145, 0, 0.29),
          distToSegment(nx, ny, 0, 0.29, 0.30, 0.145)
        );

        if (Math.min(dTop, dMid, dBot) <= strokeHalf) {
          strokeCover += 0.25;
        }
      }

      if (topCover > 0) {
        r = Math.round(r * (1 - topCover) + 37 * topCover);
        g = Math.round(g * (1 - topCover) + 99 * topCover);
        b = Math.round(b * (1 - topCover) + 235 * topCover);
      }

      if (strokeCover > 0) {
        r = Math.round(r * (1 - strokeCover) + 255 * strokeCover);
        g = Math.round(g * (1 - strokeCover) + 255 * strokeCover);
        b = Math.round(b * (1 - strokeCover) + 255 * strokeCover);
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const compressed = zlib.deflateSync(raw);

  return Buffer.concat([
    signature,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

module.exports = function handler(req, res) {
  const requested = Number(req.query?.size);
  const size = requested === 512 ? 512 : 192;
  const isMaskable = req.query?.variant === "maskable";
  const pngBuffer = generateTalentOSIconPng(size, isMaskable);

  res.setHeader("Content-Type", "image/png");
  res.setHeader("Cache-Control", "public, max-age=86400");
  return res.status(200).send(pngBuffer);
};
