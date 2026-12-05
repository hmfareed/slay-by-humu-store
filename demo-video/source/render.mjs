// Usage:
//   node render.mjs stills 2 7.5 12 ...   → stills/t-<sec>.png for quick review
//   node render.mjs frames [from] [to]    → frames/NNNNN.jpg
//   node render.mjs encode out.mp4        → encode frames/ into an MP4
import http from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, createReadStream, statSync } from 'node:fs';
import path from 'node:path';
import { launch } from './cdp.mjs';

const ROOT = path.resolve(process.env.ROOT || 'motion');
const FRAMES = path.resolve(process.env.FRAMES || 'frames');
const VW = Number(process.env.VW || 1920), VH = Number(process.env.VH || 1080);
const [mode, ...args] = process.argv.slice(2);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
let outFile = null;
let CLIPS = [];

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (req.method === 'POST' && u === '/upload-wav') {
    const chunks = []; req.on('data', (c) => chunks.push(c));
    req.on('end', () => { writeFileSync(outFile.replace(/\.mp4$/, '.wav'), Buffer.concat(chunks)); res.end('ok'); });
    return;
  }
  if (req.method === 'POST' && u === '/upload') {
    const chunks = []; req.on('data', (c) => chunks.push(c));
    req.on('end', () => { writeFileSync(outFile, Buffer.concat(chunks)); res.end('ok'); });
    return;
  }
  let file = u.startsWith('/frames/') ? path.join(FRAMES, u.slice(8)) : path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!existsSync(file) && /^\/(music|encode|verify|voice)\.html$|^\/mp4lib\.js$/.test(u)) file = path.resolve('motion' + u);
  if (u === '/video.mp4') file = path.resolve(process.env.SILENT || 'motion/out.mp4');
  if (u.startsWith('/clip/')) file = CLIPS[Number(u.slice(6))];
  if (u === '/upload-result.mp4') file = outFile;
  if (!existsSync(file) || !statSync(file).isFile()) { res.statusCode = 404; return res.end(); }
  const type = TYPES[path.extname(file)] || (file.endsWith('.mp4') ? 'video/mp4' : 'application/octet-stream');
  const size = statSync(file).size;
  res.setHeader('Content-Type', type); res.setHeader('Accept-Ranges', 'bytes');
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (m) {
    const start = m[1] ? Number(m[1]) : 0, end = m[2] ? Number(m[2]) : size - 1;
    res.statusCode = 206; res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`); res.setHeader('Content-Length', end - start + 1);
    return createReadStream(file, { start, end }).pipe(res);
  }
  res.setHeader('Content-Length', size);
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(8765, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:8765';

const b = await launch({ profile: './chrome-profile-render', port: 9334 });
try {
  const p = await (await b.newPage()).init();
  if (mode === 'encode') {
    outFile = path.resolve(args[0] || 'out.mp4');
    const n = Number(args[1]) || 2025;
    await p.goto(BASE + '/encode.html', 300);
    const t0 = Date.now();
    const r = await p.eval(`encodeAll({ frames: ${n}, fps: 30, width: ${VW}, height: ${VH}, bitrate: 9_000_000, gop: 60 })`);
    console.log('encoded', r, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  } else if (mode === 'voice') {
    outFile = path.resolve(args[0]);
    CLIPS = args.slice(1).map((f) => path.resolve(f));
    await p.goto(BASE + '/voice.html', 300);
    const r = await p.eval(`makeVoiceover({ clips: ${JSON.stringify(CLIPS.map((_, i) => '/clip/' + i))} })`);
    console.log('voice-over', JSON.stringify(r, null, 1));
    console.log('inspect', JSON.stringify(await p.eval('inspect()')));
  } else if (mode === 'events') {
    await p.viewport(VW, VH, 1);
    await p.goto(BASE + '/index.html', 500);
    await p.eval('window.ready');
    const ev = await p.eval(`({ T, CHAPS: CHAPS.map((c) => c.t), CLICKS: typeof CLICKS === "undefined" ? [] : CLICKS, TAPS, POPS: POPS.map((p) => p.t0),
      FIELDS: FIELDS.map((f) => [f.t0, f.t1, f.n, f.k]), DURATION, SFX: window.SFX })`);
    writeFileSync(path.join(ROOT, 'events.json'), JSON.stringify(ev, null, 1));
    console.log(JSON.stringify(ev));
  } else if (mode === 'music') {
    outFile = path.resolve(args[0]);
    const ev = readFileSync(path.join(ROOT, 'events.json'), 'utf8');
    await p.goto(BASE + '/music.html', 300);
    const t0 = Date.now();
    console.log('music', JSON.stringify(await p.eval(`makeMusic(${ev})`)), ((Date.now() - t0) / 1000).toFixed(1) + 's');
  } else if (mode === 'verify') {
    await p.viewport(VW, VH, 1);
    await p.goto(BASE + '/verify.html', 500);
    console.log('video', await p.eval('check()'));
    mkdirSync('verify', { recursive: true });
    for (const a of args) { await p.eval(`seek(${Number(a)})`); await p.shot(`verify/v-${a}.png`); }
    console.log('verify shots done');
  } else {
    await p.viewport(VW, VH, 1);
    await p.goto(BASE + '/index.html', 500);
    const info = await p.eval('window.ready');
    console.log('ready', info);
    if (mode === 'stills') {
      mkdirSync('stills', { recursive: true });
      for (const a of args) {
        const t = Number(a);
        await p.eval(`renderAt(${t})`);
        await p.shot(`stills/t-${a}.png`);
      }
      console.log('stills done');
    } else if (mode === 'frames') {
      mkdirSync(FRAMES, { recursive: true });
      const from = Number(args[0] || 0), to = Number(args[1] || info.frames);
      const t0 = Date.now();
      for (let i = from; i < to; i++) {
        await p.eval(`renderAt(${i / info.fps})`);
        await p.shot(path.join(FRAMES, String(i).padStart(5, '0') + '.jpg'), { format: 'jpeg', quality: 93 });
        if (i % 100 === 0) console.log(`frame ${i}/${to} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      }
      console.log('frames done', ((Date.now() - t0) / 1000).toFixed(0) + 's');
    }
  }
} finally {
  await b.close();
  server.close();
}
