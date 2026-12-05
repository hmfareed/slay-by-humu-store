// Shared MP4 helpers: read our H.264 file, write H.264 + AAC (interleaved, faststart), encode AAC.
var SR = 48000, DURATION = 67.5;
// ───────── MP4 reading (our own simple files) ─────────
function boxes(dv, start, end) {
  const out = []; let o = start;
  while (o + 8 <= end) {
    let size = dv.getUint32(o); const type = String.fromCharCode(dv.getUint8(o + 4), dv.getUint8(o + 5), dv.getUint8(o + 6), dv.getUint8(o + 7));
    let hdr = 8; if (size === 1) { size = Number(dv.getBigUint64(o + 8)); hdr = 16; } if (size === 0) size = end - o;
    out.push({ type, start: o, body: o + hdr, end: o + size }); o += size;
  }
  return out;
}
const child = (dv, b, type) => boxes(dv, b.body, b.end).find((x) => x.type === type);
function readVideo(buf) {
  const dv = new DataView(buf), u = new Uint8Array(buf);
  const moov = boxes(dv, 0, buf.byteLength).find((b) => b.type === 'moov');
  const trak = boxes(dv, moov.body, moov.end).find((b) => b.type === 'trak');
  const mdia = child(dv, trak, 'mdia'), minf = child(dv, mdia, 'minf'), stbl = child(dv, minf, 'stbl');
  const mdhd = child(dv, mdia, 'mdhd'); const timescale = dv.getUint32(mdhd.body + 12), dur = dv.getUint32(mdhd.body + 16);
  const stsd = child(dv, stbl, 'stsd'); const avc1 = { body: stsd.body + 8 + 8 }; avc1.start = stsd.body + 8; avc1.end = avc1.start + dv.getUint32(avc1.start);
  const width = dv.getUint16(avc1.start + 8 + 24), height = dv.getUint16(avc1.start + 8 + 26);
  const avcCBox = boxes(dv, avc1.start + 8 + 78, avc1.end).find((b) => b.type === 'avcC');
  const avcC = u.slice(avcCBox.body, avcCBox.end);
  const stsz = child(dv, stbl, 'stsz'); const n = dv.getUint32(stsz.body + 8);
  const sizes = Array.from({ length: n }, (_, i) => dv.getUint32(stsz.body + 12 + i * 4));
  const stss = child(dv, stbl, 'stss'); const nk = dv.getUint32(stss.body + 4);
  const keys = new Set(Array.from({ length: nk }, (_, i) => dv.getUint32(stss.body + 8 + i * 4)));
  const stco = child(dv, stbl, 'stco'); if (dv.getUint32(stco.body + 4) !== 1) throw new Error('expected one chunk');
  let off = dv.getUint32(stco.body + 8);
  const samples = sizes.map((s, i) => { const d = u.subarray(off, off + s); off += s; return { data: d, key: keys.has(i + 1), dur: dur / n }; });
  return { width, height, timescale, samples, avcC, frameDur: dur / n };
}

