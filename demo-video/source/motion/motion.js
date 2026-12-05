// Slay by Humu — "How the store works" motion piece.
// Everything is a pure function of time: window.renderAt(t) draws the frame at t seconds.
'use strict';
const FPS = 30;
const DURATION = 72.5;
const stage = document.getElementById('stage');

// ───────────────────────── math / easing ─────────────────────────
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const P = (t, a, b) => clamp((t - a) / (b - a));
const E = {
  lin: (x) => x,
  io: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  out: (x) => 1 - Math.pow(1 - x, 3),
  out5: (x) => 1 - Math.pow(1 - x, 5),
  in: (x) => x * x * x,
  expo: (x) => (x === 1 ? 1 : 1 - Math.pow(2, -10 * x)),
  back: (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  spring: (x) => (x >= 1 ? 1 : 1 - Math.exp(-6.5 * x) * Math.cos(9.5 * x)),
};
// Keyframes: [[t, v], ...]; v may be number or array. ease applies per segment.
function kf(t, keys, ease = E.io) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, a] = keys[i - 1], [t1, b] = keys[i];
      const e = (keys[i][2] || ease)(P(t, t0, t1));
      return Array.isArray(a) ? a.map((v, j) => lerp(v, b[j], e)) : lerp(a, b, e);
    }
  }
  return keys[keys.length - 1][1];
}
// Fade window: 0 before a, ramps to 1 by a+fi, holds, ramps down to 0 between b-fo and b.
const win = (t, a, b, fi = 0.3, fo = 0.3) => Math.min(P(t, a, a + fi), 1 - P(t, b - fo, b));
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ───────────────────────── DOM helpers ─────────────────────────
const managed = new Set();
let used = new Set();
function mk(tag, cls, parent, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  (parent || stage).appendChild(e);
  return e;
}
function el(tag, cls, parent, html) { const e = mk(tag, cls, parent, html); managed.add(e); e.style.display = 'none'; return e; }
function set(e, st) {
  used.add(e);
  if (e.style.display === 'none') e.style.display = '';
  for (const k in st) e.style[k] = st[k];
  return e;
}
const imgs = [];
// An image layer showing [cx,cy,cw,ch] (css px) of a screenshot whose css size is (w,h); placed at (cx,cy).
function layer(parent, src, w, h, crop, at) {
  const [cx, cy, cw, ch] = crop || [0, 0, w, h];
  const d = el('div', 'layer', parent);
  const [px, py] = at || [cx, cy];
  Object.assign(d.style, { left: px + 'px', top: py + 'px', width: cw + 'px', height: ch + 'px' });
  const im = mk('img', '', d);
  im.decoding = 'sync';
  im.src = src;
  Object.assign(im.style, { left: -cx + 'px', top: -cy + 'px', width: w + 'px', height: h + 'px' });
  imgs.push(im);
  d.img = im;
  return d;
}
const svgIcon = (body) => `<svg viewBox="0 0 24 24">${body}</svg>`;
const ICON = {
  sparkle: svgIcon('<path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/><path d="M19 3v4M21 5h-4"/>'),
  search: svgIcon('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'),
  grid: svgIcon('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  bagPlus: svgIcon('<path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><path d="M3 6h18"/><path d="M12 10v6M9 13h6"/>'),
  list: svgIcon('<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>'),
  zoom: svgIcon('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M11 8v6M8 11h6"/>'),
  bag: svgIcon('<path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 01-8 0"/>'),
  user: svgIcon('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>'),
  magic: svgIcon('<path d="M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8L19 13M17.8 6.2L19 5M3 21l9-9M12.2 6.2L11 5"/>'),
  receipt: svgIcon('<path d="M4 2v20l3-2 2 2 3-2 3 2 2-2 3 2V2l-3 2-2-2-3 2-3-2-2 2z"/><path d="M8 9h8M8 13h6"/>'),
  shield: svgIcon('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>'),
  truck: svgIcon('<path d="M1 3h15v13H1zM16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>'),
  phone: svgIcon('<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>'),
  download: svgIcon('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
  moon: svgIcon('<path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>'),
  lock: svgIcon('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>'),
  check: svgIcon('<path d="M20 6L9 17l-5-5"/>'),
};

// ───────────────────────── timeline ─────────────────────────
const T = { s1: 5.3, s2: 15.5, s3: 29.5, s4: 46.5, s5: 53.5, out: 65.5 };
const META = window.META;

// ───────────────────────── background ─────────────────────────
const bg = mk('canvas', '', stage); bg.id = 'bg'; bg.width = 1920; bg.height = 1080;
const g = bg.getContext('2d');
const PARTS = (() => { const r = rng(7); return Array.from({ length: 90 }, () => ({ x: r() * 1920, y: r() * 1080, s: 0.6 + r() * 2.2, v: 8 + r() * 26, ph: r() * 6.28, w: 0.3 + r() * 0.7, pink: r() < 0.18 })); })();
function drawBg(t) {
  g.fillStyle = '#070707'; g.fillRect(0, 0, 1920, 1080);
  const gx = 960 + Math.sin(t * 0.21) * 380, gy = 520 + Math.cos(t * 0.17) * 160;
  let gr = g.createRadialGradient(gx, gy, 0, gx, gy, 900);
  gr.addColorStop(0, 'rgba(197,160,89,0.13)'); gr.addColorStop(1, 'rgba(197,160,89,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080);
  const px = 1500 + Math.cos(t * 0.13) * 300, py = 900 + Math.sin(t * 0.19) * 120;
  gr = g.createRadialGradient(px, py, 0, px, py, 700);
  gr.addColorStop(0, 'rgba(233,168,196,0.07)'); gr.addColorStop(1, 'rgba(233,168,196,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080);
  for (const p of PARTS) {
    const y = ((p.y - t * p.v) % 1100 + 1100) % 1100 - 10;
    const x = p.x + Math.sin(t * 0.6 * p.w + p.ph) * 24;
    const a = (0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.7 * p.w + p.ph))) * 0.8;
    g.beginPath(); g.arc(x, y, p.s, 0, 6.283);
    g.fillStyle = p.pink ? `rgba(233,168,196,${a * 0.8})` : `rgba(230,203,143,${a})`;
    g.fill();
  }
}

// ───────────────────────── intro / outro logo ─────────────────────────
const logo = el('div', 'logo', stage, '<img decoding="sync" src="assets/logo.png"><div class="shine"></div>');
imgs.push(logo.querySelector('img'));
const shine = logo.querySelector('.shine');
const tagline = el('div', 'tagline', stage, 'A quick tour of the <b>online store</b>');

// ───────────────────────── browser window ─────────────────────────
const WX = 288, WY = 150, VW = 1344, VH = 840, K = VW / 1440;
const winEl = mk('div', '', stage); winEl.id = 'win'; managed.add(winEl); winEl.style.display = 'none';
const bar = mk('div', 'bar', winEl, '<div class="dots"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i></div>');
const url = mk('div', 'url', bar);
const vp = mk('div', 'vp', winEl);
const cam = mk('div', 'cam', vp);
const scroller = el('div', 'abs', cam); Object.assign(scroller.style, { left: 0, top: 0, width: '1440px', height: '5400px' });
const tiles = Array.from({ length: 6 }, (_, i) => layer(scroller, `assets/full-${i}.jpg`, 1440, 900, null, [0, i * 900]));
const A = 'assets/';
const L = {
  home: layer(cam, A + 'd-home.png', 1440, 900),
  searchInput: layer(cam, A + 'd-search.png', 1440, 900, [584, 21, 448, 38]),
  searchDrop: layer(cam, A + 'd-search.png', 1440, 900, [584, 64, 448, 441]),
  hover: layer(cam, A + 'd-card-hover.png', 1440, 900),
  product: layer(cam, A + 'd-product.png', 1440, 900),
  loupe: layer(cam, A + 'd-product-loupe.png', 1440, 900),
  added: layer(cam, A + 'd-product-added.png', 1440, 900),
  cartDim: layer(cam, A + 'd-cart.png', 1440, 900, [0, 0, 990, 900]),
  cartDrawer: layer(cam, A + 'd-cart.png', 1440, 900, [990, 0, 450, 900]),
  chkEmpty: layer(cam, A + 'd-checkout-empty.png', 1440, 900),
  paystack: layer(cam, A + 'd-paystack.png', 1440, 900),
  track: layer(cam, A + 'd-track.png', 1440, 900),
  homeDark: layer(cam, A + 'd-home.png', 1440, 900),
  homeLight: layer(cam, A + 'd-home-light.png', 1440, 900),
};
const searchBlank = el('div', 'abs', L.searchInput); Object.assign(searchBlank.style, { top: '6px', height: '26px', background: 'rgb(15,15,15)' });
const caret = el('div', 'abs', cam); Object.assign(caret.style, { width: '2px', height: '20px', background: '#E6CB8F', borderRadius: '1px' });
// Checkout fields: filled crops revealed like typing
const CH = META.checkout;
const FIELDS = [
  { k: 'name', end: 273, t0: 2.6, t1: 3.2, n: 10 },
  { k: 'phone', end: 274, t0: 3.3, t1: 3.85, n: 12 },
  { k: 'email', end: 619, t0: 3.95, t1: 4.55, n: 15 },
  { k: 'region', end: 276, t0: 4.65, t1: 4.66, n: 1 },
  { k: 'city', end: 523, t0: 4.8, t1: 5.1, n: 5 },
  { k: 'address', end: 301, t0: 5.2, t1: 5.95, n: 17 },
].map((f) => {
  const r = CH[f.k];
  const lay = layer(cam, A + 'd-checkout-full.jpg', 1440, CH.h, [r.x + 2, r.y + 2, r.w - 4, r.h - 4]);
  const focus = el('div', 'abs', cam);
  Object.assign(focus.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', borderRadius: '12px', border: '1.5px solid #C5A059', boxShadow: '0 0 0 4px rgba(197,160,89,.15)' });
  return { ...f, r, lay, focus };
});
// Payment overlay (recreation of the site's own "Preparing your payment" screen)
const pay = el('div', 'ov', cam, `<div class="glow"></div>
  <div class="ring r1" style="top:150px;left:720px"></div><div class="ring r2" style="top:150px;left:720px"></div>
  <div class="lock" style="top:150px; left:720px; margin-left:-48px">${ICON.lock}</div>
  <div class="col t1" style="top:288px"><h2>Preparing your payment</h2><p class="muted" style="margin-top:12px">You're being securely redirected to complete your order.</p></div>
  <div class="step s0" style="top:450px"><div class="c"><i></i></div>Order secured</div>
  <div class="step s1" style="top:490px"><div class="c"><i></i></div>Details encrypted</div>
  <div class="step s2" style="top:530px"><div class="c"><i></i></div>Connecting to payment gateway</div>
  <div class="pill" style="top:610px"><span>Order Total</span><b>₵1499.24</b></div>
  <div class="foot" style="top:712px">Secured by Paystack · 256-bit SSL Encryption</div>`);
pay.querySelectorAll('.ring').forEach((r) => (r.style.marginLeft = '-48px'));
const payParts = { rings: pay.querySelectorAll('.ring'), lock: pay.querySelector('.lock'), t1: pay.querySelector('.t1'), steps: [0, 1, 2].map((i) => pay.querySelector('.s' + i)), pill: pay.querySelector('.pill'), foot: pay.querySelector('.foot') };
const ok = el('div', 'ov', cam, `<div class="glow"></div>
  <svg class="okc" style="top:190px; left:720px; margin-left:-48px" viewBox="0 0 96 96"><circle cx="48" cy="48" r="44" fill="none" stroke="#C5A059" stroke-width="3" stroke-dasharray="276.5" class="oc"/><path d="M30 49 l12 12 l24 -26" fill="none" stroke="#E6CB8F" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="60" class="ok2"/></svg>
  <div class="col o1" style="top:322px"><h2>Payment Successful!</h2><p class="muted" style="margin-top:12px; font-size:14px">Thank you — your order is confirmed.</p></div>
  <div class="col o2" style="top:420px; font:400 14px Inter, 'Segoe UI'; color:#F9F9F9">Order number: <span style="font-family:Consolas, monospace; font-weight:600; letter-spacing:.04em">SBH-4F7K2Q9M</span></div>
  <div class="btn o3" style="top:478px; left:720px; transform:translateX(-50%)">Track Order</div>
  <canvas class="conf" width="1440" height="900" style="position:absolute;left:0;top:0"></canvas>`);
const okParts = { circ: ok.querySelector('.oc'), tick: ok.querySelector('.ok2'), o1: ok.querySelector('.o1'), o2: ok.querySelector('.o2'), o3: ok.querySelector('.o3'), conf: ok.querySelector('.conf') };
const CONF = (() => { const r = rng(11); return Array.from({ length: 110 }, () => ({ x: 720 + (r() - 0.5) * 160, vx: (r() - 0.5) * 900, vy: -350 - r() * 520, rot: r() * 6, vr: (r() - 0.5) * 14, w: 6 + r() * 8, h: 3 + r() * 5, c: ['#C5A059', '#E6CB8F', '#E9A8C4', '#F9F9F9', '#8A6A2F'][Math.floor(r() * 5)] })); })();
// Track order: typed values + result card (styled after the site's OrderTrackingView)
const TR = META.track.inputs;
const typed = TR.map((r, i) => {
  const d = el('div', 'abs', cam);
  Object.assign(d.style, { left: r.x + 2 + 'px', top: r.y + 2 + 'px', width: r.w - 4 + 'px', height: r.h - 4 + 'px', background: 'rgb(20,20,20)', borderRadius: '10px', padding: '0 0 0 14px',
    font: i === 0 ? '500 16px/54px Consolas, monospace' : '400 16px/54px "Segoe UI", system-ui, sans-serif', color: '#F9F9F9', whiteSpace: 'pre', overflow: 'hidden' });
  return d;
});
const TYPE_TXT = ['SBH-4F7K2Q9M', '024 123 4567'];
const trk = el('div', 'trk', cam, `<div class="st">Shipped</div>
  <h3>Order SBH-4F7K2Q9M</h3><div class="sub">Placed 5 Dec 2026 · Guest order</div>
  <div class="bars">${['pending', 'processing', 'shipped', 'delivered'].map((s) => `<div><div class="b"><i></i></div><div class="l">${s}</div></div>`).join('')}</div>
  <div class="items">
    <div class="it"><div class="th"><img decoding="sync" src="assets/d-cart.png" style="width:${1440 * 52 / 94}px;height:${900 * 52 / 94}px;left:${-1024 * 52 / 94}px;top:${-138 * 52 / 94}px"></div><div>Bouncy black full frontal<div class="q">× 1</div></div><div class="pr">₵620.00</div></div>
    <div class="it"><div class="th"><img decoding="sync" src="assets/d-cart.png" style="width:${1440 * 52 / 94}px;height:${900 * 52 / 94}px;left:${-1024 * 52 / 94}px;top:${-298 * 52 / 94}px"></div><div>Jerry curls<div class="q">× 1</div></div><div class="pr">₵850.00</div></div>
  </div>
  <div class="tot"><span>Total</span><b>₵1499.24</b></div>`);
trk.querySelectorAll('img').forEach((i) => imgs.push(i));
const trkBars = [...trk.querySelectorAll('.bars .b i')], trkLabels = [...trk.querySelectorAll('.bars .l')];
// fly-to-cart thumbnails and badge
const fly1 = layer(cam, A + 'd-card-hover.png', 1440, 900, [431, 232, 276, 369]);
const fly2 = layer(cam, A + 'd-product.png', 1440, 900, [129, 200, 550, 675]);
[fly1, fly2].forEach((f) => Object.assign(f.style, { borderRadius: '14px', boxShadow: '0 20px 50px rgba(0,0,0,.6), 0 0 0 2px rgba(230,203,143,.8)', transformOrigin: '0 0' }));
const badge = el('div', 'abs', cam, '1');
Object.assign(badge.style, { width: '17px', height: '17px', borderRadius: '50%', background: '#C5A059', color: '#fff', font: '700 10px/17px Inter, "Segoe UI"', textAlign: 'center' });
const burst = el('div', 'abs', cam);
Object.assign(burst.style, { borderRadius: '50%', border: '2px solid #E6CB8F' });
const psNum = el('div', 'abs', cam); Object.assign(psNum.style, { left: '674px', top: '321px', width: '238px', height: '37px', background: '#fff', paddingLeft: '14px', font: '400 13.5px/37px "Segoe UI", system-ui, sans-serif', color: '#2b2b2b', whiteSpace: 'pre' });
const psProv = el('div', 'abs', cam); Object.assign(psProv.style, { left: '674px', top: '373px', width: '205px', height: '35px', background: '#fff', paddingLeft: '9px', font: '400 13.5px/35px "Segoe UI", system-ui, sans-serif', color: '#2b2b2b' });
psProv.textContent = 'MTN';
L.paystack.after(psNum, psProv);
cam.appendChild(caret);
const winDim = el('div', 'dim', winEl);

// ───────────────────────── phone ─────────────────────────
const phone = mk('div', '', stage); phone.id = 'phone'; managed.add(phone); phone.style.display = 'none';
const screen = mk('div', 'screen', phone);
mk('div', 'island', screen);
mk('div', 'status', screen, `9:41<div class="r"><svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1" fill="#fff"/><rect x="5" y="5" width="3" height="7" rx="1" fill="#fff"/><rect x="10" y="2.5" width="3" height="9.5" rx="1" fill="#fff"/><rect x="15" y="0" width="3" height="12" rx="1" fill="#fff"/></svg><svg width="16" height="12" viewBox="0 0 16 12"><path d="M8 11.5l2.6-3a3.6 3.6 0 00-5.2 0zM3.4 6.4a6.6 6.6 0 019.2 0l1.6-1.8a9 9 0 00-12.4 0zM.2 3.3a11 11 0 0115.6 0" fill="#fff"/></svg><svg width="26" height="12" viewBox="0 0 26 12"><rect x=".5" y=".5" width="22" height="11" rx="3.2" fill="none" stroke="#fff" stroke-opacity=".5"/><rect x="2" y="2" width="17" height="8" rx="2" fill="#fff"/><rect x="23.5" y="4" width="1.8" height="4" rx=".9" fill="#fff" fill-opacity=".5"/></svg></div>`);
const pg = mk('div', 'pg', screen);
const M = {
  home: layer(pg, A + 'm-home.png', 390, 844),
  product: layer(pg, A + 'm-product.png', 390, 844),
  banner: layer(pg, A + 'm-home-banner.png', 390, 844, [0, 683, 390, 92]),
  install: layer(pg, A + 'm-install.png', 390, 844),
};
const PS = 0.92, PX0 = 1066, PY0 = 120; // phone frame top-left (stage), screen scale

// ───────────────────────── chapters ─────────────────────────
const CHAPS = [
  { n: '01', lab: 'Discover', head: 'Browse a storefront built to sell', t: T.s1, end: T.s2 },
  { n: '02', lab: 'Choose', head: 'Find it, love it, bag it', t: T.s2, end: T.s3 },
  { n: '03', lab: 'Checkout', head: 'Pay in a few taps', t: T.s3, end: T.s4 },
  { n: '04', lab: 'Track', head: 'Always know where it is', t: T.s4, end: T.s5 },
  { n: '05', lab: 'Anywhere', head: 'On your phone, like an app', t: T.s5, end: T.out },
].map((c) => {
  const e = el('div', 'chap', stage, `<div class="num">${c.n}</div><div><div class="lab">${c.lab}</div><div class="head">${c.head.split(' ').map((w) => `<span class="w"><span class="wi">${w}</span></span>`).join(' ')}</div></div>`);
  return { ...c, e, words: [...e.querySelectorAll('.wi')], num: e.querySelector('.num'), labEl: e.querySelector('.lab') };
});

// ───────────────────────── popups ─────────────────────────
const linesSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); linesSvg.id = 'lines'; stage.appendChild(linesSvg);
const POPS = [];
function popup(o) {
  const e = el('div', 'pop', stage, `<div class="ic">${ICON[o.icon]}</div><div><h4>${o.title}</h4><p>${o.body}</p>${o.stat || ''}</div>`);
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  line.setAttribute('fill', 'none'); line.setAttribute('stroke', '#E6CB8F'); line.setAttribute('stroke-width', '2'); line.setAttribute('stroke-linecap', 'round');
  linesSvg.appendChild(line); managed.add(line); line.style.display = 'none';
  const hot = el('div', 'hot', stage, '<u></u><u></u><i></i>');
  const p = { ...o, e, line, hot, rings: hot.querySelectorAll('u') };
  POPS.push(p);
  return p;
}

// ───────────────────────── cursor / touch ─────────────────────────
const cursor = el('div', '', stage, '<svg width="32" height="32" viewBox="0 0 32 32"><path d="M3 2.5 L3 25 L9 19.5 L13.2 28.6 L17.4 26.7 L13.3 17.8 L21.5 17.8 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>');
cursor.id = 'cursor';
const ripple = el('div', 'ripple', stage, '<i></i>');
const touch = el('div', 'touch', stage, '<i></i>');

// ───────────────────────── outro ─────────────────────────
const outPills = el('div', 'pills', stage, [['user', 'Guest checkout'], ['shield', 'Secure Paystack payments'], ['truck', 'Order tracking'], ['download', 'Installs like an app']]
  .map(([i, t]) => `<div class="opill">${ICON[i]}${t}</div>`).join(''));
const outPillEls = [...outPills.children];
const cta = el('div', 'cta', stage, 'Shop the collection<span class="sh"></span>');
const ctaSh = cta.querySelector('.sh');
const prog = el('div', 'prog', stage, '<i></i>' + [T.s1, T.s2, T.s3, T.s4, T.s5].map((x) => `<u style="left:${((x - T.s1) / (T.out - T.s1)) * 100}%"></u>`).join(''));
const progFill = prog.querySelector('i'), progDots = [...prog.querySelectorAll('u')];
mk('div', 'vign', stage);
const fade = el('div', '', stage); fade.id = 'fade';

// Bring popups/cursor above the vignette

// ───────────────────────── scene state ─────────────────────────
// Window transform + camera, recomputed each frame and used by toStage()
const W = { s: 1, tx: 0, ty: 0, op: 0, blur: 0, z: 1, fx: 720, fy: 450, scroll: 0 };
function camX(x) { return VW / 2 + (x - W.fx) * K * W.z; }
function camY(y) { return VH / 2 + (y - W.fy) * K * W.z; }
// viewport css point → stage px
function toStage(x, y) {
  const lx = WX + camX(x), ly = WY + 40 + camY(y);
  const ox = WX + 672, oy = WY + 440;
  return [ox + (lx - ox) * W.s + W.tx, oy + (ly - oy) * W.s + W.ty];
}
const PH = { ty: 0, rot: 0, op: 0, s: 1 };
function phoneStage(x, y) { // page css point (below the status bar) → stage px
  const cx = PX0 + 193.5, cy = PY0 + 422.5;
  const lx = PX0 + 14 + x * PS, ly = PY0 + 14 + (y + 44) * PS;
  return [cx + (lx - cx) * PH.s, cy + (ly - cy) * PH.s + PH.ty];
}

// ───────────────────────── popups content ─────────────────────────
const s1 = T.s1, s2 = T.s2, s3 = T.s3, s4 = T.s4, s5 = T.s5;
popup({ icon: 'sparkle', title: 'New arrivals on rotation', body: 'The hero cycles through the latest styles. Tap Shop Now to jump straight in.', t0: s1 + 2.2, t1: s1 + 4.5, at: () => toStage(330, 488), card: [70, 690] });
popup({ icon: 'search', title: 'Instant search', body: 'Results appear as you type, with photos and prices.', t0: s1 + 5.9, t1: s1 + 8.0, at: () => toStage(1032, 200), card: [1480, 300] });
const statPop = popup({ icon: 'grid', title: 'Shop by texture', body: 'Straight, curly, wavy, short or long. Every collection is one tap away.', stat: '<div class="stat"><div><b class="cnt">0</b>styles</div><div><b>5</b>collections</div></div>', t0: s1 + 8.8, t1: s2 + 0.25, at: () => toStage(1015, 808 - W.scroll), card: [1480, 560] });
const cnt = statPop.e.querySelector('.cnt');
popup({ icon: 'bagPlus', title: 'Quick add', body: 'Hover any style and add it to your bag right from the grid.', t0: s2 + 2.6, t1: s2 + 4.9, at: () => toStage(573, 571), card: [60, 600] });
popup({ icon: 'list', title: 'Every detail up front', body: 'Texture, lace, longevity and styling, all on one page.', t0: s2 + 5.9, t1: s2 + 7.9, at: () => toStage(1030, 520), card: [1460, 640] });
popup({ icon: 'zoom', title: 'Inspect the lace', body: 'Hover the photo to zoom right in on the hairline.', t0: s2 + 8.8, t1: s2 + 10.4, at: () => toStage(560, 571), card: [1420, 470] });
popup({ icon: 'bag', title: 'Your bag, always in reach', body: 'Change quantities or remove items without leaving the page.', t0: s2 + 12.6, t1: s3 + 0.3, at: () => toStage(1199, 230), card: [560, 330] });
popup({ icon: 'user', title: 'No account needed', body: 'Guests check out with just a name, phone number and address.', t0: s3 + 2.7, t1: s3 + 4.8, at: () => toStage(340, 333), card: [40, 160] });
popup({ icon: 'magic', title: 'Signed in? It fills itself', body: 'Saved details from your profile drop straight into the form.', t0: s3 + 4.6, t1: s3 + 6.6, at: () => toStage(700, 333), card: [1460, 170] });
popup({ icon: 'receipt', title: 'A clear total', body: 'Items, processing fee and total, with no surprises at the end.', t0: s3 + 6.2, t1: s3 + 8.2, at: () => toStage(1255, 680), card: [1460, 560] });
popup({ icon: 'shield', title: 'Secure payment', body: 'Payment is handled by Paystack with 256-bit SSL encryption.', t0: s3 + 8.9, t1: s3 + 10.3, at: () => toStage(860, 718), card: [1460, 700] });
popup({ icon: 'phone', title: 'Pay your way', body: 'Mobile Money, card or Apple Pay, on Paystack’s secure checkout.', t0: s3 + 10.9, t1: s3 + 13.1, at: () => toStage(560, 191), card: [40, 300] });
popup({ icon: 'check', title: 'Approve on your phone', body: 'Confirm the Mobile Money prompt and the order is paid.', t0: s3 + 13.95, t1: s3 + 15.1, at: () => toStage(915, 442), card: [1460, 560] });
popup({ icon: 'truck', title: 'Track without logging in', body: 'Enter the order number and your email or phone to see where it is.', t0: s4 + 4.9, t1: s4 + 7.0, at: () => toStage(735, 300), card: [40, 330] });
popup({ icon: 'phone', title: 'Made for thumbs', body: 'A bottom bar keeps Home, Categories, Cart, Wishlist and Account close.', t0: s5 + 3.5, t1: s5 + 5.4, at: () => phoneStage(195, 812), card: [560, 700] });
popup({ icon: 'download', title: 'Install it like an app', body: 'Add Slay by Humu to your home screen on iPhone or Android.', t0: s5 + 6.4, t1: s5 + 8.2, at: () => phoneStage(140, 250), card: [560, 250] });
popup({ icon: 'moon', title: 'Light or dark', body: 'Follows your device setting, or switch with one tap.', t0: s5 + 10.3, t1: s5 + 12.05, at: () => toStage(1302, 40), card: [1460, 230] });
for (const p of POPS) { stage.appendChild(p.hot); stage.appendChild(p.e); }
stage.appendChild(linesSvg);
for (const p of POPS) stage.appendChild(p.e);
stage.appendChild(cursor); stage.appendChild(ripple); stage.appendChild(touch); stage.appendChild(fade);

// ───────────────────────── cursor path ─────────────────────────
// Each entry: [time, x, y] in viewport css coords; null x = hidden. Clicks listed separately.
const CUR = [
  { a: s1 + 4.0, b: s1 + 8.1, path: [[s1 + 4.0, 1150, 640], [s1 + 4.75, 700, 40], [s1 + 7.4, 700, 40], [s1 + 8.1, 1000, 520]] },
  { a: s2 + 1.7, b: s2 + 12.3, path: [[s2 + 1.7, 950, 780], [s2 + 2.3, 569, 416], [s2 + 2.85, 569, 416], [s2 + 3.3, 634, 571], [s2 + 4.9, 640, 600], [s2 + 5.4, 1100, 800], [s2 + 7.8, 1100, 800], [s2 + 8.4, 560, 571], [s2 + 10.4, 560, 575], [s2 + 11.0, 1036, 683], [s2 + 12.3, 1080, 760]] },
  { a: s3 + 1.45, b: s3 + 2.6, path: [[s3 + 1.45, 860, 640], [s3 + 1.95, 1215, 844], [s3 + 2.6, 1215, 844]] },
  { a: s3 + 7.5, b: s3 + 8.5, path: [[s3 + 7.5, 1150, 560], [s3 + 8.1, 1083, 861], [s3 + 8.5, 1083, 861]] },
  { a: s3 + 10.95, b: s3 + 14.4, path: [[s3 + 10.95, 1050, 700], [s3 + 11.6, 560, 191], [s3 + 11.95, 560, 191], [s3 + 12.25, 793, 339], [s3 + 13.0, 793, 339], [s3 + 13.15, 793, 390], [s3 + 13.55, 793, 390], [s3 + 13.85, 793, 442], [s3 + 14.4, 800, 480]] },
  { a: s4 + 1.6, b: s4 + 4.5, path: [[s4 + 1.6, 1000, 760], [s4 + 2.0, 620, 402], [s4 + 2.85, 620, 402], [s4 + 3.1, 620, 516], [s4 + 3.8, 620, 516], [s4 + 4.1, 720, 601], [s4 + 4.5, 760, 640]] },
  { a: s5 + 9.2, b: s5 + 10.6, path: [[s5 + 9.2, 1000, 520], [s5 + 9.7, 1302, 40], [s5 + 10.6, 1310, 60]] },
];
const CLICKS = [s1 + 4.8, s2 + 2.95, s2 + 3.4, s2 + 11.1, s3 + 2.0, s3 + 8.2, s3 + 12.3, s3 + 13.2, s3 + 13.9, s4 + 2.05, s4 + 3.15, s4 + 4.15, s5 + 9.8];
const TAPS = [s5 + 2.9, s5 + 6.0];

// ───────────────────────── render ─────────────────────────
function renderChapter(c, t) {
  if (t < c.t - 0.05 || t > c.end + 0.5) return;
  if (!c.box) { set(c.e, { opacity: 0 }); const r = c.e.getBoundingClientRect(); c.box = { w: r.width, h: r.height }; }
  const cx = (1920 - c.box.w) / 2, cy = (1080 - c.box.h) / 2;
  const hs = 0.46, hx = WX + 4, hy = 40;
  const m = E.io(P(t, c.t + 1.2, c.t + 1.8));
  const x = lerp(cx, hx, m), y = lerp(cy, hy, m), s = lerp(1, hs, m);
  const exit = E.in(P(t, c.end, c.end + 0.4));
  set(c.e, { transform: `translate(${x}px, ${y - exit * 40}px) scale(${s})`, opacity: 1 - exit });
  c.words.forEach((w, i) => { const q = E.out5(P(t, c.t + 0.12 + i * 0.06, c.t + 0.62 + i * 0.06)); w.style.transform = `translateY(${(1 - q) * 110}%)`; });
  const qn = E.out(P(t, c.t, c.t + 0.6));
  c.num.style.transform = `scale(${0.6 + 0.4 * qn})`; c.num.style.opacity = qn; c.num.style.filter = `blur(${(1 - qn) * 12}px)`;
  const ql = P(t, c.t + 0.25, c.t + 0.75);
  c.labEl.style.opacity = ql; c.labEl.style.letterSpacing = `${0.8 - 0.38 * E.out(ql)}em`;
}

function renderPopups(t) {
  let d = '';
  for (const p of POPS) {
    if (t < p.t0 || t > p.t1) continue;
    const qi = E.back(P(t, p.t0 + 0.12, p.t0 + 0.6));
    const qo = E.in(P(t, p.t1 - 0.3, p.t1));
    const op = clamp(P(t, p.t0 + 0.12, p.t0 + 0.4)) * (1 - qo);
    if (!p.h) { set(p.e, { opacity: 0 }); p.h = p.e.offsetHeight; }
    const [ax, ay] = p.at();
    const [cx, cy] = p.card;
    set(p.e, { transform: `translate(${cx}px, ${cy + (1 - qi) * 24 - qo * 10}px) scale(${0.86 + 0.14 * qi})`, opacity: op });
    // connector: anchor → nearest point of card
    const nx = clamp(ax, cx + 24, cx + 380 - 24), ny = clamp(ay, cy + 20, cy + p.h - 20);
    const ql = E.out(P(t, p.t0, p.t0 + 0.45)) * (1 - qo);
    const ex = lerp(ax, nx, ql), ey = lerp(ay, ny, ql);
    set(p.line, { opacity: Math.min(1, ql * 2) * 0.85 }); p.line.setAttribute('d', `M${ax},${ay} L${ex},${ey}`);
    const hp = E.back(P(t, p.t0, p.t0 + 0.35)) * (1 - qo);
    set(p.hot, { transform: `translate(${ax}px, ${ay}px) scale(${hp})`, opacity: 1 });
    p.rings.forEach((r, i) => { const f = ((t - p.t0) * 0.9 + i * 0.5) % 1; r.style.transform = `scale(${1 + f * 3.2})`; r.style.opacity = (1 - f) * 0.8; });
  }
}

function cursorAt(t) {
  for (const c of CUR) {
    if (t < c.a || t > c.b) continue;
    const pts = c.path;
    const x = kf(t, pts.map((p) => [p[0], p[1]])), y = kf(t, pts.map((p) => [p[0], p[2]]));
    const op = win(t, c.a, c.b, 0.25, 0.3);
    return { x, y, op };
  }
  return null;
}

function renderCursor(t) {
  const c = cursorAt(t);
  if (c) {
    const [sx, sy] = toStage(c.x, c.y);
    let sc = 1;
    for (const k of CLICKS) { if (t >= k - 0.08 && t < k + 0.25) sc = 1 - 0.18 * Math.sin(P(t, k - 0.08, k + 0.25) * Math.PI); }
    set(cursor, { transform: `translate(${sx - 3}px, ${sy - 3}px) scale(${sc})`, opacity: c.op });
    for (const k of CLICKS) {
      if (t >= k && t < k + 0.55) {
        const q = E.out(P(t, k, k + 0.55)), r = 8 + q * 30;
        set(ripple, { transform: `translate(${sx}px, ${sy}px)`, opacity: 1 - q });
        Object.assign(ripple.firstChild.style, { left: -r + 'px', top: -r + 'px', width: 2 * r + 'px', height: 2 * r + 'px' });
      }
    }
  }
}

function renderBrowser(t) {
  // window presence
  const enter = E.out5(P(t, s1 + 1.0, s1 + 1.9));
  const toPhone = E.io(P(t, s5 + 0.3, s5 + 1.0));
  const back = E.out5(P(t, s5 + 8.6, s5 + 9.4));
  const outro = E.io(P(t, T.out, T.out + 0.7));
  let op, ws, wtx = 0, wty = 0;
  if (t < s5 + 4) { op = enter * (1 - toPhone); ws = lerp(0.9, 1, enter) - toPhone * 0.08; wtx = -toPhone * 260; wty = (1 - enter) * 160; }
  else { op = back * (1 - outro); ws = lerp(0.92, 1, back) - outro * 0.06; wty = (1 - back) * 120; }
  if (op <= 0.001) return false;
  // chapter dim (browser recedes while a chapter title is centred)
  let dim = 0;
  for (const c of CHAPS.slice(1, 4)) dim = Math.max(dim, Math.min(E.io(P(t, c.t, c.t + 0.35)), 1 - E.io(P(t, c.t + 1.25, c.t + 1.8))));
  W.s = ws - dim * 0.05; W.tx = wtx; W.ty = wty;
  W.blur = dim * 3 + outro * 6;
  set(winEl, { opacity: op, transform: `translate(${W.tx}px, ${W.ty}px) scale(${W.s})`, filter: W.blur > 0.05 ? `blur(${W.blur}px)` : 'none' });
  set(winDim, { opacity: dim * 0.55 });

  // camera zooms
  W.z = 1; W.fx = 720; W.fy = 450;
  const zSpecs = Math.min(E.io(P(t, s2 + 5.6, s2 + 6.3)), 1 - E.io(P(t, s2 + 7.5, s2 + 8.2)));
  const zLoupe = Math.min(E.io(P(t, s2 + 8.4, s2 + 9.0)), 1 - E.io(P(t, s2 + 10.1, s2 + 10.7)));
  const zChk = Math.min(E.io(P(t, s3 + 2.5, s3 + 3.1)), 1 - E.io(P(t, s3 + 5.9, s3 + 6.5)));
  const zPs = Math.min(E.io(P(t, s3 + 10.7, s3 + 11.3)), 1 - E.io(P(t, s3 + 14.4, s3 + 15.0)));
  const zTrk = Math.min(E.io(P(t, s4 + 4.4, s4 + 5.0)), 1 - E.io(P(t, s4 + 6.6, s4 + 7.2)));
  const zs = [[zSpecs, 1.16, 1000, 470], [zLoupe, 1.2, 470, 540], [zChk, 1.12, 560, 560], [zTrk, 1.1, 720, 380], [zPs, 1.32, 720, 330]];
  for (const [w, z, fx, fy] of zs) if (w > 0) { W.z = lerp(1, z, w); W.fx = lerp(720, fx, w); W.fy = lerp(450, fy, w); }
  cam.style.transform = `translate(${VW / 2}px, ${VH / 2}px) scale(${K * W.z}) translate(${-W.fx}px, ${-W.fy}px)`;

  // URL pill
  const page = t < s2 + 4.9 ? 'Home' : t < s3 + 2.05 ? 'Jerry curls' : t < s3 + 15.0 ? 'Checkout' : t < s4 + 0.5 ? 'Payment successful' : t < s5 ? 'Track order' : 'Home';
  const onPs = t >= s3 + 10.2 && t < s3 + 15.0;
  const label = onPs ? 'checkout.paystack.com' : `Slay by Humu · ${page}`;
  if (url.dataset.p !== label) { url.dataset.p = label; url.innerHTML = `${ICON.lock.replace('<svg', '<svg style="stroke:currentColor;fill:none;stroke-width:2.4"')}${label}`; }

  // ── S1: home, search, scroll
  const scrollOn = t >= s1 + 8.0 && t < s2 + 2.6;
  W.scroll = kf(t, [[s1 + 8.1, 0], [s1 + 8.9, 520], [s2 + 0.15, 520], [s2 + 1.5, 3801]]);
  if (t < s1 + 8.2) set(L.home, { opacity: 1 });
  if (scrollOn) {
    set(scroller, { transform: `translateY(${-W.scroll}px)`, opacity: 1 - E.lin(P(t, s2 + 2.3, s2 + 2.55)) });
    tiles.forEach((tl, i) => { if (i * 900 < W.scroll + 900 && (i + 1) * 900 > W.scroll) set(tl, {}); });
  }
  // search typing + dropdown
  if (t >= s1 + 4.85 && t < s1 + 8.2) {
    const o = 1 - P(t, s1 + 7.9, s1 + 8.2);
    set(L.searchInput, { opacity: o });
    const n = Math.floor(P(t, s1 + 4.9, s1 + 5.5) * 7);
    const tx = 628 + n * 6.0 + (n >= 7 ? 2 : 0);
    const end = n >= 7 ? 671 : tx;
    set(searchBlank, { left: end - 584 + 'px', width: 1032 - end - 10 + 'px' });
    if (t < s1 + 7.6) set(caret, { left: end + 1 + 'px', top: '30px', opacity: Math.floor((t - s1) * 2.2) % 2 ? 0.2 : 1 });
    const dq = E.out(P(t, s1 + 5.55, s1 + 5.95));
    if (dq > 0) set(L.searchDrop, { opacity: dq * o, clipPath: `inset(0 0 ${(1 - dq) * 100}% 0)`, transform: `translateY(${(1 - dq) * -8}px)` });
  }
  // counter in popup
  cnt.textContent = Math.round(41 * E.out(P(t, s1 + 9.0, s1 + 10.2)));

  // ── S2: hover, fly, product, loupe, add, drawer
  if (t >= s2 + 2.3 && t < s2 + 5.4) set(L.hover, { opacity: E.lin(P(t, s2 + 2.3, s2 + 2.55)) * (1 - P(t, s2 + 4.95, s2 + 5.35)) });
  if (t >= s2 + 3.4 && t < s2 + 4.25) flyAnim(fly1, t, s2 + 3.4, s2 + 4.2, [431, 232, 276, 369], [1258, 40], 0.48);
  if (t >= s2 + 4.15 && t < s2 + 5.4) {
    const q = E.back(P(t, s2 + 4.15, s2 + 4.5));
    set(badge, { left: '1259px', top: '22px', transform: `scale(${q})`, opacity: 1 - P(t, s2 + 4.95, s2 + 5.3) });
  }
  burstAt(t, s2 + 4.15, 1258, 40);
  if (t >= s2 + 4.9 && t < s3 + 2.5) {
    const q = E.out(P(t, s2 + 4.9, s2 + 5.35));
    set(L.product, { opacity: q, transform: `translateX(${(1 - q) * 70}px)` });
  }
  if (t >= s2 + 8.4 && t < s2 + 10.7) set(L.loupe, { opacity: P(t, s2 + 8.4, s2 + 8.65) * (1 - P(t, s2 + 10.4, s2 + 10.65)) });
  if (t >= s2 + 11.1 && t < s2 + 11.9) flyAnim(fly2, t, s2 + 11.1, s2 + 11.85, [129, 200, 550, 675], [1256, 38], 0.26);
  burstAt(t, s2 + 11.85, 1256, 38);
  if (t >= s2 + 11.8 && t < s3 + 2.5) set(L.added, { opacity: P(t, s2 + 11.8, s2 + 12.0) });
  if (t >= s2 + 12.1 && t < s3 + 2.5) {
    const q = E.out5(P(t, s2 + 12.1, s2 + 12.65));
    const o = 1 - P(t, s3 + 2.05, s3 + 2.4);
    set(L.cartDim, { opacity: q * o });
    set(L.cartDrawer, { transform: `translateX(${(1 - q) * 450}px)`, opacity: o });
  }

  // ── S3: checkout typing, payment, success
  if (t >= s3 + 2.05 && t < s4 + 0.8) {
    const q = E.out(P(t, s3 + 2.05, s3 + 2.45));
    if (t < s3 + 10.3) set(L.chkEmpty, { opacity: q, transform: `translateY(${(1 - q) * 30}px)` });
    for (const f of FIELDS) {
      if (t < f.t0 || t >= s3 + 10.3) continue;
      const pr = P(t, f.t0, f.t1);
      const n = Math.max(1, Math.ceil(pr * f.n));
      const textX = f.r.x + 17, textW = f.end - textX + 2;
      const rev = pr >= 1 ? f.r.w : 15 + (n / f.n) * textW;
      set(f.lay, { opacity: 1 });
      // blank out placeholder beyond typed text
      if (!f.blank) { f.blank = el('div', 'abs', f.lay); Object.assign(f.blank.style, { top: 0, bottom: 0, right: '34px', background: 'rgb(20,20,20)' }); }
      if (f.k !== 'region') set(f.blank, { left: Math.min(rev, f.r.w) + 'px', display: pr >= 1 ? 'none' : '' });
      const active = t < f.t1 + 0.25 && f.k !== 'region';
      if (active) {
        set(f.focus, { opacity: P(t, f.t0 - 0.12, f.t0) });
        set(caret, { left: f.r.x + 2 + Math.min(rev, textW + 15) + 'px', top: f.r.y + 17 + 'px', opacity: Math.floor(t * 4) % 2 ? 0.25 : 1 });
      }
      if (f.k === 'region' && t < f.t0 + 0.4) set(f.focus, { opacity: 1 - P(t, f.t0 + 0.1, f.t0 + 0.4) });
    }
  }
  if (t >= s3 + 8.3 && t < s3 + 10.6) renderPay(t, s3 + 8.3);
  if (t >= s3 + 10.2 && t < s3 + 15.4) {
    const fo = 1;
    set(L.paystack, { opacity: P(t, s3 + 10.2, s3 + 10.4) });
    if (t >= s3 + 12.4) {
      const n = Math.ceil(P(t, s3 + 12.4, s3 + 13.0) * 12);
      set(psNum, { opacity: fo }); psNum.textContent = '024 123 4567'.slice(0, n);
      if (t < s3 + 13.1) set(caret, { left: 688 + n * 7.4 + 'px', top: '330px', height: '19px', background: '#2b2b2b', opacity: Math.floor(t * 4) % 2 ? 0.2 : 1 });
    }
    if (t >= s3 + 13.25) set(psProv, { opacity: P(t, s3 + 13.25, s3 + 13.35) * fo });
  }
  if (t < s3 + 10.2 || t > s3 + 13.2) { caret.style.height = '20px'; caret.style.background = '#E6CB8F'; }
  if (t >= s3 + 15.0 && t < s4 + 0.8) renderOk(t, s3 + 15.0, 1 - P(t, s4 + 0.4, s4 + 0.75));

  // ── S4: track order
  if (t >= s4 + 0.4 && t < s5 + 1.1) {
    set(L.track, { opacity: P(t, s4 + 0.4, s4 + 0.75) });
    TYPE_TXT.forEach((txt, i) => {
      const a = i === 0 ? s4 + 2.15 : s4 + 3.2, b = i === 0 ? s4 + 2.8 : s4 + 3.75;
      if (t < a) return;
      const n = Math.ceil(P(t, a, b) * txt.length);
      set(typed[i], { opacity: 1 }); typed[i].textContent = txt.slice(0, n);
      if (t < b + 0.3) {
        const r = TR[i]; const cw = i === 0 ? 8.8 : 8.1;
        set(caret, { left: r.x + 16 + n * cw + 'px', top: r.y + 19 + 'px', opacity: Math.floor(t * 4) % 2 ? 0.25 : 1 });
      }
    });
    if (t >= s4 + 4.3) {
      const q = E.out5(P(t, s4 + 4.3, s4 + 4.8));
      set(trk, { opacity: q, transform: `translateY(${(1 - q) * 60}px) scale(${0.96 + 0.04 * q})` });
      trkBars.forEach((b, i) => { const f = i < 3 ? E.io(P(t, s4 + 4.75 + i * 0.32, s4 + 5.05 + i * 0.32)) : 0; b.style.width = f * 100 + '%'; });
      trkLabels.forEach((l, i) => { const on = i < 3 && t > s4 + 5.0 + i * 0.32; l.style.color = on ? '#F9F9F9' : 'rgba(249,249,249,.5)'; l.style.fontWeight = on ? 500 : 400; });
    }
  }

  // ── S5 (window comes back): dark → light reveal
  if (t >= s5 + 8.5) {
    set(L.homeDark, { opacity: 1 });
    const r = E.io(P(t, s5 + 9.85, s5 + 10.7)) * 1750;
    if (r > 0) set(L.homeLight, { opacity: 1, clipPath: `circle(${r}px at 1302px 40px)` });
  }
  return true;
}

function flyAnim(f, t, a, b, rect, to, endScale) {
  const q = P(t, a, b), e = E.io(q);
  const [x0, y0, w0, h0] = rect;
  const sx = x0 + w0 / 2, sy = y0 + h0 / 2;
  const cx = (sx + to[0]) / 2, cy = Math.min(sy, to[1]) - 220;
  const x = (1 - e) * (1 - e) * sx + 2 * (1 - e) * e * cx + e * e * to[0];
  const y = (1 - e) * (1 - e) * sy + 2 * (1 - e) * e * cy + e * e * to[1];
  const sc = lerp(endScale, 0.03, E.in(q));
  set(f, { left: '0px', top: '0px', transform: `translate(${x - (w0 * sc) / 2}px, ${y - (h0 * sc) / 2}px) scale(${sc}) rotate(${Math.sin(q * Math.PI) * -8}deg)`, opacity: 1 - P(q, 0.85, 1) });
}
function burstAt(t, a, x, y) {
  if (t < a || t > a + 0.6) return;
  const q = E.out(P(t, a, a + 0.6)), r = 6 + q * 34;
  set(burst, { left: x - r + 'px', top: y - r + 'px', width: 2 * r + 'px', height: 2 * r + 'px', opacity: 1 - q, borderWidth: 3 - 2 * q + 'px' });
}
function renderPay(t, a) {
  const o = P(t, a, a + 0.3) * (1 - P(t, a + 2.0, a + 2.3));
  set(pay, { opacity: o });
  const qi = E.out(P(t, a, a + 0.5));
  const pulse = 1 + 0.08 * Math.sin(((t - a) / 1.6) * Math.PI * 2) ** 2;
  payParts.lock.style.transform = `scale(${(0.8 + 0.2 * qi) * pulse})`;
  payParts.rings.forEach((r, i) => { const f = (((t - a) / 1.8) + i * 0.5) % 1; r.style.transform = `scale(${1 + f * 0.8})`; r.style.opacity = 0.6 * (1 - f); });
  payParts.t1.style.opacity = qi; payParts.t1.style.transform = `translateY(${(1 - qi) * 12}px)`;
  payParts.steps.forEach((s, i) => { const q = E.out(P(t, a + 0.3 + i * 0.4, a + 0.7 + i * 0.4)); s.style.opacity = q; s.style.transform = `translateX(${(1 - q) * -16}px)`; const d = E.back(P(t, a + 0.7 + i * 0.4, a + 0.95 + i * 0.4)); s.querySelector('i').style.transform = `scale(${d})`; });
  payParts.pill.style.opacity = qi; payParts.foot.style.opacity = qi;
}
function renderOk(t, a, o) {
  set(ok, { opacity: P(t, a, a + 0.3) * o });
  okParts.circ.style.strokeDashoffset = 276.5 * (1 - E.io(P(t, a + 0.1, a + 0.6)));
  okParts.tick.style.strokeDashoffset = 60 * (1 - E.out(P(t, a + 0.45, a + 0.75)));
  [okParts.o1, okParts.o2, okParts.o3].forEach((e, i) => { const q = E.out(P(t, a + 0.4 + i * 0.18, a + 0.85 + i * 0.18)); e.style.opacity = q; e.style.marginTop = (1 - q) * 14 + 'px'; });
  const cg = okParts.conf.getContext('2d'); cg.clearRect(0, 0, 1440, 900);
  const ct = t - a - 0.35;
  if (ct > 0 && ct < 2.4) for (const c of CONF) {
    const x = c.x + c.vx * ct * 0.6, y = 230 + c.vy * ct + 620 * ct * ct;
    cg.save(); cg.translate(x, y); cg.rotate(c.rot + c.vr * ct); cg.globalAlpha = clamp(1.8 - ct * 0.8); cg.fillStyle = c.c; cg.fillRect(-c.w / 2, -c.h / 2, c.w, c.h); cg.restore();
  }
}

function renderPhone(t) {
  const enter = E.spring(P(t, s5 + 0.9, s5 + 1.9));
  const exit = E.in(P(t, s5 + 8.1, s5 + 8.8));
  if (t < s5 + 0.85 || exit >= 1) return;
  PH.ty = (1 - enter) * 950 + exit * 950; PH.rot = (1 - enter) * -6 + exit * 4; PH.s = 1;
  set(phone, { left: PX0 + 'px', top: PY0 + 'px', transform: `translateY(${PH.ty}px) rotate(${PH.rot}deg)`, opacity: 1 });
  const nav = E.io(P(t, s5 + 3.0, s5 + 3.45));
  if (nav < 1) set(M.home, { transform: `translateX(${-nav * 120}px)`, opacity: 1 - nav * 0.4 });
  if (nav > 0) set(M.product, { transform: `translateX(${(1 - nav) * 390}px)`, boxShadow: '-20px 0 40px rgba(0,0,0,.5)' });
  if (t >= s5 + 5.15 && t < s5 + 6.4) { const q = E.out5(P(t, s5 + 5.15, s5 + 5.6)); set(M.banner, { transform: `translateY(${(1 - q) * 130}px)`, opacity: 1 - P(t, s5 + 6.1, s5 + 6.35) }); }
  if (t >= s5 + 6.05) set(M.install, { opacity: E.out(P(t, s5 + 6.05, s5 + 6.4)), transform: `scale(${0.97 + 0.03 * E.out(P(t, s5 + 6.05, s5 + 6.45))})` });
  // touches
  const TP = [[s5 + 2.9, 162, 437], [s5 + 6.0, 283, 728]];
  for (const [k, x, y] of TP) {
    if (t >= k - 0.3 && t < k + 0.5) {
      const [sx, sy] = phoneStage(x, y);
      const q = P(t, k, k + 0.5);
      const pre = P(t, k - 0.3, k);
      set(touch, { transform: `translate(${sx}px, ${sy}px) scale(${t < k ? 0.6 + 0.4 * pre : 1 + q * 0.9})`, opacity: t < k ? pre : 1 - q });
    }
  }
}

function renderIntro(t) {
  if (t > s1 + 0.6) return;
  const qi = E.out(P(t, 0.3, 2.2));
  const qo = E.in(P(t, 4.5, 5.5));
  set(logo, { opacity: qi * (1 - qo), transform: `scale(${lerp(1.12, 1, qi) + qo * 0.25})`, filter: `blur(${(1 - qi) * 14 + qo * 10}px)` });
  shine.style.backgroundPosition = `${lerp(130, -30, E.io(P(t, 1.5, 2.9)))}% 0`;
  const qt = E.out(P(t, 2.6, 3.4));
  set(tagline, { opacity: qt * (1 - P(t, 4.4, 5.0)), transform: `translateY(${(1 - qt) * 16}px)`, letterSpacing: `${0.6 - 0.18 * qt}em` });
}

function renderOutro(t) {
  const a = T.out;
  if (t < a + 0.4) return;
  const qi = E.out(P(t, a + 0.5, a + 1.7));
  set(logo, { opacity: qi, transform: `translateY(-150px) scale(${lerp(0.82, 0.74, qi)})`, filter: `blur(${(1 - qi) * 12}px)` });
  shine.style.backgroundPosition = `${lerp(130, -30, E.io(P(t, a + 1.5, a + 2.6)))}% 0`;
  set(outPills, { opacity: 1 });
  outPillEls.forEach((p, i) => { const q = E.back(P(t, a + 1.7 + i * 0.15, a + 2.2 + i * 0.15)); p.style.opacity = clamp(q); p.style.transform = `translateY(${(1 - q) * 30}px) scale(${0.9 + 0.1 * q})`; });
  const qc = E.back(P(t, a + 2.7, a + 3.2));
  set(cta, { opacity: clamp(qc), transform: `translateX(-50%) scale(${0.85 + 0.15 * qc})` });
  ctaSh.style.left = lerp(-140, 520, E.io(P(t, a + 3.4, a + 4.2))) + 'px';
}

function renderProgress(t) {
  const o = win(t, T.s1 + 1.2, T.out + 0.5, 0.5, 0.5);
  if (o <= 0) return;
  set(prog, { opacity: o * 0.9 });
  const f = clamp((t - T.s1) / (T.out - T.s1));
  progFill.style.width = f * 100 + '%';
  progDots.forEach((d, i) => { const on = t >= CHAPS[i].t; d.style.background = on ? '#E6CB8F' : '#2a2a2a'; });
}

window.renderAt = async function (t) {
  used = new Set();
  drawBg(t);
  renderIntro(t);
  renderBrowser(t);
  renderPhone(t);
  for (const c of CHAPS) renderChapter(c, t);
  renderPopups(t);
  renderCursor(t);
  renderOutro(t);
  renderProgress(t);
  set(fade, { opacity: Math.max(1 - P(t, 0, 0.6), P(t, DURATION - 0.9, DURATION)) });
  for (const e of managed) if (!used.has(e)) e.style.display = 'none';
  // Make sure every visible image is decoded before the frame is captured
  const vis = imgs.filter((i) => i.getClientRects().length > 0);
  await Promise.all(vis.map((i) => i.decode().catch(() => {})));
};

window.ready = (async () => {
  await document.fonts.load('600 40px Playfair'); await document.fonts.load('italic 700 40px Playfair'); await document.fonts.load('400 20px Inter'); await document.fonts.load('600 20px Inter');
  await Promise.all(imgs.map((i) => i.decode().catch((e) => console.log('decode fail', i.src))));
  return { fps: FPS, duration: DURATION, frames: Math.round(DURATION * FPS) };
})();
