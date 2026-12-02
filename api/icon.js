/* =========================================================
   TalentOS Mobile App Icon Generator (/api/icon?size=192|512)
   Generates valid PNG app icons with zero external packages.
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

function generateTalentOSIconPng(size) {
  const rowBytes = 1 + size * 3;
  const raw = Buffer.alloc(rowBytes * size);

  const c1 = Math.floor(size * 0.24);
  const c2 = Math.floor(size * 0.76);
  const barLeft = Math.floor(size * 0.34);
  const barRight = Math.floor(size * 0.66);
  const b1 = Math.floor(size * 0.38);
  const b2 = Math.floor(size * 0.49);
  const b3 = Math.floor(size * 0.60);
  const barThick = Math.max(4, Math.floor(size * 0.045));

  for (let y = 0; y < size; y++) {
    const rowOffset = y * rowBytes;
    raw[rowOffset] = 0; // Filter type 0

    for (let x = 0; x < size; x++) {
      const px = rowOffset + 1 + x * 3;

      // Default dark slate background (#0f172a)
      let r = 15;
      let g = 23;
      let b = 42;

      // Inner blue badge (#2563eb)
      if (x >= c1 && x <= c2 && y >= c1 && y <= c2) {
        r = 37;
        g = 99;
        b = 235;

        // Three crisp white TalentOS bars (#ffffff)
        const inBarX = x >= barLeft && x <= barRight;
        const inBarY =
          (y >= b1 && y < b1 + barThick) ||
          (y >= b2 && y < b2 + barThick) ||
          (y >= b3 && y < b3 + barThick);

        if (inBarX && inBarY) {
          r = 255;
          g = 255;
          b = 255;
        }
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 2; // RGB color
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
  const pngBuffer = generateTalentOSIconPng(size);

  res.setHeader("Content-Type", "image/png");
  res.setHeader("Cache-Control", "public, max-age=86400");
  return res.status(200).send(pngBuffer);
};
