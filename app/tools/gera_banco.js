// SPDX-License-Identifier: GPL-3.0-only
// monta o banco padrao (os 8 pads de fabrica): sim/banco.plb e app/build/gen/banco_padrao.h; e o piano para o site
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '../..'), SITE = process.argv[2];
const B = require(path.join(SITE, 'banco.js'));
const piano = new Uint8Array(fs.readFileSync(path.join(R, 'sim/piano.bin')));
const jsv = (f) => JSON.parse(fs.readFileSync(path.join(SITE, f), 'utf8').replace(/^window\.[A-Z_]+=/, '').replace(/;\s*$/, ''));
const compacto = fs.existsSync(path.join(R, 'sim/piano_compacto.bin')) ? new Uint8Array(fs.readFileSync(path.join(R, 'sim/piano_compacto.bin'))) : null;
const lib = B.library(piano, fs.existsSync(path.join(SITE, 'fmini.js')) ? jsv('fmini.js') : null, compacto);
if (fs.existsSync(path.join(SITE, 'extras.js')))
  for (const e of JSON.parse(fs.readFileSync(path.join(SITE, 'extras.js'), 'utf8').replace(/^window\.PALCO_EXTRAS=/, '').replace(/;\s*$/, '')))
    lib.push({ id: e.name, cat: e.cat, name: e.name, sub: e.sub, type: B.T.SAMPLE, icon: e.icon, fx: e.fx, data: new Uint8Array(Buffer.from(e.b64, 'base64')) });
/* o banco dos testes do simulador: os 8 de fabrica ate a beta 8 (os testes contam com esta ordem; o firmware sai sem banco) */
const TESTE = ['PIANO', 'DX PIANO', 'MOOG BASS', 'PAD LOW', 'GOSPEL', 'FULL ORGAN', 'FLAUTA', 'MINI LEAD'];
const pick = (process.argv[3] ? process.argv[3].split(',') : TESTE).map((n) => lib.find((t) => t.name === n) || null);
const bank = B.buildBank(pick, B.ctlPadrao());   /* com o mapa: leva o padrao de fabrica de cada timbre */
fs.writeFileSync(path.join(R, process.argv[4] || 'sim/banco.plb'), bank);
if (!process.argv[3]) {
  let h = '/* gerado por tools/gera_banco.js */\nstatic const uint8_t BANCO_PADRAO[] __attribute__((aligned(4))) = {\n';
  for (let i = 0; i < bank.length; i += 32) h += Array.from(bank.subarray(i, i + 32)).join(',') + ',\n';
  fs.mkdirSync(path.join(R, 'app/build/gen'), { recursive: true });
  fs.writeFileSync(path.join(R, 'app/build/gen/banco_padrao.h'), h + '};\n');
  fs.writeFileSync(path.join(SITE, 'piano.js'), 'window.PIANO_B64="' + Buffer.from(piano).toString('base64') + '";\n');
  if (compacto) fs.writeFileSync(path.join(SITE, 'piano_compacto.js'), 'window.PIANO_COMPACTO_B64="' + Buffer.from(compacto).toString('base64') + '";\n');
}
console.log('banco', bank.length, 'bytes:', pick.map((t) => t ? t.name : '-').join(' | '));
