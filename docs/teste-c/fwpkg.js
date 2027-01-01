// SPDX-License-Identifier: MPL-2.0
// Monta no navegador o pacote de instalacao (.fwsc) do Stage 37 (SMK-37 Pro, Elite, MKE-P37 e FM-1): o firmware da variante certa,
// com o banco de timbres colado logo depois dele, no mesmo formato que base/tools/fm1pkg_make.py escreve
// (Copyright (C) 2026 Charles Vestal; Leo Kuroshita, Hugelton Instruments; MPL-2.0). Este arquivo e uma traducao
// daquele para JavaScript, com os dois mapas de flash (SMK-37 e FM-1); sim/testa_fwpkg.js confere byte a byte com o original.
(function (root) {
  'use strict';
  const KEY = 0x980F;
  const hex = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));
  const FLASH_HDR = hex('20022f104cc900f00f001010a4ff4e5d0b41e0cd781dc856417fb367cf9f');
  const UFW_CHIP = 'AC791N';
  /* por placa: o fim do que o carregador grava, o espaco do app e a tabela de regioes (offset, tamanho (null =
   * FLASH_SIZE), flags, resvd, indice, nome). SMK-37: firmware original v016; FM-1: o da fm1-base */
  const VM = hex('564d00ffffffffffffffffff00800000'), PRCT = hex('5052435400ffffffffffffff434f4445'), BTIF = hex('4254494600ffffffffffffff4155544f');
  const BOARDS = {
    smk37: { FLASH_SIZE: 0x9D000, APP_SLOT: 0x97400, REGIONS: [
      [0x9D000, 0x23000, 0x12, 0x81, 0, VM],
      [0, null, 0x92, 0x82, 0, PRCT],
      [0xC0000, 0x1000, 0x92, 0x82, 0, BTIF],
      [0xC1000, 0x1000, 0x92, 0x81, 0, hex('5553525452494d00ffffffffffffffff')],      // USRTRIM
      [0xC2000, 0x29000, 0x92, 0x81, 0, hex('555352464c41534800ffffffffffffff')],     // USRFLASH
      [0xF4000, 0xA000, 0x92, 0x81, 1, 'USR'],
    ] },
    fm1: { FLASH_SIZE: 0x93000, APP_SLOT: 0x8DFBC, REGIONS: [
      [0x93000, 352256, 0x12, 0x80, 0, VM],
      [0, null, 0x92, 0x82, 0, PRCT],
      [0xE9000, 0x1000, 0x92, 0x80, 0, BTIF],
      [0xEA000, 0x12000, 0x92, 0x81, 1, 'USR'],
    ] },
  };
  const placa = (b) => { const x = BOARDS[b || 'smk37']; if (!x) throw new Error('placa desconhecida: ' + b); return x; };
  const T = (() => { const t = []; for (let i = 0; i < 256; i++) { let c = i << 8; for (let k = 0; k < 8; k++) c = c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1; t.push(c & 0xFFFF); } return t; })();
  function crc16(d, off = 0, n = d.length - off) {
    let c = 0;
    for (let i = 0; i < n; i++) c = ((c << 8) & 0xFFFF) ^ T[((c >> 8) ^ d[off + i]) & 0xFF];
    return c;
  }
  function enc(buf, off, size, key = 0xFFFF) {       /* a cifra de fluxo ENC da JieLi, no lugar */
    for (let i = 0; i < size; i++) {
      buf[off + i] ^= key & 0xFF;
      key = ((key << 1) ^ (key & 0x8000 ? 0x1021 : 0)) & 0xFFFF;
    }
  }
  function sfc(buf, off, size, base, key) {          /* SFC: ENC por bloco de 32 bytes, chave misturada com o endereco */
    for (let i = 0; i < size; i += 32) enc(buf, off + i, Math.min(size - i, 32), (key ^ ((off + i - base) >>> 2)) & 0xFFFF);
  }
  function entry(dcrc, offset, size, flags, resvd, index, name) {
    const e = new Uint8Array(32), v = new DataView(e.buffer);
    v.setUint16(2, dcrc, true); v.setUint32(4, offset >>> 0, true); v.setUint32(8, size >>> 0, true);
    e[12] = flags; e[13] = resvd; v.setUint16(14, index, true);
    if (typeof name === 'string') { e.fill(0xFF, 16); for (let i = 0; i < name.length; i++) e[16 + i] = name.charCodeAt(i); e[16 + name.length] = 0; } else e.set(name, 16);
    v.setUint16(0, crc16(e, 2, 30), true);
    return e;
  }
  function keyBlob(key) {                             /* 32 bytes de onde o chip tira a chave, mais o CRC */
    const d = new Uint8Array(34).fill(0x10, 0, 16);
    for (let i = 0; i < 16; i++) d[16 + i] = d[15 - i] ^ (key >> i & 1 ? 0x00 : 0xFF);
    new DataView(d.buffer).setUint16(32, crc16(d, 0, 32), true);
    return d;
  }
  const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  const ascii = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));

  /* a imagem da flash: cabecalho, SPL do SDK e a area do app cifrada. sdk: { uboot, cfgTool, eq } */
  function flashImage(app, sdk, key = KEY, board = 'smk37') {
    const { FLASH_SIZE, APP_SLOT, REGIONS } = placa(board);
    if (app.length > APP_SLOT) throw new Error(`seus timbres passaram ${Math.ceil((app.length - APP_SLOT) / 1024)} KB da memória do teclado. Recarregue a página, tire um timbre e tente de novo`);
    const f = new Uint8Array(FLASH_SIZE).fill(0xFF);
    const isd = cat(keyBlob(key), ascii('[FELUCCA]\r\n'));
    const splOff = 0xA0, isdOff = splOff + sdk.uboot.length;
    if (isdOff + isd.length > 0x4000) throw new Error('SPL grande demais');
    f.set(sdk.uboot, splOff); f.set(isd, isdOff);
    const hdr = new Uint8Array(32); hdr.set(FLASH_HDR, 2); new DataView(hdr.buffer).setUint16(0, crc16(FLASH_HDR), true);
    const head = cat(hdr,
      entry(crc16(sdk.uboot), splOff, sdk.uboot.length, 0x00, 0x00, 0, 'uboot.boot'),
      entry(crc16(isd), isdOff, isd.length, 0x02, 0x80, 0, 'isd_config.ini'),
      entry(0xFFFF, 0x4000, 0xFFFFFFFF, 0x81, 0xFF, 0, 'app_dir_head'),
      entry(0xFFFF, 0xFF000, 0x1000, 0x12, 0x01, 0xFFFF, 'key_mac'));
    for (let o = 0; o < head.length; o += 32) enc(head, o, 32);
    f.set(head, 0);
    const blk = 0x120 + APP_SLOT + sdk.cfgTool.length;
    const area = new Uint8Array(blk).fill(0xFF);
    area.set(app, 0x120); area.set(sdk.cfgTool, 0x120 + APP_SLOT);
    const ents = cat(entry(crc16(area, 0x120, APP_SLOT), 0x120, APP_SLOT, 0x82, 0xFF, 0, 'app.bin'),
      entry(crc16(sdk.cfgTool), 0x120 + APP_SLOT, sdk.cfgTool.length, 0x82, 0xFF, 0, 'cfg_tool.bin'),
      ...REGIONS.map(([o, sz, fl, rs, ix, nm]) => entry(0xFFFF, o, sz === null ? FLASH_SIZE : sz, fl, rs, ix, nm)));
    area.set(ents, 32);
    area.set(entry(crc16(area, 32, blk - 32), 0x02000120, blk, 0x83, 0xFF, 0, 'app_area_head'), 0);
    const cfgBody = cat(entry(crc16(sdk.eq), 0x40, sdk.eq.length, 0x82, 0xFF, 1, 'eq_cfg_hw.bin'), sdk.eq);
    const region = cat(area, entry(crc16(cfgBody), 0x20, 0x20 + cfgBody.length, 0x83, 0xFF, 1, 'cfg'), cfgBody);
    sfc(region, 0, region.length, 0, key);
    if (0x4000 + region.length > FLASH_SIZE) throw new Error('a area do app passa do fim');
    f.set(region, 0x4000);
    return f;
  }
  /* o pacote: flash.bin + ota.bin (o carregador de atualizacao), com a identidade do modelo nos 20 primeiros blocos */
  function ufw(flash, ota, product) {
    const files = [[0, 'flash.bin', flash], [100, 'ota.bin', ota]];
    let off = 0x400;
    const ents = [];
    files.forEach(([typ, name, d], i) => {
      off = (off + 0xFF) & ~0xFF;
      const e = new Uint8Array(0x50), v = new DataView(e.buffer);
      v.setUint16(0, typ, true); v.setUint16(2, i, true); v.setUint16(4, crc16(d), true); v.setUint16(6, 0, true);
      v.setUint32(8, off, true); v.setUint32(12, d.length, true); v.setUint32(16, (d.length + 31) & ~31, true);
      e.set(ascii(name), 0x40);
      ents.push([e, off, d]);
      off += d.length;
    });
    const total = off, hdr = new Uint8Array(0x40), hv = new DataView(hdr.buffer);
    hv.setUint32(4, total, true); hv.setUint16(8, files.length, true);
    hv.setUint16(10, 0x0004, true); hv.setUint16(12, 0x0200, true); hv.setUint16(14, 0, true);
    hdr.set(ascii(UFW_CHIP), 16);
    const lst = cat(...ents.map(([e]) => { const x = e.slice(); enc(x, 0, 0x50); return x; }));
    hv.setUint16(2, crc16(lst), true);
    hv.setUint16(0, crc16(hdr, 2, 0x3E), true);
    enc(hdr, 0, 0x40);
    const logical = new Uint8Array(total).fill(0xFF);
    logical.set(hdr, 0); logical.set(lst, 0x40);
    for (const [, o, d] of ents) logical.set(d, o);
    if (product.length > 20 || [...product].some((c, i) => ((c.charCodeAt(0) + i + 1) & 0xFF) === 0x7D)) throw new Error('identidade invalida: ' + product);
    const raw = new Uint8Array(total + 20);
    for (let i = 0; i < 20; i++) {
      raw.set(logical.subarray(i * 0x2F, (i + 1) * 0x2F), i * 0x30);
      raw[i * 0x30 + 0x2F] = i < product.length ? (product.charCodeAt(i) + i + 1) & 0xFF : 0x7D;
    }
    raw.set(logical.subarray(20 * 0x2F), 20 * 0x30);
    return raw;
  }
  /* o firmware (sem banco) com o banco colado no primeiro multiplo de 16 depois dele: onde pk_bank_ext() procura */
  const bankAt = (fwLen) => (fwLen + 15) & ~15;
  const room = (fwLen, board) => placa(board).APP_SLOT - bankAt(fwLen);
  function appWithBank(fw, bank, board) {
    const { APP_SLOT } = placa(board);
    const at = bankAt(fw.length);
    if (at + bank.length > APP_SLOT) throw new Error(`seus timbres passaram ${Math.ceil((bank.length - (APP_SLOT - at)) / 1024)} KB da memória do teclado. Recarregue a página, tire um timbre e tente de novo`);
    const app = new Uint8Array(at + bank.length).fill(0xFF);
    app.set(fw, 0); app.set(bank, at);
    return app;
  }
  const build = (fw, bank, ota, sdk, product, board) => ufw(flashImage(appWithBank(fw, bank, board), sdk, KEY, board), ota, product);
  const api = { build, appWithBank, flashImage, ufw, bankAt, room, crc16, APP_SLOT: BOARDS.smk37.APP_SLOT, BOARDS };
  root.FwPkg = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
