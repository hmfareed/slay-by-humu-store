// Places ONE guest order through the local store (mobile layout) and captures Paystack's hosted
// checkout page for it, on mobile and desktop. No payment details are entered; nothing is paid.
import { launch, sleep } from './cdp.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';

const BASE = 'http://localhost:3000';
const OUT = 'pshots'; mkdirSync(OUT, { recursive: true });
const UA_M = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const UA_D = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
const HERO = '6a908d5f0a8a9b251744d5b0', SECOND = '6a5c4420c282d89c57e40dc8';
const meta = {};
const textOf = (p) => p.eval(`document.body ? document.body.innerText.slice(0, 1500) : ''`);
const clickText = (p, sel, re) => p.eval(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find(e => ${re}.test(e.textContent) && e.getBoundingClientRect().width > 0); if (e) e.click(); return !!e; })()`);

const b = await launch({ profile: './chrome-profile-paystack', port: 9337 });
try {
  const p = await (await b.newPage()).init();
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('theme','dark'); localStorage.setItem('slay_pwa_banner_dismissed', String(Date.now()+1e10)); } catch(e){}` });
  await p.viewport(390, 844, 3, true, UA_M);
  await p.goto(BASE + '/', 1500);
  await p.waitFor(`document.querySelector('a[href="/products/${SECOND}"]')`, 180000);
  await p.eval(`document.querySelector('a[href="/products/${SECOND}"] button[aria-label^="Add"]').click()`); await sleep(1200);
  await p.eval(`document.querySelector('a[href="/products/${HERO}"]').click()`);
  await p.waitFor(`document.querySelector('h1') && /jerry/i.test(document.querySelector('h1').textContent)`, 180000); await sleep(1500);
  console.log('add hero:', await clickText(p, 'button', '/add to bag/i')); await sleep(1500);
  await p.eval(`document.querySelector('nav.fixed a[href="/cart"]').click()`);
  await p.waitFor(`location.pathname === '/cart' && /checkout/i.test(document.body.innerText)`, 60000); await sleep(1500);
  console.log('cart items text:', (await textOf(p)).replace(/\s+/g, ' ').slice(0, 200));
  await clickText(p, 'a,button', '/proceed to checkout/i');
  await p.waitFor(`document.getElementById('checkout-name')`, 60000); await sleep(1500);
  const fill = async (id, val) => { await p.eval(`document.getElementById('${id}').focus()`); await p.type(val); await sleep(120); };
  await fill('checkout-name', 'Ama Mensah'); await fill('checkout-phone', '024 123 4567'); await fill('checkout-email', 'ama@example.com');
  await p.eval(`(() => { const s = document.getElementById('checkout-region'); const o = [...s.options].find(o => /greater accra/i.test(o.text)) || s.options[1]; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, o.value); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await fill('checkout-city', 'Accra'); await fill('checkout-address', '12 Oxford St, Osu');
  await p.eval('document.activeElement.blur()'); await sleep(500);
  console.log('pay clicked:', await clickText(p, 'button', '/proceed to payment/i'));
  // the site's own "Preparing your payment" screen
  await sleep(900); await p.shot(`${OUT}/m-preparing.png`);
  await p.waitFor(`location.hostname.includes('paystack')`, 240000);
  meta.url = await p.eval('location.href');
  console.log('paystack url:', meta.url);
  // wait for Paystack's app to render (slow network)
  await p.waitFor(`document.readyState === 'complete' && document.body && document.body.innerText.length > 80`, 300000);
  await sleep(6000);
  await p.shot(`${OUT}/m-paystack.png`);
  meta.mText = await textOf(p);
  console.log('--- mobile paystack text ---\n' + meta.mText.slice(0, 700));

  const d = await (await b.newPage()).init();
  await d.send('Emulation.setUserAgentOverride', { userAgent: UA_D });
  await d.viewport(1440, 900, 2);
  await d.goto(meta.url, 3000);
  await d.waitFor(`document.readyState === 'complete' && document.body && document.body.innerText.length > 80`, 300000);
  await sleep(6000);
  await d.shot(`${OUT}/d-paystack.png`);
  meta.dText = await textOf(d);
  console.log('--- desktop paystack text ---\n' + meta.dText.slice(0, 700));
} finally {
  writeFileSync(`${OUT}/meta.json`, JSON.stringify(meta, null, 2));
  await b.close();
}
