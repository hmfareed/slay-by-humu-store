// Minimal Chrome DevTools Protocol client: no dependencies (Node 24 global WebSocket/fetch).
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ port = 9333, profile, headless = true } = {}) {
  profile = path.resolve(profile); mkdirSync(profile, { recursive: true });
  const args = [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
    '--disable-extensions', '--mute-audio', '--force-color-profile=srgb',
    '--font-render-hinting=none', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--allow-file-access-from-files',
  ];
  if (headless) args.push('--headless=new');
  args.push('about:blank');
  const proc = spawn(CHROME, args, { stdio: 'ignore' });
  let ver;
  for (let i = 0; i < 300; i++) {
    try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break; } catch { await sleep(200); }
  }
  if (!ver) throw new Error('Chrome did not start');
  const browser = await connect(ver.webSocketDebuggerUrl);
  browser.proc = proc;
  browser.close = async () => { try { await browser.send('Browser.close'); } catch {} proc.kill(); };
  return browser;
}

export function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    const listeners = new Set();
    const api = {
      send(method, params = {}, sessionId) {
        const msg = { id: ++id, method, params };
        if (sessionId) msg.sessionId = sessionId;
        ws.send(JSON.stringify(msg));
        return new Promise((res, rej) => pending.set(msg.id, { res, rej, method }));
      },
      on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      async newPage() {
        const { targetId } = await api.send('Target.createTarget', { url: 'about:blank' });
        const { sessionId } = await api.send('Target.attachToTarget', { targetId, flatten: true });
        return makePage(api, sessionId, targetId);
      },
    };
    ws.onopen = () => resolve(api);
    ws.onerror = (e) => reject(e); ws.onclose = () => { for (const p of pending.values()) p.rej(new Error("socket closed")); pending.clear(); };
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id); pending.delete(msg.id);
        msg.error ? p.rej(new Error(`${p.method}: ${msg.error.message}`)) : p.res(msg.result);
      } else for (const fn of listeners) fn(msg);
    };
  });
}

function makePage(browser, sessionId, targetId) {
  const send = (m, p) => browser.send(m, p, sessionId);
  const page = {
    send, sessionId, targetId,
    async init() {
      await send('Page.enable'); await send('Runtime.enable');
      // Console passthrough for debugging
      browser.on((msg) => {
        if (msg.sessionId !== sessionId) return;
        if (msg.method === 'Runtime.consoleAPICalled') console.log('  [page]', msg.params.args.map((a) => a.value ?? a.description).join(' '));
        if (msg.method === 'Runtime.exceptionThrown') console.log('  [page error]', msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
      });
      return page;
    },
    async viewport(width, height, dpr = 1, mobile = false, ua) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile });
      if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      if (ua) await send('Emulation.setUserAgentOverride', { userAgent: ua });
    },
    async goto(url, settle = 1500) {
      const loaded = new Promise((res) => {
        const off = browser.on((m) => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') { off(); res(); } });
      });
      await send('Page.navigate', { url });
      await Promise.race([loaded, sleep(30000)]);
      await sleep(settle);
    },
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      return r.result.value;
    },
    async waitFor(expr, timeout = 20000) {
      const t0 = Date.now();
      while (Date.now() - t0 < timeout) { if (await page.eval(`!!(${expr})`)) return true; await sleep(200); }
      throw new Error('waitFor timeout: ' + expr);
    },
    async shot(file, opts = {}) {
      const params = { format: opts.format || 'png', captureBeyondViewport: !!opts.clip, fromSurface: true };
      if (params.format === 'jpeg') params.quality = opts.quality ?? 90;
      if (opts.clip) params.clip = { scale: 1, ...opts.clip };
      const { data } = await send('Page.captureScreenshot', params);
      const buf = Buffer.from(data, 'base64');
      if (file) { const fs = await import('node:fs'); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, buf); }
      return buf;
    },
    async click(x, y) {
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
        await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    },
    async type(text) { await send('Input.insertText', { text }); },
  };
  return page;
}
