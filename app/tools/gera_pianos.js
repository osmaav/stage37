// SPDX-License-Identifier: GPL-3.0-only
// os outros pianos da biblioteca do site (medidos por medir_pianos.py) -> pianos.js. Os de cauda completos foram
// reprovados de ouvido em 22/12/2026; em 25/12 o William pediu para ouvir todos no jeito do COMPACTO
// (piano_compacto.py, com o volume das teclas nivelado): os tres "em teste" abaixo. Uso: gera_pianos.js pasta-do-site
const fs = require('fs'), path = require('path'), R = path.resolve(__dirname, '../..');
const L = [['UPRIGHT', 'Piano de armário', 'piano_upright'], ['UPRIGHT 2', 'Armário, compacto (em teste)', 'upright_compacto'],
  ['GRAND', 'Cauda, compacto (em teste)', 'splendid_compacto'], ['HONKY-TONK', 'Cauda, compacto (em teste)', 'kawai_compacto']];
const out = L.map(([name, sub, f]) => ({ name, sub, b64: fs.readFileSync(path.join(R, 'sim/' + f + '.bin')).toString('base64') }));
fs.writeFileSync(path.join(process.argv[2], 'pianos.js'), 'window.PALCO_PIANOS=' + JSON.stringify(out) + ';\n');
