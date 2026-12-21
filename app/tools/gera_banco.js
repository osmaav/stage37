// SPDX-License-Identifier: GPL-3.0-only
// monta o banco padrao (os 8 pads de fabrica): sim/banco.plb e app/build/gen/banco_padrao.h; e o piano para o site
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '../..'), SITE = process.argv[2];
const B = require(path.resolve(SITE, 'banco.js'));
const piano = new Uint8Array(fs.readFileSync(path.join(R, 'sim/piano.bin')));
const jsv = (f) => JSON.parse(fs.readFileSync(path.join(SITE, f), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '').trim().replace(/^window\.[A-Za-z0-9_]+\s*=\s*/, '').replace(/;\s*$/, ''));
const leve = fs.existsSync(path.join(R, 'sim/piano_leve.bin')) ? new Uint8Array(fs.readFileSync(path.join(R, 'sim/piano_leve.bin'))) : null;
const lib = B.library(piano, fs.existsSync(path.join(SITE, 'fmini.js')) ? jsv('fmini.js') : null, leve);
/* ENSEMBLE e os outros timbres gravados moram em extras.js; se o site nao tiver o arquivo, usa o do repositorio */
const extrasPath = fs.existsSync(path.join(SITE, 'extras.js')) ? path.join(SITE, 'extras.js') : path.join(R, 'docs', 'extras.js');
if (fs.existsSync(extrasPath)) {
  const extras = JSON.parse(fs.readFileSync(extrasPath, 'utf8').replace(/^window\.PALCO_EXTRAS=\s*/, '').replace(/;\s*$/, ''));
  for (const e of extras)
    lib.push({ id: e.name, cat: e.cat, name: e.name, sub: e.sub, type: B.T.SAMPLE, icon: e.icon, fx: e.fx, data: new Uint8Array(Buffer.from(e.b64, 'base64')) });
}
const lang = process.env.STAGE37_LANG ?? 'pt-BR';
if (lang !== 'pt-BR' && lang !== 'en') throw new Error('STAGE37_LANG must be pt-BR or en');

const factory = !process.argv[3];
const names = factory ? B.PADRAO : process.argv[3].split(',');
const pick = names.map((n) => {
  const t = lib.find((x) => x.name === n);
  if (!t) throw new Error(`timbre ausente na biblioteca: ${n}`);
  return t;
});
if (factory && pick.length !== 8) throw new Error(`banco padrao precisa de 8 timbres, achei ${pick.length}`);
/* traducao estrita pelo mesmo dicionario da interface do site: chave faltando = erro, sem cair no portugues */
let slots = pick;
if (lang === 'en') {
  const dictPath = path.join(SITE, 'i18n-en.js');
  if (!fs.existsSync(dictPath)) throw new Error('dicionario ingles ausente: i18n-en.js');
  const dict = jsv('i18n-en.js');
  slots = pick.map((t) => {
    if (!Object.prototype.hasOwnProperty.call(dict, t.name)) throw new Error(`traducao inglesa ausente para o nome: ${t.name}`);
    if (!Object.prototype.hasOwnProperty.call(dict, t.sub)) throw new Error(`traducao inglesa ausente para a descricao: ${t.sub}`);
    return { ...t, name: dict[t.name], sub: dict[t.sub] };
  });
}
const bank = B.buildBank(slots, B.ctlPadrao(), undefined, lang);   /* com o mapa: leva o padrao de fabrica de cada timbre */
fs.writeFileSync(path.join(R, process.argv[4] || 'sim/banco.plb'), bank);
if (factory) {
  let h = `/* gerado por tools/gera_banco.js lang=${lang} */\n#define BANCO_PADRAO_LANG "${lang}"\nstatic const uint8_t BANCO_PADRAO[] __attribute__((aligned(4))) = {\n`;
  for (let i = 0; i < bank.length; i += 32) h += Array.from(bank.subarray(i, i + 32)).join(',') + ',\n';
  fs.mkdirSync(path.join(R, 'app/build/gen'), { recursive: true });
  fs.writeFileSync(path.join(R, 'app/build/gen/banco_padrao.h'), h + '};\n');
  fs.writeFileSync(path.join(SITE, 'piano.js'), 'window.PIANO_B64="' + Buffer.from(piano).toString('base64') + '";\n');
  if (leve) fs.writeFileSync(path.join(SITE, 'piano_leve.js'), 'window.PIANO_LEVE_B64="' + Buffer.from(leve).toString('base64') + '";\n');
}
console.log('banco', bank.length, 'bytes, lang', lang + ':', slots.map((t) => t ? t.name : '-').join(' | '));
