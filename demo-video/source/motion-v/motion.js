// Slay by Humu: vertical (9:16) phone walkthrough. window.renderAt(t) draws the frame at t seconds.
'use strict';
const FPS = 30, DURATION = 72.5, SW = 1080, SH = 1920;
const stage = document.getElementById('stage');
const META = window.META;

// ───────── math ─────────
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const P = (t, a, b) => clamp((t - a) / (b - a));
const E = {
  io: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  out: (x) => 1 - Math.pow(1 - x, 3), out5: (x) => 1 - Math.pow(1 - x, 5), in: (x) => x * x * x,
  back: (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  spring: (x) => (x >= 1 ? 1 : 1 - Math.exp(-6.5 * x) * Math.cos(9.5 * x)),
};
function kf(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [t0, a] = keys[i - 1], [t1, b] = keys[i]; return lerp(a, b, E.io(P(t, t0, t1))); }
  return keys[keys.length - 1][1];
}
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ───────── DOM ─────────
const managed = new Set(); let used = new Set();
function mk(tag, cls, parent, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; (parent || stage).appendChild(e); return e; }
function el(tag, cls, parent, html) { const e = mk(tag, cls, parent, html); managed.add(e); e.style.display = 'none'; return e; }
function set(e, st) { used.add(e); if (e.style.display === 'none') e.style.display = ''; for (const k in st) e.style[k] = st[k]; return e; }
const imgs = [];
function layer(parent, src, w, h, crop, at) {
  const [cx, cy, cw, ch] = crop || [0, 0, w, h];
  const d = el('div', 'layer', parent); const [px, py] = at || [cx, cy];
  Object.assign(d.style, { left: px + 'px', top: py + 'px', width: cw + 'px', height: ch + 'px' });
  const im = mk('img', '', d); im.decoding = 'sync'; im.src = src;
  Object.assign(im.style, { left: -cx + 'px', top: -cy + 'px', width: w + 'px', height: h + 'px' });
  imgs.push(im); return d;
}
const svgIcon = (b) => `<svg viewBox="0 0 24 24">${b}</svg>`;
const ICON = {
  sparkle: svgIcon('<path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/><path d="M19 3v4M21 5h-4"/>'),
  search: svgIcon('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'),
  grid: svgIcon('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  bagPlus: svgIcon('<path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><path d="M3 6h18"/><path d="M12 10v6M9 13h6"/>'),
  list: svgIcon('<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>'),
  bell: svgIcon('<path d="M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 01-3.4 0"/>'),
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
};

// ───────── timeline ─────────
const T = { s1: 5.3, s2: 15.5, s3: 29.5, s4: 46.5, s5: 53.5, out: 65.5 };
const s1 = T.s1, s2 = T.s2, s3 = T.s3, s4 = T.s4, s5 = T.s5;

// ───────── background ─────────
const bg = mk('canvas', '', stage); bg.id = 'bg'; bg.width = SW; bg.height = SH; const g = bg.getContext('2d');
const PARTS = (() => { const r = rng(7); return Array.from({ length: 80 }, () => ({ x: r() * SW, y: r() * SH, s: 0.8 + r() * 2.6, v: 10 + r() * 30, ph: r() * 6.28, w: 0.3 + r() * 0.7, pink: r() < 0.18 })); })();
function drawBg(t) {
  g.fillStyle = '#070707'; g.fillRect(0, 0, SW, SH);
  const gx = 540 + Math.sin(t * 0.21) * 260, gy = 900 + Math.cos(t * 0.17) * 360;
  let gr = g.createRadialGradient(gx, gy, 0, gx, gy, 1000); gr.addColorStop(0, 'rgba(197,160,89,0.14)'); gr.addColorStop(1, 'rgba(197,160,89,0)'); g.fillStyle = gr; g.fillRect(0, 0, SW, SH);
  const px = 800 + Math.cos(t * 0.13) * 200, py = 1600 + Math.sin(t * 0.19) * 200;
  gr = g.createRadialGradient(px, py, 0, px, py, 800); gr.addColorStop(0, 'rgba(233,168,196,0.07)'); gr.addColorStop(1, 'rgba(233,168,196,0)'); g.fillStyle = gr; g.fillRect(0, 0, SW, SH);
  for (const p of PARTS) {
    const y = ((p.y - t * p.v) % (SH + 20) + SH + 20) % (SH + 20) - 10, x = p.x + Math.sin(t * 0.6 * p.w + p.ph) * 24;
    const a = (0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.7 * p.w + p.ph))) * 0.8;
    g.beginPath(); g.arc(x, y, p.s, 0, 6.283); g.fillStyle = p.pink ? `rgba(233,168,196,${a * 0.8})` : `rgba(230,203,143,${a})`; g.fill();
  }
}

// ───────── logo ─────────
const logo = el('div', 'logo', stage, '<img decoding="sync" src="assets/logo.png"><div class="shine"></div>'); imgs.push(logo.querySelector('img'));
const shine = logo.querySelector('.shine');
const tagline = el('div', 'tagline', stage, 'A quick tour of the<br><b>online store</b>');

