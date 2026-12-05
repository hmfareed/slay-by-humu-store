import { launch, sleep } from './cdp.mjs';
import { writeFileSync, readFileSync } from 'node:fs';
const OUT = 'pshots', meta = JSON.parse(readFileSync(`${OUT}/meta.json`, 'utf8'));
const UA_M = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const UA_D = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
const rectOf = (p, re) => p.eval(`(() => { const e = [...document.querySelectorAll('button,a,li,div,span,p,h1,h2,label')].filter(e => ${re}.test(e.textContent.trim()) && e.getBoundingClientRect().width > 0).sort((a, b) => a.textContent.length - b.textContent.length)[0]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
const b = await launch({ profile: './chrome-profile-paystack', port: 9337 });
try {
  const p = await (await b.newPage()).init();
  await p.viewport(390, 844, 3, true, UA_M);
  await p.goto(meta.url, 3000);
  await p.waitFor(`document.body && /Pay with Mobile Money/.test(document.body.innerText)`, 300000); await sleep(4000);
  meta.m = { momo: await rectOf(p, '/^Pay with Mobile Money$/'), card: await rectOf(p, '/^Pay with Card or Apple Pay$/'), secured: await rectOf(p, '/^Secured by/') };
  const r = meta.m.momo;
  for (const type of ['touchStart', 'touchEnd']) await p.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: r.x + r.w / 2, y: r.y + r.h / 2 }] });
  await sleep(6000);
  await p.shot(`${OUT}/m-paystack-momo.png`);
  meta.m.momoText = await p.eval('document.body.innerText.slice(0, 500)');
  meta.m.confirm = await rectOf(p, '/^Confirm$/'); meta.m.number = await p.eval(`(() => { const i = document.querySelector('input'); if (!i) return null; const r = i.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  console.log('mobile momo text:', meta.m.momoText.replace(/\s+/g, ' '));
  const d = await (await b.newPage()).init();
  await d.send('Emulation.setUserAgentOverride', { userAgent: UA_D }); await d.viewport(1440, 900, 2);
  await d.goto(meta.url, 3000);
  await d.waitFor(`document.body && /Choose Provider/.test(document.body.innerText)`, 300000); await sleep(3000);
  meta.d = { momo: await rectOf(d, '/^Mobile Money$/'), card: await rectOf(d, '/^Card$/'), union: await rectOf(d, '/^UnionPay$/'), confirm: await rectOf(d, '/^Confirm$/'), amount: await rectOf(d, '/^Pay GHS/'), secured: await rectOf(d, '/^Secured by/') };
} finally { writeFileSync(`${OUT}/meta.json`, JSON.stringify(meta, null, 2)); await b.close(); }
console.log(JSON.stringify({ m: { ...meta.m, momoText: undefined }, d: meta.d }));
