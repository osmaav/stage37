// SPDX-License-Identifier: GPL-3.0-only
// um banco de teste com 4 samples de pad feitos por conta (sub, impacto, rise e clap), para o roteiro sim/t39.txt:
// node app/tools/banco_teste_samples.js SITE SAIDA.plb [4 nomes, com virgula] [4 nomes dos pads de baixo] ; depois PALCO_BANCO=SAIDA.plb sim/palco.exe sim/t39.txt PASTA
const fs = require('fs'), path = require('path'), R = path.resolve(__dirname, '../..');
const B = require(path.resolve(process.argv[2], 'banco.js'));
const sr = 44100;
let sd = 1, ph = 0, z = 0, z2 = 0;
const rnd = () => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd / 0x3fffffff - 1; };
const mk = (s, f) => { ph = z = z2 = 0; const x = new Float32Array(Math.round(s * sr)); for (let i = 0; i < x.length; i++) x[i] = f(i / sr); return x; };
const os = (f) => { ph += f / sr; return Math.sin(2 * Math.PI * ph); };
const bp = (x, a, b) => { z += (x - z) * a; z2 += (z - z2) * b; return z - z2; };
const som = {
  SUB: mk(2.5, (t) => os(38 + 90 * Math.exp(-t * 3)) * Math.exp(-t * 1.3)),
  /* pancada grave que cai de tom, com um ronco escuro por baixo: nada de agudo, para nao parecer o clap */
  IMPACT: mk(2, (t) => Math.tanh(1.6 * os(40 + 110 * Math.exp(-t * 14)) * Math.exp(-t * 2.4) + 5 * bp(rnd(), .012 + .05 * Math.exp(-t * 9), .003) * Math.exp(-t * 2.6))),
  RISE: mk(2, (t) => bp(rnd(), .05 + .4 * t, .02) * Math.pow(t / 2, 2) * 3),
  CLAP: mk(0.35, (t) => bp(rnd(), .4, .1) * ((t < .03 ? ((t * 100) % 1 < .5 ? 1 : .3) : 1) * Math.exp(-t * 18)) * 2),
  /* platinelas: parciais altos fora de afinacao, cada um tremendo por conta, mais um chiado bem agudo */
  'MEIA LUA': (() => { const f = [4310, 5270, 6130, 7390, 8620, 9850, 11200], g = f.map((_, i) => 1 - i * .09); let c = 0; const am = f.map(() => 0);
    return mk(0.45, (t) => { const r = rnd(); c += (r - c) * .75; const e = (t < .004 ? t / .004 : 1) * (Math.exp(-t * 26) + .35 * Math.exp(-t * 8));
      let s = 0; for (let i = 0; i < f.length; i++) { am[i] += (rnd() - am[i]) * .02; s += Math.sin(2 * Math.PI * f[i] * t) * g[i] * (.5 + 4 * am[i]); } return (s * .3 + (r - c) * .9) * e; }); })(),
  CLAVE: mk(0.14, (t) => (Math.sin(2 * Math.PI * 2480 * t) + .28 * Math.sin(2 * Math.PI * 6750 * t) * Math.exp(-t * 90)) * Math.exp(-t * 48) * Math.min(1, t / .0006)),
  CHIMBAL: (() => { const f = [3170, 4090, 5410, 6230, 7990, 8730]; let l = 0, l2 = 0;
    return mk(0.2, (t) => { let s = 0; for (const q of f) s += Math.sign(Math.sin(2 * Math.PI * q * t)); s = s / 6 + rnd() * .8; l += (s - l) * .6; const h = s - l; l2 += (h - l2) * .6; return (h - l2) * Math.exp(-t * 32); }); })(),
  /* a bateria leve dos pads de baixo: curta, para caber em uns 11 KB */
  BUMBO: mk(0.32, (t) => Math.tanh(1.9 * os(47 + 150 * Math.exp(-t * 42) + 420 * Math.exp(-t * 320)) * Math.exp(-t * 9.5) + bp(rnd(), .5, .1) * .5 * Math.exp(-t * 420)) * Math.min(1, (0.32 - t) / .05)),
  CAIXA: (() => { let h = 0; return mk(0.24, (t) => { const r = rnd(); h += (r - h) * .28; const c = Math.sin(2 * Math.PI * (188 * t - 1.1 * Math.exp(-t * 60))) * Math.exp(-t * 24) + .55 * Math.sin(2 * Math.PI * 331 * t) * Math.exp(-t * 34);
    return Math.tanh(1.3 * (c * .8 + (r - h) * .75 * (Math.exp(-t * 17) + .6 * Math.exp(-t * 90)))) * Math.min(1, (0.24 - t) / .04); }); })(),
  ...(() => { const f = [3170, 4090, 5410, 6230, 7990, 8730], prato = (s, q) => { let l = 0, l2 = 0;
    return mk(s, (t) => { let x = 0; for (const k of f) x += Math.sign(Math.sin(2 * Math.PI * k * t)); x = x / 6 + rnd() * .8; l += (x - l) * .6; const h = x - l; l2 += (h - l2) * .6; return (h - l2) * Math.exp(-t * q) * Math.min(1, (s - t) / (s * .3)); }); };
    return { 'CHIMBAL ': prato(0.085, 48), 'CHIMBAL AB': prato(0.42, 8) }; })(),
};
const D = Object.fromEntries(B.SPAD), piano = new Uint8Array(fs.readFileSync(path.join(R, 'sim/piano.bin'))), lib = B.library(piano, null, null);
const L = (n) => lib.find((t) => t.name === n);
const faz = (n, x) => B.padSample(som[n], sr, Object.assign({ nome: n.trim() }, D[n.trim()], x));
const sl = [L('PIANO'), L('DX PIANO'), null, L('PAD LOW'), L('GOSPEL'), null, null, null, null, L('FLAUTA'), null, null,
  ...(process.argv[4] || 'SUB,IMPACT,RISE,CLAP').split(',').map((n) => faz(n, n === 'CLAP' ? { modo: 1 } : n === 'IMPACT' ? { taxa: 11025 } : {}))];
if (process.argv[5]) process.argv[5].split(',').forEach((n, i) => { sl[12 + i] = B.padJunta(sl[12 + i], n ? faz(n) : null); });
fs.writeFileSync(process.argv[3], B.buildBank(sl, B.ctlPadrao()));
/* PADRAO=1: poe os 4 de baixo na lista de samples_padrao.js do site */
if (process.env.PADRAO) {
  const f = path.join(process.argv[2], 'samples_padrao.js'), t = fs.readFileSync(f, 'utf8'), g = {};
  new Function('window', t)(g);
  const P = g.PALCO_SAMPLES;
  P.samples = P.samples.slice(0, 4).concat(process.argv[5].split(',').map((n) => { const k = faz(n); return { name: k.name, tipo: n.trim(), q: 1, b64: Buffer.from(k.data).toString('base64') }; }));
  fs.writeFileSync(f, t.slice(0, t.indexOf('window.PALCO_SAMPLES')) + 'window.PALCO_SAMPLES = ' + JSON.stringify(P) + ';\n');
  P.samples.forEach((s) => console.log(s.name, (Buffer.from(s.b64, 'base64').length / 1024).toFixed(1), 'KB'));
}