// ───────── phone ─────────
const PS = 1.7, PW = 703, PHH = 1550, PX = Math.round((SW - PW) / 2), PY = 300;
const phone = mk('div', '', stage); phone.id = 'phone'; managed.add(phone); phone.style.display = 'none';
const screen = mk('div', 'screen', phone);
mk('div', 'island', screen);
mk('div', 'status', screen, `9:41<div class="r"><svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1" fill="#fff"/><rect x="5" y="5" width="3" height="7" rx="1" fill="#fff"/><rect x="10" y="2.5" width="3" height="9.5" rx="1" fill="#fff"/><rect x="15" y="0" width="3" height="12" rx="1" fill="#fff"/></svg><svg width="16" height="12" viewBox="0 0 16 12"><path d="M8 11.5l2.6-3a3.6 3.6 0 00-5.2 0zM3.4 6.4a6.6 6.6 0 019.2 0l1.6-1.8a9 9 0 00-12.4 0zM.2 3.3a11 11 0 0115.6 0" fill="#fff"/></svg><svg width="26" height="12" viewBox="0 0 26 12"><rect x=".5" y=".5" width="22" height="11" rx="3.2" fill="none" stroke="#fff" stroke-opacity=".5"/><rect x="2" y="2" width="17" height="8" rx="2" fill="#fff"/><rect x="23.5" y="4" width="1.8" height="4" rx=".9" fill="#fff" fill-opacity=".5"/></svg></div>`);
const pg = mk('div', 'pg', screen);
const A = 'assets/', W = 390, H = 844;
const HF = META.homeFull.h;
// scrolling home page (fixed header + bottom nav laid over it)
const homeScroll = el('div', 'abs', pg); Object.assign(homeScroll.style, { left: 0, top: 0, width: W + 'px', height: HF + 'px' });
const homeTiles = Array.from({ length: 5 }, (_, i) => layer(homeScroll, `${A}home-full-${i}.jpg`, W, Math.min(1200, HF - i * 1200), null, [0, i * 1200]));
const prodScroll = el('div', 'abs', pg); Object.assign(prodScroll.style, { left: 0, top: 0, width: W + 'px' });
const prodFull = layer(prodScroll, A + 'product-full.jpg', W, META.productFull.h);
const CK = META.checkout;
const chkScroll = el('div', 'abs', pg); Object.assign(chkScroll.style, { left: 0, top: 0, width: W + 'px', height: CK.h + 'px' });
const chkEmpty = layer(chkScroll, A + 'checkout-empty-full.jpg', W, CK.h);
const L = {
  home: layer(pg, A + 'home.png', W, H),
  homeHeader: layer(pg, A + 'home.png', W, H, [0, 0, W, 65]),
  homeNav: layer(pg, A + 'home.png', W, H, [0, 779, W, 65]),
  searchHead: layer(pg, A + 'search.png', W, H, [0, 0, W, 114]),
  searchDrop: layer(pg, A + 'search.png', W, H, [16, 113, 358, 437]),
  card: layer(pg, A + 'card.png', W, H),
  cardAdded: layer(pg, A + 'card-added.png', W, H),
  product: layer(pg, A + 'product.png', W, H),
  prodHeader: layer(pg, A + 'product.png', W, H, [0, 0, W, 65]),
  prodNav: layer(pg, A + 'product.png', W, H, [0, 779, W, 65]),
  details: layer(pg, A + 'product-details.png', W, H),
  added: layer(pg, A + 'product-added.png', W, H),
  cart: layer(pg, A + 'cart.png', W, H),
  ps1: layer(pg, A + 'm-paystack.png', W, H),
  ps2: layer(pg, A + 'm-paystack-momo.png', W, H),
  track: layer(pg, A + 'track.png', W, H),
  home2: layer(pg, A + 'home.png', W, H),
  banner: layer(pg, A + 'm-home-banner.png', W, H, [0, 683, W, 92]),
  install: layer(pg, A + 'm-install.png', W, H),
  light: layer(pg, A + 'home-light.png', W, H),
};
pg.appendChild(chkScroll);
const searchBlank = el('div', 'abs', L.searchHead); Object.assign(searchBlank.style, { top: '74px', height: '26px', background: 'rgb(15,15,15)' });
// checkout typing: filled crops inside the scrolling checkout page
const FIELD_T = { name: [2.6, 3.2, 10], phone: [3.3, 3.85, 12], email: [3.95, 4.55, 15], region: [4.85, 4.86, 1], city: [5.0, 5.3, 5], address: [5.4, 6.1, 17] };
const TW = Object.fromEntries(CK.texts.map((x) => [x.id.replace('checkout-', ''), x.w]));
const FIELDS = Object.entries(FIELD_T).map(([k, [t0, t1, n]]) => {
  const r = CK[k];
  const lay = layer(chkScroll, A + 'checkout-full.jpg', W, CK.h, [r.x + 2, r.y + 2, r.w - 4, r.h - 4]);
  const blank = el('div', 'abs', lay); Object.assign(blank.style, { top: 0, bottom: 0, right: '30px', background: 'rgb(20,20,20)' });
  const focus = el('div', 'abs', chkScroll); Object.assign(focus.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', borderRadius: '12px', border: '1.5px solid #C5A059', boxShadow: '0 0 0 3px rgba(197,160,89,.18)' });
  return { k, t0, t1, n, r, lay, blank, focus, tw: TW[k] || 60 };
});
const caret = el('div', 'abs', pg); Object.assign(caret.style, { width: '2px', height: '20px', background: '#E6CB8F', borderRadius: '1px' });
// payment + success (recreated from the site's own screens)
const pay = el('div', 'ov', pg, `<div class="glow"></div><div class="ring" style="top:170px"></div><div class="ring" style="top:170px"></div>
  <div class="lock" style="top:170px">${ICON.lock}</div>
  <div class="ctr t1" style="top:290px"><h2>Preparing your payment</h2><p class="muted" style="margin-top:10px">You're being securely redirected to complete your order.</p></div>
  <div class="step s0" style="top:440px"><div class="c"><i></i></div>Order secured</div>
  <div class="step s1" style="top:478px"><div class="c"><i></i></div>Details encrypted</div>
  <div class="step s2" style="top:516px"><div class="c"><i></i></div>Connecting to payment gateway</div>
  <div class="pill" style="top:590px"><span>Order Total</span><b>₵1499.24</b></div>
  <div class="foot" style="top:690px">Secured by Paystack · 256-bit SSL Encryption</div>`);
const payP = { rings: pay.querySelectorAll('.ring'), lock: pay.querySelector('.lock'), t1: pay.querySelector('.t1'), steps: [0, 1, 2].map((i) => pay.querySelector('.s' + i)), pill: pay.querySelector('.pill'), foot: pay.querySelector('.foot') };
const ok = el('div', 'ov', pg, `<div class="glow"></div>
  <svg class="okc" style="top:200px" viewBox="0 0 96 96"><circle cx="48" cy="48" r="44" fill="none" stroke="#C5A059" stroke-width="3" stroke-dasharray="276.5" class="oc"/><path d="M30 49 l12 12 l24 -26" fill="none" stroke="#E6CB8F" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="60" class="ok2"/></svg>
  <div class="ctr o1" style="top:318px"><h2>Payment Successful!</h2><p class="muted" style="margin-top:10px; font-size:14px">Thank you, your order is confirmed.</p></div>
  <div class="ctr o2" style="top:410px; font:400 14px Inter, 'Segoe UI'; color:#F9F9F9">Order number: <span style="font-family:Consolas, monospace; font-weight:600">SBH-4F7K2Q9M</span></div>
  <div class="btn o3" style="top:462px; left:195px">Track Order</div>
  <canvas class="conf" width="390" height="844" style="position:absolute;left:0;top:0"></canvas>`);
const okP = { circ: ok.querySelector('.oc'), tick: ok.querySelector('.ok2'), o1: ok.querySelector('.o1'), o2: ok.querySelector('.o2'), o3: ok.querySelector('.o3'), conf: ok.querySelector('.conf') };
const CONF = (() => { const r = rng(11); return Array.from({ length: 70 }, () => ({ x: 195 + (r() - 0.5) * 80, vx: (r() - 0.5) * 300, vy: -260 - r() * 330, rot: r() * 6, vr: (r() - 0.5) * 14, w: 4 + r() * 6, h: 2 + r() * 4, c: ['#C5A059', '#E6CB8F', '#E9A8C4', '#F9F9F9', '#8A6A2F'][Math.floor(r() * 5)] })); })();
// track: typed inputs + result card
const TR = META.track.inputs;
const typed = TR.map((r, i) => { const d = el('div', 'abs', pg); Object.assign(d.style, { left: r.x + 2 + 'px', top: r.y + 2 + 'px', width: r.w - 4 + 'px', height: r.h - 4 + 'px', background: 'rgb(20,20,20)', borderRadius: '10px', paddingLeft: '14px', font: i === 0 ? '500 16px/54px Consolas, monospace' : '400 16px/54px "Segoe UI", system-ui, sans-serif', color: '#F9F9F9', whiteSpace: 'pre', overflow: 'hidden' }); return d; });
const TYPE_TXT = ['SBH-4F7K2Q9M', '024 123 4567'];
const thumb = (y) => `<div class="th"><img decoding="sync" src="assets/cart.png" style="width:${390 * 46 / 75}px;height:${844 * 46 / 75}px;left:${-22 * 46 / 75}px;top:${-y * 46 / 75}px"></div>`;
const trk = el('div', 'trk', pg, `<h3>Order SBH-4F7K2Q9M</h3><div class="sub">Placed 5 Dec 2026 · Guest order</div><div class="st">Shipped</div>
  <div class="bars">${['pending', 'processing', 'shipped', 'delivered'].map((s) => `<div><div class="b"><i></i></div><div class="l">${s}</div></div>`).join('')}</div>
  <div class="items"><div class="it">${thumb(102)}<div>Bouncy black full frontal<div class="q">× 1</div></div><div class="pr">₵620.00</div></div>
  <div class="it">${thumb(264)}<div>Jerry curls<div class="q">× 1</div></div><div class="pr">₵850.00</div></div></div>
  <div class="tot"><span>Total</span><b>₵1499.24</b></div>`);
trk.querySelectorAll('img').forEach((i) => imgs.push(i));
const trkBars = [...trk.querySelectorAll('.bars .b i')], trkLabels = [...trk.querySelectorAll('.bars .l')];
// fly-to-cart
const fly1 = layer(pg, A + 'card.png', W, H, [204, 277, 169, 226]);
const fly2 = layer(pg, A + 'product-details.png', W, H, [16, 676, 358, 48]);
[fly1, fly2].forEach((f) => Object.assign(f.style, { borderRadius: '10px', boxShadow: '0 14px 30px rgba(0,0,0,.6), 0 0 0 1.5px rgba(230,203,143,.85)', transformOrigin: '0 0' }));
const burst = el('div', 'abs', pg); Object.assign(burst.style, { borderRadius: '50%', border: '2px solid #E6CB8F' });
const psNum = el('div', 'abs', pg); Object.assign(psNum.style, { left: '52px', top: '285px', width: '246px', height: '49px', background: '#fff', paddingLeft: '15px', font: '400 17px/49px "Segoe UI", system-ui, sans-serif', color: '#2b2b2b', whiteSpace: 'pre' });
const psProv = el('div', 'abs', pg); Object.assign(psProv.style, { left: '52px', top: '355px', width: '200px', height: '45px', background: '#fff', paddingLeft: '14px', font: '400 17px/45px "Segoe UI", system-ui, sans-serif', color: '#2b2b2b' });
psProv.textContent = 'MTN';
L.ps2.after(psNum, psProv);
const statusEl = screen.querySelector('.status');
pg.appendChild(caret);
const phoneDim = el('div', 'dim', phone);

// ───────── chapters ─────────
const CHAPS = [
  { n: '01', lab: 'Discover', head: 'Browse a storefront built to sell', t: s1, end: s2 },
  { n: '02', lab: 'Choose', head: 'Find it, love it, bag it', t: s2, end: s3 },
  { n: '03', lab: 'Checkout', head: 'Pay in a few taps', t: s3, end: s4 },
  { n: '04', lab: 'Track', head: 'Always know where it is', t: s4, end: s5 },
  { n: '05', lab: 'Anywhere', head: 'Feels like an app', t: s5, end: T.out },
].map((c) => { const e = el('div', 'chap', stage, `<div class="num">${c.n}</div><div class="lab">${c.lab}</div><div class="head">${c.head.split(' ').map((w) => `<span class="w"><span class="wi">${w}</span></span>`).join(' ')}</div>`); return { ...c, e, words: [...e.querySelectorAll('.wi')], num: e.querySelector('.num'), labEl: e.querySelector('.lab') }; });

// ───────── popups ─────────
const linesSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); linesSvg.id = 'lines'; stage.appendChild(linesSvg);
const POPS = [];
function popup(o) {
  const e = el('div', 'pop', stage, `<div class="ic">${ICON[o.icon]}</div><div><h4>${o.title}</h4><p>${o.body}</p>${o.stat || ''}</div>`);
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'path'); line.setAttribute('fill', 'none'); line.setAttribute('stroke', '#E6CB8F'); line.setAttribute('stroke-width', '3'); line.setAttribute('stroke-linecap', 'round');
  linesSvg.appendChild(line); managed.add(line); line.style.display = 'none';
  const hot = el('div', 'hot', stage, '<u></u><u></u><i></i>');
  const p = { ...o, e, line, hot, rings: hot.querySelectorAll('u') }; POPS.push(p); return p;
}
const touch = el('div', 'touch', stage, '<u></u><i></i>');

