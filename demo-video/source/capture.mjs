// Captures real screenshots of the running store (localhost:3000) plus element positions.
import { launch, sleep } from './cdp.mjs';
import { writeFileSync, existsSync, readFileSync } from 'node:fs';

const BASE = 'http://localhost:3000';
const OUT = 'shots';
const only = process.argv[2]; // optional: run a single stage
const meta = existsSync(`${OUT}/meta.json`) ? JSON.parse(readFileSync(`${OUT}/meta.json`, 'utf8')) : {};
const save = () => writeFileSync(`${OUT}/meta.json`, JSON.stringify(meta, null, 2));

const HIDE_CSS = `nextjs-portal{display:none!important}`;
const READY = `document.readyState==='complete' && !document.querySelector('.animate-spin, .animate-pulse') &&
  [...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&r.width>0}).every(i=>i.complete&&i.naturalWidth>0)`;

async function prep(p, { theme = 'dark', banner = false } = {}) {
  // Runs before any page script on every navigation
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    try { localStorage.setItem('theme', ${JSON.stringify(theme)});
      ${banner ? `localStorage.removeItem('slay_pwa_banner_dismissed');` : `localStorage.setItem('slay_pwa_banner_dismissed', String(Date.now()+1e10));`} } catch(e){}
    document.addEventListener('DOMContentLoaded', () => { const s=document.createElement('style'); s.textContent=${JSON.stringify(HIDE_CSS)}; document.head.appendChild(s); });
  ` });
}

async function settle(p, extra = 1200, need) {
  if (need) await p.waitFor(`document.querySelector(${JSON.stringify(need)})`, 180000);
  await p.waitFor(READY, 180000);
  await sleep(extra);
}

// Bounding rects (CSS px, relative to viewport) for the given selectors / text matches
async function rects(p, spec) {
  return p.eval(`(() => {
    const spec = ${JSON.stringify(spec)}; const out = {};
    for (const [k, q] of Object.entries(spec)) {
      let el = null;
      if (q.text) el = [...document.querySelectorAll(q.sel || '*')].find(e => e.children.length <= (q.kids ?? 0) && e.textContent.trim().toLowerCase().includes(q.text.toLowerCase()) && e.getBoundingClientRect().width > 0);
      else el = [...document.querySelectorAll(q.sel)].find(e => e.getBoundingClientRect().width > 0);
      if (el) { const r = el.getBoundingClientRect(); out[k] = { x: r.x, y: r.y + scrollY, w: r.width, h: r.height }; }
    }
    return out;
  })()`);
}

async function scrollThrough(p) {
  const h = await p.eval('document.documentElement.scrollHeight');
  for (let y = 0; y < h; y += 500) { await p.eval(`scrollTo(0, ${y})`); await sleep(350); }
  await p.waitFor(`[...document.images].every(i=>i.complete)`, 180000);
  await p.eval('scrollTo(0,0)'); await sleep(800);
}

const b = await launch({ profile: './chrome-profile' });
const stage = (name) => !only || only === name;
try {
  const products = await (await fetch(`${BASE}/api/products`)).json();
  const real = products.filter((x) => x.images?.[0]?.startsWith('http'));
  const hero = products.find((x) => x._id === '6a908d5f0a8a9b251744d5b0'); // Jerry curls
  const second = products.find((x) => x._id === '6a5c4420c282d89c57e40dc8'); // Bouncy black full frontal
  const heroIdx = real.findIndex((x) => x._id === hero._id);
  meta.product = { id: hero._id, name: hero.name, price: hero.price, image: hero.images[0], count: real.length };
  meta.second = { id: second._id, name: second.name, price: second.price, image: second.images[0] };
  console.log('featured product:', hero.name, 'slide', heroIdx + 1, 'of', real.length);

  const W = 1440, H = 900, DPR = 2;
  const center = (r) => [r.x + r.w / 2, r.y - (r.scrollY ?? 0) + r.h / 2];
  const viewRect = (sel) => p_ => p_.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  const move = (p, x, y) => p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });

  if (stage('desktop')) {
    const p = await (await b.newPage()).init();
    await prep(p, { theme: 'dark' });
    await p.viewport(W, H, DPR);

    console.log('home');
    await p.goto(BASE + '/', 2000); await settle(p, 1500, '[aria-label="Next slide"]');
    await p.eval(`document.querySelector('[aria-label="Go to slide ${heroIdx + 1}"]')?.click()`);
    await move(p, 900, 400); // hover the hero: pauses auto-rotation
    await sleep(1500); await settle(p, 1500);
    await p.shot(`${OUT}/d-home.png`);
    meta.home = await rects(p, {
      cart: { sel: '[aria-label="Cart"]' }, searchBar: { sel: 'header input' },
      next: { sel: '[aria-label="Next slide"]' }, menu: { sel: '[aria-label="Open menu"]' },
      theme: { sel: 'header button[aria-label*="theme" i], header button[aria-label*="mode" i]' },
      shopNow: { text: 'Shop Now', sel: 'a,button', kids: 3 },
      account: { sel: '[aria-label="Account"]' },
    });

    console.log('search');
    await p.eval(`document.querySelector('header input')?.focus()`);
    await p.type('frontal'); await sleep(3500); await settle(p, 1000);
    await p.shot(`${OUT}/d-search.png`);
    meta.search = await rects(p, { input: { sel: 'header input' } });
    meta.search.dropdown = await p.eval(`(() => { const i = document.querySelector('header input'); let el = i; for (let k = 0; k < 6 && el; k++) { el = el.parentElement; const d = [...el.querySelectorAll('div')].find(d => d.getBoundingClientRect().top > i.getBoundingClientRect().bottom + 2 && d.getBoundingClientRect().height > 80); if (d) { const r = d.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; } } return null; })()`);
    await p.eval(`(() => { const i = document.querySelector('header input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, ''); i.dispatchEvent(new Event('input', { bubbles: true })); i.blur(); })()`);
    await move(p, 900, 400); await sleep(800);

    console.log('full home');
    await scrollThrough(p);
    await p.eval(`(() => { const s = document.createElement('style'); s.id = 'fullfix'; s.textContent = 'header{position:relative!important}'; document.head.appendChild(s); })()`);
    await sleep(500);
    const hh = await p.eval('document.documentElement.scrollHeight');
    meta.homeFull = { h: hh, ...(await rects(p, {
      categories: { text: 'Shop by Category', sel: 'h2' },
      straight: { text: 'Straight Collection', sel: 'h2,h3' },
      curly: { text: 'Curly Collection', sel: 'h2,h3' },
      footer: { sel: 'footer' },
    })) };
    await p.shot(`${OUT}/d-home-full.jpg`, { format: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: W, height: hh } });
    await p.eval(`document.getElementById('fullfix').remove()`);

    console.log('hover + add from card');
    await p.eval(`document.querySelector('a[href="/products/${second._id}"]').scrollIntoView({ block: 'center' })`); await sleep(1200);
    const card = await viewRect(`a[href="/products/${second._id}"] img`)(p);
    await move(p, card.x + card.w / 2, card.y + card.h / 2); await sleep(900);
    await p.shot(`${OUT}/d-card-hover.png`);
    const add = await viewRect(`a[href="/products/${second._id}"] button`)(p);
    meta.cardHover = { card, add, cart: await viewRect('[aria-label="Cart"]')(p) };
    await p.click(add.x + add.w / 2, add.y + add.h / 2);
    await sleep(300); await p.shot(`${OUT}/d-fly-1.png`);
    await sleep(250); await p.shot(`${OUT}/d-fly-2.png`);
    await sleep(1500); await p.shot(`${OUT}/d-card-added.png`);

    console.log('product detail (client-side navigation)');
    await p.eval(`document.querySelector('a[href="/products/${hero._id}"]').click()`);
    await sleep(1500); await settle(p, 2500, 'h1');
    await move(p, 5, 5); await p.eval('scrollTo(0,0)'); await sleep(1500);
    await p.shot(`${OUT}/d-product.png`);
    meta.pdp = await rects(p, {
      add: { text: 'Add to', sel: 'button', kids: 3 }, cart: { sel: '[aria-label="Cart"]' },
      title: { sel: 'h1' }, image: { sel: `img[alt="${hero.name}"]` }, loupe: { text: 'inspect', sel: 'span,div,p', kids: 2 },
      badge: { text: 'human hair', sel: 'span,div', kids: 0 },
      texture: { text: 'Texture', sel: 'span,p,dt,div', kids: 0 }, styling: { text: 'Takes heat', sel: 'span,p,dd,div', kids: 0 },
    });
    // Hover the main image to show the lace loupe
    if (meta.pdp.image) {
      const im = meta.pdp.image;
      await move(p, im.x + im.w * 0.68, im.y + im.h * 0.55); await sleep(1500);
      await p.shot(`${OUT}/d-product-loupe.png`);
      await move(p, 5, 5); await sleep(600);
    }

    console.log('add to bag');
    const a = meta.pdp.add;
    await p.click(a.x + a.w / 2, a.y + a.h / 2);
    await sleep(2500);
    await p.shot(`${OUT}/d-product-added.png`);
    await p.eval(`window.dispatchEvent(new Event('open-mini-cart'))`);
    await sleep(1500); await settle(p, 800);
    await p.shot(`${OUT}/d-cart.png`);
    meta.cart = await rects(p, {
      checkout: { text: 'Proceed to Checkout', sel: 'button,a', kids: 3 },
      plus: { sel: '[aria-label="Increase quantity"]' }, remove: { sel: '[aria-label^="Remove"]' },
      subtotal: { text: 'Subtotal', sel: 'span,p,div', kids: 0 },
    });
    meta.cart.items = await p.eval(`[...document.querySelectorAll('img')].filter(i => { const r = i.getBoundingClientRect(); return r.x > 990 && r.width > 40; }).map(i => { const r = i.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, alt: i.alt }; })`);

    console.log('checkout');
    await p.click(...center(meta.cart.checkout));
    await sleep(2000); await settle(p, 1500, '#checkout-name');
    const fill = async (id, val) => {
      await p.eval(`document.getElementById(${JSON.stringify(id)})?.focus()`);
      await p.type(val); await sleep(150);
    };
    await p.shot(`${OUT}/d-checkout-empty.png`);
    await fill('checkout-name', 'Ama Mensah');
    await fill('checkout-phone', '024 123 4567');
    await fill('checkout-email', 'ama@example.com');
    await p.eval(`(() => { const s = document.getElementById('checkout-region'); if (!s) return; const o = [...s.options].find(o => /greater accra/i.test(o.text)) || s.options[1]; const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; setter.call(s, o.value); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await fill('checkout-city', 'Accra');
    await fill('checkout-address', '12 Oxford St, Osu');
    await p.eval('document.activeElement.blur(); scrollTo(0,0)'); await sleep(800);
    await p.shot(`${OUT}/d-checkout.png`);
    const ch = await p.eval('document.documentElement.scrollHeight');
    await p.shot(`${OUT}/d-checkout-full.jpg`, { format: 'jpeg', quality: 92, clip: { x: 0, y: 0, width: W, height: ch } });
    meta.checkout = { h: ch, ...(await rects(p, {
      name: { sel: '#checkout-name' }, phone: { sel: '#checkout-phone' }, region: { sel: '#checkout-region' },
      address: { sel: '#checkout-address' }, email: { sel: '#checkout-email' }, city: { sel: '#checkout-city' },
      pay: { text: 'Proceed to payment', sel: 'button', kids: 4 },
      summary: { text: 'Order Summary', sel: 'h2,h3' }, total: { text: 'Total', sel: 'span,p,dt', kids: 0 },
      guest: { text: 'Checking out as a guest', sel: 'div,p', kids: 4 }, login: { text: 'Log in', sel: 'a,button', kids: 0 },
      fee: { text: 'Processing Fee', sel: 'span,p,dt,div', kids: 2 },
    })) };

    console.log('products');
    await p.goto(BASE + '/products', 2000); await settle(p, 2000, 'a[href^="/products/6"]');
    await p.shot(`${OUT}/d-products.png`);
    meta.products = await rects(p, { title: { text: 'Collection', sel: 'h1,h2' }, filters: { text: 'Filters', sel: 'button', kids: 3 } });

    console.log('track order');
    await p.goto(BASE + '/track-order', 2000); await settle(p, 1200, 'h1');
    await p.shot(`${OUT}/d-track.png`);
    meta.track = await rects(p, { form: { sel: 'form' }, h1: { sel: 'h1' }, order: { sel: 'form input' }, contact: { sel: 'form input:nth-of-type(1)' }, button: { sel: 'form button[type="submit"], form button' } });
    meta.track.inputs = await p.eval(`[...document.querySelectorAll('form input')].map(i => { const r = i.getBoundingClientRect(); const cs = getComputedStyle(i); return { x: r.x, y: r.y, w: r.width, h: r.height, font: cs.fontSize, family: cs.fontFamily, pad: cs.paddingLeft, bg: cs.backgroundColor, color: cs.color, ls: cs.letterSpacing, tt: cs.textTransform }; })`);

    save();
  }

  if (stage('light')) {
    const p = await (await b.newPage()).init();
    await prep(p, { theme: 'light' });
    await p.viewport(W, H, DPR);
    await p.goto(BASE + '/', 2000); await settle(p, 2500, '[aria-label="Next slide"]');
    await p.eval(`document.querySelector('[aria-label="Go to slide ${heroIdx + 1}"]')?.click()`); await move(p, 200, 400); await sleep(1500); await settle(p, 1500);
    await p.shot(`${OUT}/d-home-light.png`);
    save();
  }

  if (stage('mobile')) {
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    const MW = 390, MH = 844, MDPR = 3;
    const p = await (await b.newPage()).init();
    await prep(p, { theme: 'dark', banner: true });
    await p.viewport(MW, MH, MDPR, true, ua);
    await p.goto(BASE + '/', 2000); await settle(p, 3500, 'a[href^="/products/"]');
    await p.shot(`${OUT}/m-home-banner.png`);
    meta.mHome = await rects(p, { banner: { text: 'Install', sel: 'div', kids: 6 }, bottomNav: { sel: 'nav' } });
    // Open the install instructions modal via the banner's button, if present
    const opened = await p.eval(`(() => { const b = [...document.querySelectorAll('button')].find(b => /install|add to home|how/i.test(b.textContent)); if (b) { b.click(); return b.textContent.trim(); } return null; })()`);
    console.log('install button:', opened);
    await sleep(1500);
    await p.shot(`${OUT}/m-install.png`);
    // Clean shots without the banner, in a fresh tab
    await p.send('Page.close').catch(() => {});
    const q = await (await b.newPage()).init();
    await prep(q, { theme: 'dark', banner: false });
    await q.viewport(MW, MH, MDPR, true, ua);
    { const p = q;
    await p.goto(BASE + '/', 2000); await settle(p, 2500, 'a[href^="/products/"]');
    await p.eval(`document.querySelector('[aria-label="Go to slide ${heroIdx + 1}"]')?.click()`); await sleep(1500); await settle(p, 1500);
    await p.shot(`${OUT}/m-home.png`);
    await p.goto(`${BASE}/products/${hero._id}`, 2000); await settle(p, 2500, 'h1');
    await p.shot(`${OUT}/m-product.png`);
    await p.goto(BASE + '/products', 2000); await settle(p, 2500, 'a[href^="/products/6"]');
    await p.shot(`${OUT}/m-products.png`);
    }
    save();
  }
} finally {
  save();
  await b.close();
}
