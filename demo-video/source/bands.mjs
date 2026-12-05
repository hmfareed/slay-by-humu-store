import { readFileSync } from 'node:fs';
const b = readFileSync(process.argv[2]); const n = (b.length - 44) / 4, SR = 48000;
const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = (b.readInt16LE(44 + i * 4) + b.readInt16LE(46 + i * 4)) / 65536;
const lp = (sig, fc) => { const a = Math.exp(-2 * Math.PI * fc / SR), o = new Float32Array(sig.length); let y = 0; for (let i = 0; i < sig.length; i++) { y = (1 - a) * sig[i] + a * y; o[i] = y; } return o; };
const db = (s, a, z) => { let e = 0; for (let i = Math.round(a * SR); i < Math.round(z * SR); i++) e += s[i] * s[i]; return (10 * Math.log10(e / ((z - a) * SR) + 1e-12)).toFixed(1); };
const low = lp(lp(x, 250), 250), upTo4k = lp(lp(x, 4000), 4000);
const mid = upTo4k.map((v, i) => v - low[i]), high = x.map((v, i) => v - upTo4k[i]);
for (const [a, z, name] of [[0, 5.3, 'intro'], [6, 15, 'groove'], [30, 41, 'groove2'], [61, 66, 'outro']])
  console.log(name.padEnd(8), 'total', db(x, a, z), '| low', db(low, a, z), 'mid', db(mid, a, z), 'high', db(high, a, z));