// ───────── phone transform + coordinate mapping ─────────
const PH = { s: 1, ty: 0, rot: 0 };
let curScroll = 0; // scroll of whatever full page is showing (for hotspots)
function ps(x, y) { // page css (below status bar) → stage px
  const cx = PX + PW / 2, cy = PY + PHH / 2;
  const lx = PX + 20 + x * PS, ly = PY + 20 + (44 + y) * PS;
  return [cx + (lx - cx) * PH.s, cy + (ly - cy) * PH.s + PH.ty];
}

popup({ icon: 'sparkle', title: 'New arrivals on rotation', body: 'The hero cycles through the latest styles. Tap Shop Now to jump straight in.', t0: s1 + 2.2, t1: s1 + 4.5, at: () => ps(110, 488), card: [370, 1450] });
popup({ icon: 'search', title: 'Instant search', body: 'Results appear as you type, with photos and prices.', t0: s1 + 5.9, t1: s1 + 8.0, at: () => ps(370, 420), card: [400, 1460] });
const statPop = popup({ icon: 'grid', title: 'Shop by texture', body: 'Straight, curly, wavy, short or long. Every collection is one tap away.', stat: '<div class="stat"><div><b class="cnt">0</b>styles</div><div><b>5</b>collections</div></div>', t0: s1 + 8.8, t1: s2 + 0.25, at: () => ps(300, 800 - curScroll), card: [400, 1330] });
const cnt = statPop.e.querySelector('.cnt');
popup({ icon: 'bagPlus', title: 'Quick add', body: 'Tap + on any style to drop it straight into your bag.', t0: s2 + 2.6, t1: s2 + 4.9, at: () => ps(354, 538), card: [40, 1450] });
popup({ icon: 'list', title: 'Every detail up front', body: 'Texture, lace, longevity and styling, all on one page.', t0: s2 + 6.0, t1: s2 + 8.0, at: () => ps(150, 515), card: [400, 330] });
popup({ icon: 'bell', title: 'Instant confirmation', body: 'A friendly note confirms every item you add.', t0: s2 + 9.6, t1: s2 + 11.7, at: () => ps(300, 40), card: [400, 640] });
popup({ icon: 'bag', title: 'Your bag, always in reach', body: 'Change quantities or remove items in one tap.', t0: s2 + 12.6, t1: s3 + 0.3, at: () => ps(234, 203), card: [400, 1450] });
popup({ icon: 'user', title: 'No account needed', body: 'Guests check out with just a name, phone number and address.', t0: s3 + 2.7, t1: s3 + 4.6, at: () => ps(300, 290 - curScroll), card: [400, 1450] });
popup({ icon: 'magic', title: 'Signed in? It fills itself', body: 'Saved details from your profile drop straight into the form.', t0: s3 + 4.8, t1: s3 + 6.6, at: () => ps(300, 1093 - curScroll), card: [40, 330] });
popup({ icon: 'receipt', title: 'A clear total', body: 'Items, processing fee and total, with no surprises at the end.', t0: s3 + 6.9, t1: s3 + 8.5, at: () => ps(330, 1823 - curScroll), card: [40, 330] });
popup({ icon: 'shield', title: 'Secure payment', body: 'Payment is handled by Paystack with 256-bit SSL encryption.', t0: s3 + 8.9, t1: s3 + 10.3, at: () => ps(195, 696), card: [40, 330] });
popup({ icon: 'phone', title: 'Pay your way', body: 'Mobile Money, card or Apple Pay, on Paystack’s secure checkout.', t0: s3 + 10.55, t1: s3 + 12.0, at: () => ps(300, 185), card: [40, 960] });
popup({ icon: 'shield', title: 'Approve on your phone', body: 'Confirm the Mobile Money prompt and the order is paid.', t0: s3 + 14.05, t1: s3 + 15.1, at: () => ps(339, 441), card: [400, 1350] });
popup({ icon: 'truck', title: 'Track without logging in', body: 'Enter the order number and your email or phone to see where it is.', t0: s4 + 4.9, t1: s4 + 7.0, at: () => ps(240, 230), card: [40, 1450] });
popup({ icon: 'phone', title: 'Made for thumbs', body: 'The bottom bar keeps Home, Categories, Cart, Wishlist and Account close.', t0: s5 + 2.3, t1: s5 + 4.6, at: () => ps(195, 808), card: [40, 1300] });
popup({ icon: 'download', title: 'Install it like an app', body: 'Add Slay by Humu to your home screen on iPhone or Android.', t0: s5 + 6.4, t1: s5 + 8.25, at: () => ps(150, 245), card: [400, 1450] });
popup({ icon: 'moon', title: 'Light or dark', body: 'Follows your phone’s setting, or switch with one tap.', t0: s5 + 10.3, t1: s5 + 12.05, at: () => ps(364, 32), card: [400, 560] });
for (const p of POPS) stage.appendChild(p.hot);
stage.appendChild(linesSvg);
for (const p of POPS) stage.appendChild(p.e);
stage.appendChild(touch);

