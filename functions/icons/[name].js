// Icones de l'application generees a la volee (PNG) : /icons/icon-180.png, icon-192.png, icon-512.png
const BG = [30, 64, 175];     // #1E40AF
const FG = [255, 255, 255];
const ACC = [147, 197, 253];  // #93C5FD
const F = ["11111", "10000", "10000", "11110", "10000", "10000", "10000"];
const A = ["00100", "01010", "10001", "10001", "11111", "10001", "10001"];

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (b) => {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
};

async function makePng(size) {
  const cell = Math.max(1, Math.floor((size * 0.52) / 11));
  const gw = 11 * cell, gh = 7 * cell;
  const x0 = Math.floor((size - gw) / 2), y0 = Math.floor((size - gh) / 2 - size * 0.04);
  const barW = Math.floor(size * 0.26), barH = Math.max(2, Math.floor(size * 0.035));
  const bx0 = Math.floor((size - barW) / 2), by0 = Math.floor(size * 0.68);
  const raw = new Uint8Array(size * (1 + size * 3));
  for (let y = 0; y < size; y++) {
    const row = y * (1 + size * 3);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      let c = BG;
      const gx = x - x0, gy = y - y0;
      if (gx >= 0 && gx < gw && gy >= 0 && gy < gh) {
        const col = Math.floor(gx / cell), r = Math.floor(gy / cell);
        const on = col < 5 ? F[r][col] === "1" : col >= 6 ? A[r][col - 6] === "1" : false;
        if (on) c = FG;
      } else if (x >= bx0 && x < bx0 + barW && y >= by0 && y < by0 + barH) c = ACC;
      const i = row + 1 + x * 3;
      raw[i] = c[0]; raw[i + 1] = c[1]; raw[i + 2] = c[2];
    }
  }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, size); dv.setUint32(4, size);
  ihdr[8] = 8; ihdr[9] = 2;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", z), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

const cache = {};
export async function onRequestGet({ params }) {
  const m = /^icon-(180|192|512)(?:\.png)?$/.exec(String(params.name || ""));
  if (!m) return new Response("Introuvable", { status: 404 });
  const size = Number(m[1]);
  cache[size] = cache[size] || (await makePng(size));
  return new Response(cache[size], { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
}
