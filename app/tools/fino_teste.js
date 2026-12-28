/* SPDX-License-Identifier: GPL-3.0-only */
/* os arquivos do t52: uma onda pura em 6 e em 8 bits, 22 kHz, tocada mais grave que a gravacao (onde o espelho aparecia)
 * node fino_teste.js PASTA-DO-SITE PASTA */
const fs = require('fs'), path = require('path');
globalThis.Banco = require(path.join(process.argv[2], 'banco.js'));
const S = require(path.join(process.argv[2], 'pendrive_som.js')), d = process.argv[3], P = 100, sr = 22050, f = sr / P * 16;
fs.mkdirSync(d, { recursive: true });
for (const bits of [6, 8]) {
  const pcm = Float32Array.from({ length: P * 200 }, (_, i) => 0.5 * Math.sin(2 * Math.PI * f * i / sr));
  const g = S.gravacao({ pcm, sr, root: 60, cents: 0, ls: P * 100, le: P * 200, bits });
  fs.writeFileSync(path.join(d, `0${bits / 2 - 2} Fino ${bits}.s37`), S.arquivo('FINO ' + bits, 'Teste', [{ g, lo: 0, hi: 127, vlo: 0, vhi: 127 }], { camadas: 1, attack: 0.001, release: 0.05, velsens: 0.7 }));
}
