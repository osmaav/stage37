// SPDX-License-Identifier: GPL-3.0-only
//
// O pacote oficial da M-VAVE (.fwsc) no navegador: reconhece o arquivo V016 que a pessoa baixou do site da
// M-VAVE e monta a imagem que o teclado pede durante a atualizacao. O arquivo nunca fica neste site.
//
// A leitura do formato (blocos de identidade, 20 ou 36 blocos intercalados, CRCs dos arquivos de dentro) foi
// adaptada de fm1pkg.js, do Felucca / SLOOP, Copyright (C) 2026 Leo Kuroshita (@kurogedelic), Hügelton
// Instruments, GPL-3.0-only, como publicado em https://genkigenki.github.io/smk37/ . Os SHA-256 dos arquivos
// V016 vem da mesma pagina; o do SMK-37 Pro foi conferido com o arquivo baixado da M-VAVE.
// Os do FM-1 (V15 e V16) vem de fm1-base (web/fm1pkg.js, STOCK_FILES); o V16 foi conferido com o arquivo da M-VAVE.
// Mudancas do Stage 37 (2026): so os arquivos oficiais conhecidos sao aceitos, mensagens em portugues.
(function () {
  const BLOCKS = 20, BLK = 0x30, KEEP = 0x2F, MAX_BLOCKS = 64;
  const printable = (m, i) => { const c = (m - i - 1) & 0xFF; return c >= 0x20 && c < 0x7F; };

  // os blocos de identidade: 20, ou mais quando a identidade e mais comprida
  function identityBlocks(f) {
    let n = BLOCKS;
    while (n < MAX_BLOCKS && (n + 1) * BLK <= f.length && f[n * BLK + KEEP] !== 0x7D && printable(f[n * BLK + KEEP], n)) n++;
    return n > BLOCKS && (n + 1) * BLK <= f.length && f[n * BLK + KEEP] === 0x7D ? n : BLOCKS;
  }
  // os blocos intercalados: os de identidade e os seguintes enquanto o marcador for 0x7D (o V016 do Pro tem 36)
  function blockCount(f) {
    let n = identityBlocks(f);
    while (n < MAX_BLOCKS && (n + 1) * BLK <= f.length && f[n * BLK + KEEP] === 0x7D) n++;
    return n;
  }
  function deinterleave(f, blocks) {
    const out = new Uint8Array(f.length - blocks);
    for (let i = 0; i < blocks; i++) out.set(f.subarray(i * BLK, i * BLK + KEEP), i * KEEP);
    out.set(f.subarray(blocks * BLK), blocks * KEEP);
    return out;
  }
  function crc16(d, c = 0) {                 // CRC-16/XMODEM
    for (const b of d) {
      c ^= b << 8;
      for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF;
    }
    return c;
  }
  function jlDec(b) {                        // a cifra de fluxo ENC da JieLi (ela e a propria inversa)
    const out = Uint8Array.from(b);
    let key = 0xFFFF;
    for (let i = 0; i < out.length; i++) {
      out[i] ^= key & 0xFF;
      key = ((key << 1) ^ (key & 0x8000 ? 0x1021 : 0)) & 0xFFFF;
    }
    return out;
  }
  // o flash.bin (tipo 0) e o ota.bin (tipo 100) da imagem batem com os CRCs deles
  function filesOk(img) {
    if (img.length < 0x40) return false;
    const rd = (a, o, n) => { let v = 0; for (let i = 0; i < n; i++) v += a[o + i] * 2 ** (8 * i); return v; };
    const h = jlDec(img.subarray(0, 0x40));
    if (crc16(h.subarray(2, 0x40)) !== rd(h, 0, 2)) return false;
    const count = rd(h, 8, 2);
    if (count < 1 || count > 8 || img.length < 0x40 + 0x50 * count) return false;
    for (let i = 0; i < count; i++) {
      const e = jlDec(img.subarray(0x40 + i * 0x50, 0x90 + i * 0x50));
      const typ = rd(e, 0, 2), off = rd(e, 8, 4), size = rd(e, 12, 4);
      if (off + size > img.length) return false;
      if ((typ === 0 || typ === 100) && crc16(img.subarray(off, off + size)) !== rd(e, 4, 2)) return false;
    }
    return true;
  }
  // o flash.bin (tipo 0) de uma imagem ja conferida
  function flashDe(img) {
    const rd = (a, o, n) => { let v = 0; for (let i = 0; i < n; i++) v += a[o + i] * 2 ** (8 * i); return v; };
    const count = rd(jlDec(img.subarray(0, 0x40)), 8, 2);
    for (let i = 0; i < count; i++) {
      const e = jlDec(img.subarray(0x40 + i * 0x50, 0x90 + i * 0x50));
      if (rd(e, 0, 2) === 0) return img.slice(rd(e, 8, 4), rd(e, 8, 4) + rd(e, 12, 4));
    }
    throw new Error('sem flash.bin');
  }
  // a imagem que o teclado enxerga: o .fwsc sem os bytes marcadores (20 blocos, ou a contagem achada quando os CRCs batem)
  function layout(f) {
    const n = blockCount(f);
    if (n !== BLOCKS) {
      const img = deinterleave(f, n);
      if (filesOk(img) || !filesOk(deinterleave(f, BLOCKS))) return { blocks: n, image: img };
    }
    return { blocks: BLOCKS, image: deinterleave(f, BLOCKS) };
  }
  // a identidade do pacote ("SMK-37 Pro_016"): um byte marcador depois de cada bloco de identidade
  function productOf(f) {
    if (f.length < BLOCKS * BLK) throw new Error('curto demais');
    const ib = identityBlocks(f), n = ib === BLOCKS ? BLOCKS : Math.min(ib, layout(f).blocks);
    let s = '';
    for (let i = 0; i < n; i++) { const m = f[i * BLK + KEEP]; if (m !== 0x7D) s += String.fromCharCode((m - i - 1) & 0xFF); }
    return s;
  }

  // os arquivos V016 oficiais aceitos (pagina de downloads da M-VAVE, Firmware PC). chave: o modelo no site
  const V016 = [
    { chave: 'pro', nome: 'SMK-37 Pro', product: 'SMK-37 Pro_016', size: 705252, sha256: '2d98ce72530e71d617384963423820536f094501299e2cfec0a8d3c3fb6bcfb0' },
    { chave: 'elite', nome: 'SMK-37 Elite', product: 'SMK-37 Elite_016', size: 705236, sha256: 'b2ee38abfef3ae922e4eecdb8a551e14345300ae6f270265feacd33b6ef99cb6' },
    { chave: 'mke', nome: 'MKE-P37', product: 'MKE-P37_016', size: 705252, sha256: '4306ae5b765ab9afb790edf6d02fa75e872897dbd319049e3956ddd283a51429' },
    { chave: 'fm1', nome: 'FM-1', product: 'FM-1_016', size: 718196, sha256: 'd017fb65e70aca97ee29d944470c3515a74581df5c0576bf70de917c7b2b61d5' },
    { chave: 'fm1', nome: 'FM-1', product: 'FM-1_015', size: 699956, sha256: 'db1642b2b6fa5c2cccb11ffd13878068bb28601678d3644049f99dc40e7edb8a' },
  ];
  async function sha256hex(bytes) {
    const d = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  const ruim = (code, msg) => { const e = new Error(msg); e.code = code; return e; };

  // o arquivo escolhido -> { chave, nome, product, image } ou um erro com .code:
  // 'comunidade' (firmware nao oficial), 'versao' (oficial, mas nao e o V016), 'estragado', 'desconhecido'
  async function reconhece(bytes) {
    const sha = await sha256hex(bytes);
    const k = V016.find((x) => x.size === bytes.length && x.sha256 === sha);
    let product = '', lay = null;
    try { product = productOf(bytes); lay = layout(bytes); } catch (_) { /* nao e um pacote */ }
    if (k) {
      if (!lay || !filesOk(lay.image) || !k.product.startsWith(product)) throw ruim('estragado', 'o arquivo não passou na conferência');
      return { chave: k.chave, nome: k.nome, v: k.chave === 'fm1' ? 'V' + k.product.slice(-2) : 'V016', product: k.product, image: lay.image, blocks: lay.blocks, flash: flashDe(lay.image) };
    }
    const m = /^(.+)_(\d+)$/.exec(product);
    if (m && Number(m[2]) > 99) throw ruim('comunidade', product);
    if (m && /^(SMK-37|MKE-P37|STARRYKEY)/i.test(m[1])) {
      if (m[2] !== '016') throw ruim('versao', m[2]);
      throw ruim(lay && filesOk(lay.image) ? 'desconhecido' : 'estragado', product);
    }
    throw ruim('desconhecido', product);
  }

  const api = { reconhece, productOf, layout, filesOk, V016 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.Oficial = api;
})();