// ───────── MP4 writing (video + audio) ─────────
function concat(parts) { const a = parts.map((p) => (p instanceof Uint8Array ? p : new Uint8Array(p))); const n = a.reduce((s, x) => s + x.length, 0); const o = new Uint8Array(n); let k = 0; for (const x of a) { o.set(x, k); k += x.length; } return o; }
function box(type, ...parts) { const body = concat(parts); const out = new Uint8Array(8 + body.length); new DataView(out.buffer).setUint32(0, out.length); out.set([...type].map((c) => c.charCodeAt(0)), 4); out.set(body, 8); return out; }
const u8 = (...v) => new Uint8Array(v), u16 = (v) => u8((v >> 8) & 255, v & 255), u32 = (v) => u8((v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255);
const full = (type, ver, flags, ...p) => box(type, u8(ver, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255), ...p);
const txt = (s) => new TextEncoder().encode(s);
const MATRIX = concat([u32(0x10000), u32(0), u32(0), u32(0), u32(0x10000), u32(0), u32(0), u32(0), u32(0x40000000)]);
function desc(tag, body) { return concat([u8(tag, body.length), body]); } // sizes < 128 here
function esds(asc, bitrate) {
  const dsi = desc(0x05, asc);
  const dcd = desc(0x04, concat([u8(0x40, 0x15, 0, 0, 0), u32(bitrate), u32(bitrate), dsi]));
  const sl = desc(0x06, u8(0x02));
  return full('esds', 0, 0, desc(0x03, concat([u16(0), u8(0), dcd, sl])));
}
function stbl(entry, samples, delta, chunks, withStss) {
  const n = samples.length;
  const stsc = []; let prev = -1;
  chunks.forEach((c, i) => { if (c.count !== prev) { stsc.push(u32(i + 1), u32(c.count), u32(1)); prev = c.count; } });
  const parts = [full('stsd', 0, 0, u32(1), entry), full('stts', 0, 0, u32(1), u32(n), u32(delta))];
  if (withStss) { const k = samples.map((s, i) => (s.key ? i + 1 : 0)).filter(Boolean); parts.push(full('stss', 0, 0, u32(k.length), ...k.map(u32))); }
  parts.push(full('stsc', 0, 0, u32(stsc.length / 3), ...stsc), full('stsz', 0, 0, u32(0), u32(n), ...samples.map((s) => u32(s.data.length))), full('stco', 0, 0, u32(chunks.length), ...chunks.map((c) => u32(c.offset))));
  return box('stbl', ...parts);
}
function writeMp4(v, a) {
  // interleave ~1 s chunks
  const vChunks = [], aChunks = [], order = [];
  const vPer = Math.round(v.timescale / v.frameDur);
  let vi = 0, ai = 0, sec = 0;
  while (vi < v.samples.length || ai < a.samples.length) {
    sec++;
    const vc = { samples: [] }; while (vi < v.samples.length && vi < sec * vPer) vc.samples.push(v.samples[vi++]);
    const ac = { samples: [] }; while (ai < a.samples.length && ai * 1024 < sec * SR) ac.samples.push(a.samples[ai++]);
    if (vc.samples.length) { vc.count = vc.samples.length; vChunks.push(vc); order.push(vc); }
    if (ac.samples.length) { ac.count = ac.samples.length; aChunks.push(ac); order.push(ac); }
  }
  const movieDur = Math.round(DURATION * 1000);
  const build = (base) => {
    let off = base; for (const c of order) { c.offset = off; off += c.samples.reduce((s, x) => s + x.data.length, 0); }
    const vEntry = box('avc1', new Uint8Array(6), u16(1), new Uint8Array(16), u16(v.width), u16(v.height), u32(0x480000), u32(0x480000), u32(0), u16(1), new Uint8Array(32), u16(0x18), u16(0xffff), box('avcC', v.avcC));
    const vTrak = box('trak', full('tkhd', 0, 3, u32(0), u32(0), u32(1), u32(0), u32(movieDur), new Uint8Array(8), u16(0), u16(0), u16(0), u16(0), MATRIX, u32(v.width << 16), u32(v.height << 16)),
      box('mdia', full('mdhd', 0, 0, u32(0), u32(0), u32(v.timescale), u32(Math.round(v.frameDur * v.samples.length)), u16(0x55c4), u16(0)), full('hdlr', 0, 0, u32(0), txt('vide'), new Uint8Array(12), txt('VideoHandler\0')),
        box('minf', full('vmhd', 0, 1, new Uint8Array(8)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), stbl(vEntry, v.samples, Math.round(v.frameDur), vChunks, true))));
    const aEntry = box('mp4a', new Uint8Array(6), u16(1), new Uint8Array(8), u16(2), u16(16), u16(0), u16(0), u32(SR * 65536), esds(a.asc, a.bitrate));
    const aTrak = box('trak', full('tkhd', 0, 3, u32(0), u32(0), u32(2), u32(0), u32(movieDur), new Uint8Array(8), u16(0), u16(1), u16(0x0100), u16(0), MATRIX, u32(0), u32(0)),
      box('mdia', full('mdhd', 0, 0, u32(0), u32(0), u32(SR), u32(a.samples.length * 1024), u16(0x55c4), u16(0)), full('hdlr', 0, 0, u32(0), txt('soun'), new Uint8Array(12), txt('SoundHandler\0')),
        box('minf', full('smhd', 0, 0, u16(0), u16(0)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), stbl(aEntry, a.samples, 1024, aChunks, false))));
    const mvhd = full('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(movieDur), u32(0x10000), u16(0x0100), new Uint8Array(10), MATRIX, new Uint8Array(24), u32(3));
    return box('moov', mvhd, vTrak, aTrak);
  };
  const ftyp = box('ftyp', txt('isom'), u32(512), txt('isomiso2avc1mp41'));
  const moovLen = build(0).length;
  const moov = build(ftyp.length + moovLen + 8);
  const mdatSize = 8 + order.reduce((s, c) => s + c.samples.reduce((t, x) => t + x.data.length, 0), 0);
  const parts = [ftyp, moov, concat([u32(mdatSize), txt('mdat')])];
  for (const c of order) for (const s of c.samples) parts.push(s.data);
  return new Blob(parts, { type: 'video/mp4' });
}


async function encodeAac(L, R, bitrate = 192000) {
  const total = L.length, samples = []; let asc = null, err = null;
  const enc = new AudioEncoder({ output: (c, meta) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); samples.push({ data: d }); if (meta?.decoderConfig?.description && !asc) asc = new Uint8Array(meta.decoderConfig.description); }, error: (e) => (err = e) });
  enc.configure({ codec: 'mp4a.40.2', sampleRate: SR, numberOfChannels: 2, bitrate });
  for (let i = 0; i < total; i += 4800) {
    const n = Math.min(4800, total - i), d = new Float32Array(n * 2);
    d.set(L.subarray(i, i + n), 0); d.set(R.subarray(i, i + n), n);
    enc.encode(new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / SR) * 1e6), data: d }));
  }
  await enc.flush(); enc.close(); if (err) throw err;
  return { samples, asc: asc || u8(0x11, 0x90), bitrate };
}
