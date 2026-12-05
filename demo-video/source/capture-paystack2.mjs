// Retry the payment step for the order already created (no new order), then capture Paystack's page.
import { launch, sleep } from './cdp.mjs';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';

const BASE = 'http://localhost:3000', OUT = 'pshots';
const UA_M = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const UA_D = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
const meta = existsSync(`${OUT}/meta.json`) ? JSON.parse(readFileSync(`${OUT}/meta.json`, 'utf8')) : {};
const textOf = (p) => p.eval(`document.body ? document.body.innerText.slice(0, 1500) : ''`);

const b = await launch({ profile: './chrome-profile-paystack', port: 9337 });
try {
  const p = await (await b.newPage()).init();
  await p.viewport(390, 844, 3, true, UA_M);
  if (!meta.url) {
    await p.goto(BASE + '/track-order', 1500);
    const refs = JSON.parse(await p.eval(`localStorage.getItem('sbh_guest_orders') || '[]'`));
    console.log('guest orders in this browser:', refs.map((r) => r.orderNumber));
    if (refs.length !== 1) throw new Error('expected exactly one saved guest order, found ' + refs.length);
    meta.order = { orderId: refs[0].orderId, orderNumber: refs[0].orderNumber };
    let data = null;
    for (let attempt = 1; attempt <= 4 && !data?.authorization_url; attempt++) {
      data = await p.eval(`fetch('/api/payments/initialize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(${JSON.stringify({ orderId: refs[0].orderId, guestToken: refs[0].token })}) }).then(r => r.json())`);
      console.log('initialize attempt', attempt, data.authorization_url ? 'ok' : JSON.stringify(data));
      if (!data.authorization_url) await sleep(5000);
    }
    if (!data?.authorization_url) throw new Error('could not initialise payment');
    meta.url = data.authorization_url; meta.chargedAmount = data.chargedAmount;
    writeFileSync(`${OUT}/meta.json`, JSON.stringify(meta, null, 2));
  }
  console.log('paystack url:', meta.url);
  for (const [name, page, ua, w, h, dpr, mob] of [['m', p, UA_M, 390, 844, 3, true], ['d', null, UA_D, 1440, 900, 2, false]]) {
    const q = page || (await (await b.newPage()).init());
    if (!page) { await q.send('Emulation.setUserAgentOverride', { userAgent: ua }); await q.viewport(w, h, dpr, mob); }
    await q.goto(meta.url, 3000);
    await q.waitFor(`document.readyState === 'complete' && document.body && document.body.innerText.trim().length > 60`, 300000);
    await sleep(8000);
    await q.shot(`${OUT}/${name}-paystack.png`);
    meta[name + 'Text'] = await textOf(q);
    console.log(`--- ${name} paystack text ---\n` + meta[name + 'Text'].slice(0, 600));
  }
} finally {
  writeFileSync(`${OUT}/meta.json`, JSON.stringify(meta, null, 2));
  await b.close();
}