// taps: [time, x, y] page coords
const TAPS = [[s1 + 4.8, 322, 32], [s1 + 7.9, 322, 32], [s2 + 3.4, 354, 538], [s2 + 8.6, 195, 699], [s2 + 12.0, 195, 812], [s3 + 2.0, 195, 671],
  [s3 + 2.55, 195, 477], [s3 + 3.25, 195, 577], [s3 + 3.9, 195, 699], [s3 + 4.8, 195, 893 - 360], [s3 + 4.95, 195, 993 - 360], [s3 + 5.35, 195, 1093 - 360],
  [s3 + 8.2, 195, 1910 - 1227], [s3 + 12.0, 195, 133], [s3 + 12.55, 195, 309], [s3 + 13.45, 195, 378], [s3 + 14.0, 195, 441], [s4 + 2.05, 195, 394], [s4 + 3.15, 195, 508], [s4 + 4.15, 195, 593], [s5 + 6.0, 283, 728], [s5 + 8.3, 195, 675], [s5 + 9.8, 364, 32]];

// ───────── outro ─────────
const outPills = el('div', 'pills', stage, [['user', 'Guest checkout'], ['shield', 'Secure Paystack payments'], ['truck', 'Order tracking'], ['download', 'Installs like an app']].map(([i, t]) => `<div class="opill">${ICON[i]}${t}</div>`).join(''));
const outPillEls = [...outPills.children];
const cta = el('div', 'cta', stage, 'Shop the collection<span class="sh"></span>'); const ctaSh = cta.querySelector('.sh');
const prog = el('div', 'prog', stage, '<i></i>' + [s1, s2, s3, s4, s5].map((x) => `<u style="left:${((x - s1) / (T.out - s1)) * 100}%"></u>`).join(''));
const progFill = prog.querySelector('i'), progDots = [...prog.querySelectorAll('u')];
mk('div', 'vign', stage);
const fade = el('div', '', stage); fade.id = 'fade';

