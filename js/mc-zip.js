/* MindCraft zip (window.MCZip): read and write .zip files in the browser with no libraries.
   Reading uses the browser's own DecompressionStream('deflate-raw'); writing stores files as they are (no compression),
   which every unzip program and Trilium's import read.
     MCZip.read(arrayBuffer)  → Map(name → entry)        MCZip.bytes(entry) → Uint8Array     MCZip.text(entry) → string
     MCZip.write([{ name, data: Uint8Array | string }]) → Blob */
(function () {
  'use strict';
  const td = new TextDecoder('utf-8'), te = new TextEncoder();
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

  function read(buf) {
    const b = new Uint8Array(buf);
    let eocd = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('That is not a .zip file (no zip directory found).');
    let count = u16(b, eocd + 10), off = u32(b, eocd + 16);
    if (count === 0xffff || off === 0xffffffff) throw new Error('This zip is too big for the browser reader (zip64).');
    const out = new Map();
    for (let k = 0; k < count; k++) {
      if (u32(b, off) !== 0x02014b50) throw new Error('The zip directory is damaged.');
      const method = u16(b, off + 10), csize = u32(b, off + 20), size = u32(b, off + 24);
      const nl = u16(b, off + 28), el = u16(b, off + 30), cl = u16(b, off + 32), lho = u32(b, off + 42);
      const name = td.decode(b.subarray(off + 46, off + 46 + nl)).replace(/\\/g, '/');
      off += 46 + nl + el + cl;
      if (name.endsWith('/')) continue;
      const start = lho + 30 + u16(b, lho + 26) + u16(b, lho + 28);
      out.set(name, { name, size, method, data: b.subarray(start, start + csize) });
    }
    return out;
  }

  async function bytes(e) {
    if (e.method === 0) return e.data;
    if (e.method !== 8) throw new Error(`${e.name}: zip method ${e.method} is not supported`);
    const stream = new Blob([e.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function text(e) { return td.decode(await bytes(e)); }

  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(d) { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

  function write(files) {
    const parts = [], central = []; let off = 0;
    const d0 = new Date();
    const time = (d0.getHours() << 11) | (d0.getMinutes() << 5) | (d0.getSeconds() >> 1);
    const date = ((d0.getFullYear() - 1980) << 9) | ((d0.getMonth() + 1) << 5) | d0.getDate();
    for (const f of files) {
      const nb = te.encode(f.name), d = typeof f.data === 'string' ? te.encode(f.data) : f.data, crc = crc32(d);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(8, 0, true);
      h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true);
      h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
      parts.push(h, nb, d);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true);
      c.setUint16(10, 0, true); c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true);
      c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, nb.length, true);
      c.setUint32(42, off, true);
      central.push(c, nb);
      off += 30 + nb.length + d.length;
    }
    const csize = central.reduce((s, p) => s + p.byteLength, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, e], { type: 'application/zip' });
  }

  window.MCZip = { read, bytes, text, write, crc32 };
})();
