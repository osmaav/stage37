// SPDX-License-Identifier: GPL-3.0-only
// o piano de cauda para tocar do pendrive (.s37), das gravacoes do Splendid Grand Piano (AKAI, dominio publico).
// Uso: gera_som_piano.js pasta-do-site saida.s37 [zonas] [forcas, ex. MP:80,FF:127] [nome]
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const R = path.resolve(__dirname, '../..'), G = path.join(R, 'ref/splendid-grand'), site = path.resolve(process.argv[2]);
globalThis.Banco = require(path.join(site, 'banco.js'));
const S = require(path.join(site, 'pendrive_som.js'));
const zmax = +(process.argv[4] || 36), forcas = (process.argv[5] || 'MP:80,FF:127').split(',').map((s) => s.split(':'));
const zs = [];
let v0 = 0;
for (const [f, v] of forcas) {
  for (const l of fs.readFileSync(path.join(G, 'Data', f + '.txt'), 'utf8').split('\n')) {
    const m = /lokey=(\d+) hikey=(\d+) pitch_keycenter=(\d+).*sample=(.+)\.\$EXT(?: offset=(\d+))?/.exec(l);
    if (m) zs.push({ key: [+m[1], +m[2]], vel: [v0, +v], root: +m[3], f: m[4], off: +(m[5] || 0) });
  }
  v0 = +v + 1;
}
const e = S.escolhe(zs, zmax, 1), arq = fs.readdirSync(path.join(G, 'Samples'));
const zonas = e.zonas.map(({ z, lo, hi, vlo, vhi }) => {
  const nome = arq.find((a) => a.toLowerCase() === (z.f + '.flac').toLowerCase());
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(G, 'Samples', nome), '-af', 'pan=mono|c0=c0', '-ar', '44100', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  const pcm = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))).subarray(z.off);
  const g = S.gravacao({ pcm, sr: 44100, root: z.root, cents: 0, seg: 14 });
  console.log(nome.padEnd(14), lo, hi, vlo, vhi, Math.round(g.rate) + ' Hz', (g.len / g.rate).toFixed(1) + ' s', 'ganho ' + g.gain.toFixed(3));
  let s = 0;                                 // (o volume que se ouve: sem o grave fundo)
  for (let i = 1, y = 0, a = 1 - Math.exp(-2 * Math.PI * 200 / 44100); i < 22050; i++) { y += a * (pcm[i] - y); s += (pcm[i] - y * 0.7) ** 2; }
  return { g, lo, hi, vlo, vhi, db: 10 * Math.log10(s / 22050) };
});
// nivela: o volume de cada nota (o primeiro meio segundo) segue uma reta do grave ao agudo, em cada forca
for (const v of new Set(zonas.map((z) => z.vlo))) {
  const L = zonas.filter((z) => z.vlo === v), n = L.length, X = L.map((z) => z.g.root), Y = L.map((z) => z.db);
  const mx = X.reduce((a, b) => a + b) / n, my = Y.reduce((a, b) => a + b) / n, k = X.reduce((a, x, i) => a + (x - mx) * (Y[i] - my), 0) / X.reduce((a, x) => a + (x - mx) ** 2, 0);
  L.forEach((z, i) => { const dif = my + k * (X[i] - mx) - Y[i]; z.g.gain *= Math.pow(10, dif / 20); console.log(v, X[i], Y[i].toFixed(1) + ' dB', (dif > 0 ? '+' : '') + dif.toFixed(1)); });
}
const d = S.arquivo(process.argv[6] || 'GRAND PIANO', 'Cauda, do pendrive', zonas, { camadas: 1, attack: 0.001, release: 0.09, velsens: 0.6, icon: 0, cor: 0 });
fs.writeFileSync(process.argv[3], d);
console.log(zonas.length + ' zonas, ' + (d.length / 1048576).toFixed(1) + ' MB');