// ───────── renderers ─────────
function renderChapter(c, t) {
  if (t < c.t - 0.05 || t > c.end + 0.5) return;
  if (!c.box) { set(c.e, { opacity: 0 }); const r = c.e.getBoundingClientRect(); c.box = { w: r.width, h: r.height }; }
  const cy = (SH - c.box.h) / 2 - 40, hs = 0.42, hy = 62;
  const m = E.io(P(t, c.t + 1.2, c.t + 1.8));
  const y = lerp(cy, hy, m), s = lerp(1, hs, m), x = (SW - c.box.w) / 2;
  const exit = E.in(P(t, c.end, c.end + 0.4));
  set(c.e, { transform: `translate(${x}px, ${y - exit * 40}px) scale(${s})`, opacity: 1 - exit });
  c.words.forEach((w, i) => { const q = E.out5(P(t, c.t + 0.12 + i * 0.06, c.t + 0.62 + i * 0.06)); w.style.transform = `translateY(${(1 - q) * 110}%)`; });
  const qn = E.out(P(t, c.t, c.t + 0.6)); c.num.style.transform = `scale(${0.6 + 0.4 * qn})`; c.num.style.opacity = qn; c.num.style.filter = `blur(${(1 - qn) * 12}px)`;
  const ql = P(t, c.t + 0.25, c.t + 0.75); c.labEl.style.opacity = ql; c.labEl.style.letterSpacing = `${0.8 - 0.38 * E.out(ql)}em`;
}
function renderPopups(t) {
  for (const p of POPS) {
    if (t < p.t0 || t > p.t1) continue;
    const qi = E.back(P(t, p.t0 + 0.12, p.t0 + 0.6)), qo = E.in(P(t, p.t1 - 0.3, p.t1));
    const op = P(t, p.t0 + 0.12, p.t0 + 0.4) * (1 - qo);
    if (!p.h) { set(p.e, { opacity: 0 }); p.h = p.e.offsetHeight; }
    const [ax, ay] = p.at(), [cx, cy] = p.card;
    set(p.e, { transform: `translate(${cx}px, ${cy + (1 - qi) * 30 - qo * 12}px) scale(${0.86 + 0.14 * qi})`, opacity: op });
    const nx = clamp(ax, cx + 30, cx + 640 - 30), ny = clamp(ay, cy + 26, cy + p.h - 26);
    const ql = E.out(P(t, p.t0, p.t0 + 0.45)) * (1 - qo);
    set(p.line, { opacity: Math.min(1, ql * 2) * 0.85 }); p.line.setAttribute('d', `M${ax},${ay} L${lerp(ax, nx, ql)},${lerp(ay, ny, ql)}`);
    set(p.hot, { transform: `translate(${ax}px, ${ay}px) scale(${E.back(P(t, p.t0, p.t0 + 0.35)) * (1 - qo)})`, opacity: 1 });
    p.rings.forEach((r, i) => { const f = ((t - p.t0) * 0.9 + i * 0.5) % 1; r.style.transform = `scale(${1 + f * 3.2})`; r.style.opacity = (1 - f) * 0.8; });
  }
}
function renderTouch(t) {
  for (const [k, x, y] of TAPS) {
    if (t < k - 0.3 || t >= k + 0.5) continue;
    const [sx, sy] = ps(x, y), pre = P(t, k - 0.3, k), q = P(t, k, k + 0.5);
    set(touch, { transform: `translate(${sx}px, ${sy}px)`, opacity: 1 });
    touch.querySelector('i').style.transform = `scale(${t < k ? 0.6 + 0.4 * pre : 1 - 0.15 * q})`; touch.querySelector('i').style.opacity = t < k ? pre : 1 - q;
    const r = 30 + E.out(q) * 60; Object.assign(touch.querySelector('u').style, { left: -r + 'px', top: -r + 'px', width: 2 * r + 'px', height: 2 * r + 'px', opacity: t < k ? 0 : 1 - q });
  }
}
function flyAnim(f, t, a, b, rect, to, endScale) {
  const q = P(t, a, b), e = E.io(q), [x0, y0, w0, h0] = rect, sx = x0 + w0 / 2, sy = y0 + h0 / 2;
  const cx = (sx + to[0]) / 2 - 60, cy = Math.min(sy, to[1]) - 160;
  const x = (1 - e) * (1 - e) * sx + 2 * (1 - e) * e * cx + e * e * to[0], y = (1 - e) * (1 - e) * sy + 2 * (1 - e) * e * cy + e * e * to[1];
  const sc = lerp(endScale, 0.05, E.in(q));
  set(f, { left: '0px', top: '0px', transform: `translate(${x - (w0 * sc) / 2}px, ${y - (h0 * sc) / 2}px) scale(${sc}) rotate(${Math.sin(q * Math.PI) * -8}deg)`, opacity: 1 - P(q, 0.85, 1) });
}
function burstAt(t, a, x, y) { if (t < a || t > a + 0.6) return; const q = E.out(P(t, a, a + 0.6)), r = 6 + q * 30; set(burst, { left: x - r + 'px', top: y - r + 'px', width: 2 * r + 'px', height: 2 * r + 'px', opacity: 1 - q, borderWidth: 3 - 2 * q + 'px' }); }
const caretOn = (x, y, t) => set(caret, { left: x + 'px', top: y + 'px', opacity: Math.floor(t * 4) % 2 ? 0.25 : 1 });

