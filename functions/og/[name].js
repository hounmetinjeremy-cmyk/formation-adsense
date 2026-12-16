// Image d'aperçu (Open Graph) générée à la volée en PNG 1200x630 : /og/formation.png
// Utilisée par WhatsApp, Facebook, etc. quand le lien est partagé.
const W = 1200, H = 630;
const C1 = [30, 64, 175];   // #1E40AF
const C2 = [37, 99, 235];   // #2563EB
const COLORS = [null, [255, 255, 255], [147, 197, 253]]; // 1 = blanc, 2 = bleu clair

const G = {
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  A: ["00100", "01010", "10001", "10001", "11111", "10001", "10001"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
};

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

async function makePng() {
  const mask = new Uint8Array(W * H);
  const fill = (x, y, w, h, v) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) mask[j * W + i] = v;
  };
  const text = (s, cell, y, v) => {
    let x = Math.floor((W - (s.length * 6 - 1) * cell) / 2);
    for (const ch of s) {
      const g = G[ch];
      if (g) for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) {
        if (g[r][c] === "1") fill(x + c * cell, y + r * cell, cell, cell, v);
      }
      x += 6 * cell;
    }
  };
  text("FORMATION", 18, 90, 1);
  text("ADSENSE", 18, 246, 1);
  fill(450, 408, 300, 10, 2);
  text("TES STATUTS EN REVENUS", 8, 450, 1);
  text("1 500 FCFA", 8, 540, 2);

  const stride = 1 + W * 3;
  const raw = new Uint8Array(H * stride);
  for (let y = 0; y < H; y++) {
    const row = y * stride;
    raw[row] = 0;
    for (let x = 0; x < W; x++) {
      const m = mask[y * W + x];
      let c;
      if (m) c = COLORS[m];
      else {
        const t = (x / W + y / H) / 2;
        c = [0, 1, 2].map((k) => Math.round(C1[k] + (C2[k] - C1[k]) * t));
      }
      const i = row + 1 + x * 3;
      raw[i] = c[0]; raw[i + 1] = c[1]; raw[i + 2] = c[2];
    }
  }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W); dv.setUint32(4, H);
  ihdr[8] = 8; ihdr[9] = 2;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", z), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

let cache = null;
export async function onRequestGet({ params }) {
  if (!/^formation(?:\.png)?$/.test(String(params.name || ""))) return new Response("Introuvable", { status: 404 });
  cache = cache || (await makePng());
  return new Response(cache, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
}
