// SPDX-License-Identifier: GPL-3.0-only
// timbres pequenos (.s37) para os testes do simulador t48 a t51: um seno por zona. Uso: som_teste.js pasta-do-site pasta
const fs = require('fs'), path = require('path'), site = path.resolve(process.argv[2]), d = process.argv[3];
globalThis.Banco = require(path.join(site, 'banco.js'));
const S = require(path.join(site, 'pendrive_som.js'));
const seno = (f, sr, seg, cai) => Float32Array.from({ length: Math.round(sr * seg) }, (_, i) => 0.5 * Math.sin(2 * Math.PI * f * i / sr) * Math.exp(-cai * i / sr));
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12), Z = [];
// graves e medios: duas forcas, som que cai; agudos (72 em diante): loop de 100 periodos
for (let k = 0; k < 12; k++) {
  const root = 27 + k * 5, lo = k ? root - 2 : 0, hi = root + 2;
  if (root >= 72) {
    const sr = 32000, P = Math.round(sr / hz(root)), f = sr / P;    // periodo inteiro: o loop nao tem emenda
    const g = S.gravacao({ pcm: seno(f, sr, 0.5, 0), sr, root, cents: 0, ls: P * 20, le: P * 40 });
    Z.push({ g, lo, hi: k === 11 ? 127 : hi, vlo: 0, vhi: 127 });
  } else for (const [vlo, vhi, seg] of [[0, 80, 6], [81, 127, 8]])
    Z.push({ g: S.gravacao({ pcm: seno(hz(root) * (vlo ? 2 : 1), 32000, seg, 0.5), sr: 32000, root, cents: 0 }), lo, hi, vlo, vhi });
}
const a = S.arquivo('TESTE', 'Do pendrive', Z, { camadas: 1, attack: 0.001, release: 0.05, velsens: 0.7 });
fs.writeFileSync(path.join(d, '01 Timbre.s37'), a);
const r = a.slice(); r[1] = 0x58; fs.writeFileSync(path.join(d, '03 Ruim.s37'), r);
fs.writeFileSync(path.join(d, '04 Cortado.s37'), a.subarray(0, a.length >> 3));
const g = []; for (let i = 0; i < 90; i++) g.push({ g: { ...Z[0].g }, lo: i ? i + 20 : 0, hi: i + 20, vlo: 0, vhi: 127 });
fs.writeFileSync(path.join(d, '05 Grande.s37'), S.arquivo('GRANDE', 'Zonas demais', g, { camadas: 1, attack: 0.001, release: 0.05, velsens: 0.7 }));
console.log(Z.length + ' zonas, ' + a.length + ' bytes');