function renderPhone(t) {
  const enter = E.spring(P(t, s1 + 1.0, s1 + 2.0));
  const outro = E.io(P(t, T.out, T.out + 0.7));
  if (t < s1 + 0.95 || outro >= 1) return;
  let dim = 0; for (const c of CHAPS.slice(1)) dim = Math.max(dim, Math.min(E.io(P(t, c.t, c.t + 0.35)), 1 - E.io(P(t, c.t + 1.25, c.t + 1.8))));
  PH.s = 1 - dim * 0.05 - outro * 0.08; PH.ty = (1 - enter) * 1500 + outro * 60; PH.rot = (1 - enter) * -6;
  set(phone, { left: PX + 'px', top: PY + 'px', transform: `translateY(${PH.ty}px) rotate(${PH.rot}deg) scale(${PH.s})`, opacity: 1 - outro, filter: dim > 0.01 || outro > 0.01 ? `blur(${dim * 3 + outro * 6}px)` : 'none' });
  set(phoneDim, { opacity: dim * 0.55 });
  curScroll = 0;

  // S1 home → search → scroll
  if (t < s1 + 8.2) set(L.home, { opacity: 1 });
  if (t >= s1 + 4.82 && t < s1 + 8.25) {
    const o = P(t, s1 + 4.82, s1 + 4.95) * (1 - P(t, s1 + 7.95, s1 + 8.2));
    set(L.searchHead, { opacity: o });
    const n = Math.floor(P(t, s1 + 4.9, s1 + 5.5) * 7), end = n >= 7 ? 103 : 61 + n * 5.8;
    set(searchBlank, { left: end + 'px', width: 360 - end + 'px' });
    if (t < s1 + 7.6) caretOn(end + 1, 77, t);
    const dq = E.out(P(t, s1 + 5.55, s1 + 5.95));
    if (dq > 0) set(L.searchDrop, { opacity: dq * o, clipPath: `inset(0 0 ${(1 - dq) * 100}% 0)`, transform: `translateY(${(1 - dq) * -8}px)` });
  }
  const homeScrollOn = t >= s1 + 8.0 && t < s2 + 2.6;
  const hsc = kf(t, [[s1 + 8.1, 0], [s1 + 8.9, 520], [s2 + 0.15, 520], [s2 + 1.5, META.card.scrollY]]);
  if (homeScrollOn) {
    curScroll = hsc;
    set(homeScroll, { transform: `translateY(${-hsc}px)` });
    homeTiles.forEach((tl, i) => { if (i * 1200 < hsc + H && (i + 1) * 1200 > hsc) set(tl, {}); });
    set(L.homeHeader, {}); set(L.homeNav, {});
  }
  cnt.textContent = Math.round(41 * E.out(P(t, s1 + 9.0, s1 + 10.2)));

  // S2 quick add → product → add → cart
  if (t >= s2 + 2.3 && t < s2 + 5.4) set(L.card, { opacity: P(t, s2 + 2.3, s2 + 2.55) });
  if (t >= s2 + 3.4 && t < s2 + 4.25) flyAnim(fly1, t, s2 + 3.4, s2 + 4.2, [204, 277, 169, 226], [195, 805], 0.5);
  if (t >= s2 + 4.15 && t < s2 + 5.4) set(L.cardAdded, { opacity: P(t, s2 + 4.15, s2 + 4.3) });
  burstAt(t, s2 + 4.15, 195, 805);
  if (t >= s2 + 4.9 && t < s2 + 12.7) {
    const q = E.out(P(t, s2 + 4.9, s2 + 5.35));
    const sc = kf(t, [[s2 + 5.5, 0], [s2 + 6.3, META.pdpScroll]]);
    if (t < s2 + 6.4) {
      if (t < s2 + 5.5) set(L.product, { opacity: q, transform: `translateX(${(1 - q) * 390}px)`, boxShadow: '-20px 0 40px rgba(0,0,0,.5)' });
      else { set(prodScroll, { transform: `translateY(${-sc}px)` }); set(prodFull, {}); set(L.prodHeader, {}); set(L.prodNav, {}); }
    }
    if (t >= s2 + 6.3) set(L.details, { opacity: P(t, s2 + 6.3, s2 + 6.4) });
    if (t >= s2 + 8.6 && t < s2 + 9.45) flyAnim(fly2, t, s2 + 8.6, s2 + 9.4, [16, 676, 358, 48], [195, 805], 0.9);
    if (t >= s2 + 9.35) set(L.added, { opacity: P(t, s2 + 9.35, s2 + 9.5) });
  }
  burstAt(t, s2 + 9.35, 195, 805);
  if (t >= s2 + 12.1 && t < s3 + 2.5) { const q = E.out(P(t, s2 + 12.1, s2 + 12.55)); set(L.cart, { transform: `translateX(${(1 - q) * 390}px)`, boxShadow: '-20px 0 40px rgba(0,0,0,.5)' }); }

  // S3 checkout
  if (t >= s3 + 2.05 && t < s3 + 10.3) {
    const q = E.out(P(t, s3 + 2.05, s3 + 2.45));
    const sc = kf(t, [[s3 + 4.5, 0], [s3 + 4.75, 360], [s3 + 6.6, 360], [s3 + 7.3, 1227]]);
    curScroll = sc;
    set(chkScroll, { transform: `translate(${(1 - q) * 390}px, ${-sc}px)`, boxShadow: '-20px 0 40px rgba(0,0,0,.5)' }); set(chkEmpty, {});
    for (const f of FIELDS) {
      const a = s3 + f.t0, b = s3 + f.t1;
      if (t < a) continue;
      const pr = P(t, a, b), n = Math.max(1, Math.ceil(pr * f.n));
      const rev = 15 + (n / f.n) * (f.tw + 2);
      set(f.lay, {});
      if (f.k !== 'region' && pr < 1) set(f.blank, { left: rev + 'px' });
      if (t < b + 0.25 && f.k !== 'region') { set(f.focus, { opacity: P(t, a - 0.12, a) }); caretOn(f.r.x + 2 + rev, f.r.y + 17 - sc, t); }
      if (f.k === 'region' && t < a + 0.4) set(f.focus, { opacity: 1 - P(t, a + 0.1, a + 0.4) });
    }
  }
  if (t >= s3 + 8.3 && t < s3 + 10.6) {
    const a = s3 + 8.3, o = P(t, a, a + 0.3) * (1 - P(t, a + 2.0, a + 2.3)); set(pay, { opacity: o });
    const qi = E.out(P(t, a, a + 0.5)), pulse = 1 + 0.08 * Math.sin(((t - a) / 1.6) * Math.PI * 2) ** 2;
    payP.lock.style.transform = `scale(${(0.8 + 0.2 * qi) * pulse})`;
    payP.rings.forEach((r, i) => { const f = ((t - a) / 1.8 + i * 0.5) % 1; r.style.transform = `scale(${1 + f * 0.8})`; r.style.opacity = 0.6 * (1 - f); });
    payP.t1.style.opacity = qi; payP.pill.style.opacity = qi; payP.foot.style.opacity = qi;
    payP.steps.forEach((s, i) => { const q = E.out(P(t, a + 0.3 + i * 0.4, a + 0.7 + i * 0.4)); s.style.opacity = q; s.style.transform = `translateX(${(1 - q) * -16}px)`; s.querySelector('i').style.transform = `scale(${E.back(P(t, a + 0.7 + i * 0.4, a + 0.95 + i * 0.4))})`; });
  }
  const onPs = t >= s3 + 10.3 && t < s3 + 15.1;
  statusEl.style.background = onPs ? '#f6f6f6' : '#0f0f0f'; statusEl.style.color = onPs ? '#111' : '#fff'; statusEl.querySelector('.r').style.filter = onPs ? 'invert(1)' : 'none';
  caret.style.background = '#E6CB8F'; caret.style.height = '20px';
  if (t >= s3 + 10.2 && t < s3 + 15.4) {
    const fo = 1;
    set(L.ps1, { opacity: P(t, s3 + 10.2, s3 + 10.4) });
    if (t >= s3 + 12.1) set(L.ps2, { opacity: P(t, s3 + 12.1, s3 + 12.3) });
    if (t >= s3 + 12.65) {
      const n = Math.ceil(P(t, s3 + 12.65, s3 + 13.25) * 12);
      set(psNum, { opacity: fo }); psNum.textContent = '024 123 4567'.slice(0, n);
      if (t < s3 + 13.35) { caretOn(67 + n * 8.6, 299, t); caret.style.background = '#2b2b2b'; }
    }
    if (t >= s3 + 13.5) set(psProv, { opacity: P(t, s3 + 13.5, s3 + 13.6) * fo });
  }
  if (t >= s3 + 15.0 && t < s4 + 0.8) {
    const a = s3 + 15.0; set(ok, { opacity: P(t, a, a + 0.3) * (1 - P(t, s4 + 0.4, s4 + 0.75)) });
    okP.circ.style.strokeDashoffset = 276.5 * (1 - E.io(P(t, a + 0.1, a + 0.6))); okP.tick.style.strokeDashoffset = 60 * (1 - E.out(P(t, a + 0.45, a + 0.75)));
    [okP.o1, okP.o2, okP.o3].forEach((e, i) => { const q = E.out(P(t, a + 0.4 + i * 0.18, a + 0.85 + i * 0.18)); e.style.opacity = q; e.style.marginTop = (1 - q) * 12 + 'px'; });
    okP.o3.style.transform = 'translateX(-50%)';
    const cg = okP.conf.getContext('2d'); cg.clearRect(0, 0, 390, 844); const ct = t - a - 0.35;
    if (ct > 0 && ct < 2.4) for (const c of CONF) { cg.save(); cg.translate(c.x + c.vx * ct * 0.6, 240 + c.vy * ct + 420 * ct * ct); cg.rotate(c.rot + c.vr * ct); cg.globalAlpha = clamp(1.8 - ct * 0.8); cg.fillStyle = c.c; cg.fillRect(-c.w / 2, -c.h / 2, c.w, c.h); cg.restore(); }
  }

  // S4 track
  if (t >= s4 + 0.4 && t < s5 + 0.85) {
    const fo = 1 - P(t, s5 + 0.4, s5 + 0.8);
    set(L.track, { opacity: P(t, s4 + 0.4, s4 + 0.75) });
    TYPE_TXT.forEach((txt, i) => {
      const a = i ? s4 + 3.2 : s4 + 2.15, b = i ? s4 + 3.75 : s4 + 2.8; if (t < a) return;
      const n = Math.ceil(P(t, a, b) * txt.length); set(typed[i], { opacity: fo }); typed[i].textContent = txt.slice(0, n);
      if (t < b + 0.3) caretOn(TR[i].x + 16 + n * (i ? 8.1 : 8.8), TR[i].y + 19, t);
    });
    if (t >= s4 + 4.3) {
      const q = E.out5(P(t, s4 + 4.3, s4 + 4.8)); set(trk, { opacity: q * fo, transform: `translateY(${(1 - q) * 50}px) scale(${0.96 + 0.04 * q})` });
      trkBars.forEach((b, i) => { b.style.width = (i < 3 ? E.io(P(t, s4 + 4.75 + i * 0.32, s4 + 5.05 + i * 0.32)) : 0) * 100 + '%'; });
      trkLabels.forEach((l, i) => { const on = i < 3 && t > s4 + 5.0 + i * 0.32; l.style.color = on ? '#F9F9F9' : 'rgba(249,249,249,.5)'; l.style.fontWeight = on ? 500 : 400; });
    }
  }
  // S5 home, install, theme
  if (t >= s5 + 0.4) {
    set(L.home2, { opacity: P(t, s5 + 0.4, s5 + 0.8) });
    if (t >= s5 + 5.15 && t < s5 + 6.4) { const q = E.out5(P(t, s5 + 5.15, s5 + 5.6)); set(L.banner, { transform: `translateY(${(1 - q) * 130}px)`, opacity: 1 - P(t, s5 + 6.1, s5 + 6.35) }); }
    if (t >= s5 + 6.05 && t < s5 + 8.7) { const q = E.out(P(t, s5 + 6.05, s5 + 6.4)); set(L.install, { opacity: q * (1 - P(t, s5 + 8.35, s5 + 8.65)), transform: `scale(${0.97 + 0.03 * q})` }); }
    const r = E.io(P(t, s5 + 9.85, s5 + 10.7)) * 1000;
    if (r > 0) set(L.light, { clipPath: `circle(${r}px at 364px 32px)` });
  }
}
function renderIntro(t) {
  if (t > s1 + 0.6) return;
  const qi = E.out(P(t, 0.3, 2.2)), qo = E.in(P(t, 4.5, 5.5));
  set(logo, { opacity: qi * (1 - qo), transform: `scale(${lerp(1.12, 1, qi) + qo * 0.25})`, filter: `blur(${(1 - qi) * 14 + qo * 10}px)` });
  shine.style.backgroundPosition = `${lerp(130, -30, E.io(P(t, 1.5, 2.9)))}% 0`;
  const qt = E.out(P(t, 2.6, 3.4)); set(tagline, { opacity: qt * (1 - P(t, 4.4, 5.0)), transform: `translateY(${(1 - qt) * 16}px)` });
}
function renderOutro(t) {
  const a = T.out; if (t < a + 0.4) return;
  const qi = E.out(P(t, a + 0.5, a + 1.7));
  set(logo, { opacity: qi, transform: `translateY(-100px) scale(${lerp(0.95, 0.88, qi)})`, filter: `blur(${(1 - qi) * 12}px)` });
  shine.style.backgroundPosition = `${lerp(130, -30, E.io(P(t, a + 1.5, a + 2.6)))}% 0`;
  set(outPills, { opacity: 1 });
  outPillEls.forEach((p, i) => { const q = E.back(P(t, a + 1.7 + i * 0.15, a + 2.2 + i * 0.15)); p.style.opacity = clamp(q); p.style.transform = `translateY(${(1 - q) * 30}px) scale(${0.9 + 0.1 * q})`; });
  const qc = E.back(P(t, a + 2.7, a + 3.2)); set(cta, { opacity: clamp(qc), transform: `translateX(-50%) scale(${0.85 + 0.15 * qc})` });
  ctaSh.style.left = lerp(-180, 760, E.io(P(t, a + 3.4, a + 4.2))) + 'px';
}
function renderProgress(t) {
  const o = Math.min(P(t, s1 + 1.2, s1 + 1.7), 1 - P(t, T.out, T.out + 0.5)); if (o <= 0) return;
  set(prog, { opacity: o * 0.9 }); progFill.style.width = clamp((t - s1) / (T.out - s1)) * 100 + '%';
  progDots.forEach((d, i) => { d.style.background = t >= CHAPS[i].t ? '#E6CB8F' : '#2a2a2a'; });
}

