// Mobile (iPhone-sized) captures of the full shopping journey for the vertical video.
import { launch, sleep } from './cdp.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';

const BASE = 'http://localhost:3000';
const OUT = 'mshots';
mkdirSync(OUT, { recursive: true });
const meta = {};
const save = () => writeFileSync(`${OUT}/meta.json`, JSON.stringify(meta, null, 2));
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const MW = 390, MH = 844, DPR = 3;
const HERO = '6a908d5f0a8a9b251744d5b0', SECOND = '6a5c4420c282d89c57e40dc8';
const READY = `document.readyState==='complete' && !document.querySelector('.animate-spin, .animate-pulse') &&
  [...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&r.width>0}).every(i=>i.complete&&i.naturalWidth>0)`;

async function prep(p, theme) {
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    try { localStorage.setItem('theme', ${JSON.stringify(theme)}); localStorage.setItem('slay_pwa_banner_dismissed', String(Date.now()+1e10)); } catch(e){}
    document.addEventListener('DOMContentLoaded', () => { const s=document.createElement('style'); s.textContent='nextjs-portal{display:none!important}'; document.head.appendChild(s); });` });
}
async function settle(p, need, extra = 1200) {
  if (need) await p.waitFor(`document.querySelector(${JSON.stringify(need)})`, 180000);
  await p.waitFor(READY, 180000); await sleep(extra);
}
const rect = (p, sel, text) => p.eval(`(() => {
  let el = ${text ? `[...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.textContent.trim().toLowerCase().includes(${JSON.stringify((text || '').toLowerCase())}) && e.getBoundingClientRect().width > 0)` : `[...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.getBoundingClientRect().width > 0)`};
  if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, sy: scrollY };
})()`);
const tap = async (p, r) => {
  const x = r.x + r.w / 2, y = r.y + r.h / 2;
  for (const type of ['touchStart', 'touchEnd']) await p.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
};
const jsClick = (p, sel) => p.eval(`document.querySelector(${JSON.stringify(sel)}).click()`);
async function scrollThrough(p) {
  const h = await p.eval('document.documentElement.scrollHeight');
  for (let y = 0; y < h; y += 400) { await p.eval(`scrollTo(0, ${y})`); await sleep(300); }
  await p.waitFor(`[...document.images].every(i=>i.complete)`, 180000);
}
// Full-page shot with sticky/fixed chrome neutralised
async function fullShot(p, file, maxH) {
  await p.eval(`(() => { const s = document.createElement('style'); s.id = 'fullfix'; s.textContent = 'header{position:relative!important} nav.fixed, .fixed.bottom-0, .fixed.bottom-16{display:none!important}'; document.head.appendChild(s); })()`);
  await sleep(400);
  const h = Math.min(await p.eval('document.documentElement.scrollHeight'), maxH || 1e9);
  await p.shot(file, { format: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: MW, height: h } });
  await p.eval(`document.getElementById('fullfix').remove()`); await sleep(300);
  return h;
}

const b = await launch({ profile: './chrome-profile-mobile', port: 9336 });
try {
  const products = await (await fetch(`${BASE}/api/products`)).json();
  const real = products.filter((x) => x.images?.[0]?.startsWith('http'));
  const heroIdx = real.findIndex((x) => x._id === HERO);

  const p = await (await b.newPage()).init();
  await prep(p, 'dark');
  await p.viewport(MW, MH, DPR, true, UA);

  console.log('home');
  await p.goto(BASE + '/', 1500); await settle(p, `a[href="/products/${HERO}"]`);
  await jsClick(p, `[aria-label="Go to slide ${heroIdx + 1}"]`); await sleep(1500); await settle(p);
  await p.shot(`${OUT}/home.png`);
  meta.home = { search: await rect(p, '[aria-label="Open search"]'), theme: await rect(p, 'header button[aria-label*="theme" i], header button[aria-label*="mode" i]'),
    shopNow: await rect(p, 'a,button', 'shop now'), nav: await rect(p, 'nav.fixed'), navCart: await rect(p, 'nav.fixed a[href="/cart"]') };

  console.log('search');
  await tap(p, meta.home.search); await sleep(900);
  await p.eval(`document.querySelector('input[placeholder*="earch" i]')?.focus()`);
  await p.type('frontal'); await sleep(3500); await settle(p, null, 800);
  await p.shot(`${OUT}/search.png`);
  meta.search = { input: await rect(p, 'input[placeholder*="earch" i]'), results: await p.eval(`(() => { const i = document.querySelector('input[placeholder*="earch" i]'); const all = [...document.querySelectorAll('div')].filter(d => { const r = d.getBoundingClientRect(); return r.top >= i.getBoundingClientRect().bottom - 2 && r.height > 120 && r.width > 300; }); const d = all.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height)[0]; if (!d) return null; const r = d.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`) };
  await tap(p, await rect(p, '[aria-label="Close search"]')); await sleep(900);
  await p.eval('scrollTo(0,0)'); await sleep(600);
  await p.shot(`${OUT}/home-again.png`);

  console.log('full home');
  await scrollThrough(p); await p.eval('scrollTo(0,0)'); await sleep(600);
  meta.homeFull = { h: await fullShot(p, `${OUT}/home-full.jpg`, 5200) };
  meta.homeFull.cats = await p.eval(`(() => { const h = [...document.querySelectorAll('h2')].find(e => /shop by category/i.test(e.textContent)); const r = h.getBoundingClientRect(); return { y: r.y + scrollY }; })()`);

  console.log('quick add');
  await p.eval(`document.querySelector('a[href="/products/${SECOND}"]').scrollIntoView({ block: 'center' })`); await sleep(1200); await settle(p, null, 600);
  meta.card = { img: await rect(p, `a[href="/products/${SECOND}"] img`), plus: await rect(p, `[aria-label="Add ${products.find((x) => x._id === SECOND).name} to bag"]`), navCart: await rect(p, 'nav.fixed a[href="/cart"]'), scrollY: await p.eval('scrollY') };
  await p.shot(`${OUT}/card.png`);
  await tap(p, meta.card.plus); await sleep(1800);
  await p.shot(`${OUT}/card-added.png`);

  console.log('product');
  await jsClick(p, `a[href="/products/${HERO}"]`); await sleep(1500); await settle(p, 'h1', 2000);
  await p.eval('scrollTo(0,0)'); await sleep(800);
  await p.shot(`${OUT}/product.png`);
  await scrollThrough(p); await p.eval('scrollTo(0,0)'); await sleep(500);
  meta.productFull = { h: await fullShot(p, `${OUT}/product-full.jpg`, 3000) };
  meta.pdp = { add: await rect(p, 'button', 'add to bag'), image: await rect(p, `img[alt="${products.find((x) => x._id === HERO).name}"]`), texture: await rect(p, 'span,p,dt,div', 'texture') , title: await rect(p, 'h1') };
  // scroll so the details + button are in view
  const target = Math.max(0, meta.pdp.add.y + meta.pdp.add.h + 120 - MH);
  await p.eval(`scrollTo(0, ${target})`); await sleep(1200);
  meta.pdpScroll = await p.eval('scrollY');
  meta.pdp.addView = await rect(p, 'button', 'add to bag');
  await p.shot(`${OUT}/product-details.png`);
  await tap(p, meta.pdp.addView); await sleep(2000);
  await p.shot(`${OUT}/product-added.png`);

  console.log('cart page');
  await tap(p, await rect(p, 'nav.fixed a[href="/cart"]')); await sleep(1500); await settle(p, 'main, h1', 1500);
  await p.eval('scrollTo(0,0)'); await sleep(500);
  await p.shot(`${OUT}/cart.png`);
  meta.cart = { checkout: await rect(p, 'a,button', 'checkout'), plus: await rect(p, '[aria-label="Increase quantity"]'), h: await p.eval('document.documentElement.scrollHeight') };
  meta.cartFull = { h: await fullShot(p, `${OUT}/cart-full.jpg`, 2400) };

  console.log('checkout');
  await p.eval(`(() => { const e = [...document.querySelectorAll('a,button')].find(e => /checkout/i.test(e.textContent) && e.getBoundingClientRect().width > 0); e.click(); })()`);
  await sleep(2000); await settle(p, '#checkout-name', 1500);
  await p.eval('scrollTo(0,0)'); await sleep(500);
  meta.checkoutEmpty = { h: await fullShot(p, `${OUT}/checkout-empty-full.jpg`) };
  const fill = async (id, val) => { await p.eval(`document.getElementById(${JSON.stringify(id)})?.focus({ preventScroll: true })`); await p.type(val); await sleep(150); };
  await fill('checkout-name', 'Ama Mensah'); await fill('checkout-phone', '024 123 4567'); await fill('checkout-email', 'ama@example.com');
  await p.eval(`(() => { const s = document.getElementById('checkout-region'); const o = [...s.options].find(o => /greater accra/i.test(o.text)) || s.options[1]; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, o.value); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await fill('checkout-city', 'Accra'); await fill('checkout-address', '12 Oxford St, Osu');
  await p.eval('document.activeElement.blur(); scrollTo(0,0)'); await sleep(800);
  meta.checkout = { h: await fullShot(p, `${OUT}/checkout-full.jpg`) };
  const pageRect = async (sel, text) => { const r = await rect(p, sel, text); return r && { x: r.x, y: r.y + r.sy, w: r.w, h: r.h }; };
  for (const k of ['name', 'phone', 'email', 'region', 'city', 'address']) meta.checkout[k] = await pageRect('#checkout-' + k);
  meta.checkout.guest = await pageRect('div,p', 'checking out as a guest');
  meta.checkout.login = await pageRect('a,button', 'log in');
  meta.checkout.summary = await pageRect('h2,h3', 'order summary');
  meta.checkout.total = await pageRect('span,p,dt,div', 'total');
  meta.checkout.pay = await pageRect('button', 'proceed to payment');
  meta.checkout.texts = await p.eval(`['checkout-name','checkout-phone','checkout-email','checkout-city','checkout-address'].map(id => { const i = document.getElementById(id); const cs = getComputedStyle(i); const c = document.createElement('canvas').getContext('2d'); c.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; return { id, padL: parseFloat(cs.paddingLeft), w: c.measureText(i.value).width }; })`);

  console.log('track');
  await p.goto(BASE + '/track-order', 1500); await settle(p, 'h1', 1200);
  await p.shot(`${OUT}/track.png`);
  meta.track = { inputs: await p.eval(`[...document.querySelectorAll('form input')].map(i => { const r = i.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })`), button: await rect(p, 'form button') };

  console.log('light');
  const q = await (await b.newPage()).init();
  await prep(q, 'light'); await q.viewport(MW, MH, DPR, true, UA);
  await q.goto(BASE + '/', 1500); await settle(q, `a[href="/products/${HERO}"]`);
  await q.eval(`document.querySelector('[aria-label="Go to slide ${heroIdx + 1}"]').click()`); await sleep(1500); await settle(q);
  await q.shot(`${OUT}/home-light.png`);
} finally { save(); await b.close(); }