window.renderAt = async function (t) {
  used = new Set();
  drawBg(t); renderIntro(t); renderPhone(t);
  for (const c of CHAPS) renderChapter(c, t);
  renderPopups(t); renderTouch(t); renderOutro(t); renderProgress(t);
  set(fade, { opacity: Math.max(1 - P(t, 0, 0.6), P(t, DURATION - 0.9, DURATION)) });
  for (const e of managed) if (!used.has(e)) e.style.display = 'none';
  await Promise.all(imgs.filter((i) => i.getClientRects().length > 0).map((i) => i.decode().catch(() => {})));
};

// Sound-effect cues for the soundtrack generator
window.SFX = (() => {
  const L = [['whoosh', 0.25, 1.2, 0.45, 200, 2500], ['sparkle', 1.5, 1.4, 0.8]];
  CHAPS.forEach((c, i) => { if (i) L.push(['whoosh', c.t - 0.3, 0.8, 0.9]); L.push(['whoosh', c.t + 1.15, 0.6, 0.35, 600, 3000]); });
  POPS.forEach((p) => L.push(['pop', p.t0 + 0.12, 0.8]));
  TAPS.forEach(([k]) => { L.push(['click', k, 0.7]); L.push(['pop', k + 0.02, 0.35, 380]); });
  const typing = (a, b, n) => { for (let i = 0; i < n; i++) L.push(['tick', a + ((i + 0.3) / n) * (b - a)]); };
  typing(s1 + 4.9, s1 + 5.5, 7);
  FIELDS.forEach((f) => { if (f.k !== 'region') typing(s3 + f.t0, s3 + f.t1, f.n); });
  typing(s4 + 2.15, s4 + 2.8, 12); typing(s4 + 3.2, s4 + 3.75, 12);
  L.push(['whoosh', s1 + 5.5, 0.35, 0.3, 1500, 5000], ['whoosh', s1 + 8.05, 0.9, 0.3, 200, 1200], ['whoosh', s2 + 0.2, 1.3, 0.3, 200, 1400]);
  L.push(['whoosh', s2 + 3.4, 0.8, 0.5, 800, 5000], ['ding', s2 + 4.15], ['whoosh', s2 + 4.85, 0.5, 0.4, 2500, 600], ['whoosh', s2 + 5.5, 0.8, 0.25, 200, 1200]);
  L.push(['whoosh', s2 + 8.6, 0.75, 0.5, 800, 5000], ['ding', s2 + 9.35], ['pop', s2 + 9.4, 0.5, 660], ['whoosh', s2 + 12.05, 0.5, 0.4, 2500, 600]);
  L.push(['whoosh', s3 + 2.0, 0.5, 0.4, 2500, 600], ['whoosh', s3 + 4.5, 0.4, 0.2, 200, 1000], ['whoosh', s3 + 6.6, 0.7, 0.25, 200, 1200], ['whoosh', s3 + 8.25, 0.7, 0.35, 200, 1500]);
  [0, 1, 2].forEach((i) => L.push(['bell', s3 + 9.0 + i * 0.4, [81, 84, 88][i], 0.6]));
  L.push(['whoosh', s3 + 10.15, 0.6, 0.4, 2500, 500], ['whoosh', s3 + 12.05, 0.4, 0.3, 900, 4000], ['whoosh', s3 + 14.9, 0.6, 0.4, 500, 3000]);
  typing(s3 + 12.65, s3 + 13.25, 12);
  L.push(['chime', s3 + 15.45], ['sparkle', s3 + 15.4, 1.6, 1], ['whoosh', s4 + 4.25, 0.55, 0.4]);
  [0, 1, 2].forEach((i) => L.push(['pop', s4 + 5.0 + i * 0.32, 0.45, 700 + i * 120]));
  L.push(['whoosh', s5 + 0.4, 0.5, 0.25], ['pop', s5 + 5.2, 0.6, 440], ['whoosh', s5 + 6.0, 0.45, 0.35, 1200, 4000], ['whoosh', s5 + 8.3, 0.45, 0.3, 4000, 1200]);
  L.push(['whoosh', s5 + 9.8, 0.9, 0.55, 300, 6000], ['sparkle', s5 + 10.1, 0.6, 0.5], ['whoosh', T.out - 0.05, 1.0, 0.6, 3500, 300], ['sparkle', T.out + 1.5, 1.1, 0.8]);
  [0, 1, 2, 3].forEach((i) => L.push(['pop', T.out + 1.75 + i * 0.15, 0.6, 520 + i * 70]));
  L.push(['pop', T.out + 2.75, 0.8, 440], ['sparkle', T.out + 3.4, 0.8, 0.7]);
  return L;
})();

window.ready = (async () => {
  await document.fonts.load('600 40px Playfair'); await document.fonts.load('italic 700 40px Playfair'); await document.fonts.load('400 20px Inter'); await document.fonts.load('600 20px Inter');
  await Promise.all(imgs.map((i) => i.decode().catch(() => console.log('decode fail', i.src))));
  return { fps: FPS, duration: DURATION, frames: Math.round(DURATION * FPS) };
})();
