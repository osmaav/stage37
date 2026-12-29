// SPDX-License-Identifier: GPL-3.0-only
/* Stage 37: traz para o mapa do controlador um preset exportado pelo programa Midi Suite (arquivo .smk37).
 * O formato foi entendido comparando presets exportados pelo proprio dono do teclado (nada saiu do programa da M-VAVE):
 *   0x000  canal das teclas (0..15); 0x005: os numeros 0 a 36, um por tecla (a marca que usamos para reconhecer o arquivo)
 *   0x02A e 0x06F  as setas < e >: tipo, canal, numero, solto, apertado, tamanho, mensagem
 *   0x0B6  16 knobs de 6 bytes: tipo (0 = CC), velocidade do giro, canal, CC, minimo, maximo
 *   0x116  32 pads de 74 bytes: tipo, canal, numero, minimo, maximo, vermelho, verde, azul, LED, tamanho, mensagem (ate 64)
 *          tipo: 0 Note, 1 CC Toggle, 2 Momentary, 3 Program, 4 MCP, 5 Custom, 6 Comb MCP (a ordem da lista do programa)
 *   0xA56  8 faders de 5 bytes: tipo, canal, CC, minimo, maximo
 *   0xA7E  rodas: canal do pitch; canal, CC, minimo e maximo do modulation
 * Le tudo no navegador: o arquivo nao sai do computador da pessoa. */
(function () {
  'use strict';
  const KNOB = 0xB6, PAD = 0x116, FAD = 0xA56, RODA = 0xA7E, FIM = 0xA83;
  const hex = (b) => [...b].map((x) => x.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  /* "1 a 4, 7 e 9": a lista curta de numeros */
  function faixas(n) {
    const p = [];
    for (let i = 0; i < n.length; i++) { let j = i; while (n[j + 1] === n[j] + 1) j++; p.push(j > i + 1 ? n[i] + ' a ' + n[j] : j > i ? n[i] + ', ' + n[j] : String(n[i])); i = j; }
    return p.join(', ');
  }
  /* a cor livre do Midi Suite vira a mais parecida das nossas; sem cor nenhuma fica a de sempre */
  function corDe(r, g, b, cores, padrao) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (mx < 24) return padrao;
    if (d < mx * 0.2) return cores.length - 1;                                    /* branco: a ultima */
    const tom = (R, G, B) => { const x = Math.max(R, G, B), c = x - Math.min(R, G, B); return ((x === R ? (G - B) / c : x === G ? 2 + (B - R) / c : 4 + (R - G) / c) * 60 + 360) % 360; };
    const h = tom(r, g, b);
    let m = 0, md = 999;
    cores.slice(0, -1).forEach(([, c], i) => {
      const t = tom(parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)), x = Math.abs(((h - t + 540) % 360) - 180);
      if (x < md) { md = x; m = i; }
    });
    return m;
  }
  function ler(d, B) {
    let marca = d.length >= FIM;
    for (let i = 0; marca && i < 37; i++) if (d[5 + i] !== i) marca = false;
    const ch = (x) => x <= 15, v7 = (x) => x <= 127;
    if (marca) {
      for (let i = 0; i < 16; i++) { const k = KNOB + i * 6; if (!ch(d[k + 2]) || !v7(d[k + 3]) || !v7(d[k + 4]) || !v7(d[k + 5])) marca = false; }
      for (let i = 0; i < 32; i++) { const p = PAD + i * 74; if (d[p] > 6 || !ch(d[p + 1]) || !v7(d[p + 2]) || d[p + 9] > 64) marca = false; }
      for (let i = 0; i < 8; i++) { const f = FAD + i * 5; if (!ch(d[f + 1]) || !v7(d[f + 2]) || !v7(d[f + 3]) || !v7(d[f + 4])) marca = false; }
    }
    if (!marca) throw new Error('não reconheci este arquivo. Ele precisa ser o preset exportado pelo Midi Suite, terminado em .smk37.');
    const c = B.ctlPadrao(), avisos = [], outros = [], fOutros = [], mcp = [], longos = [], forca = [];
    for (let i = 0; i < 16; i++) {
      const k = KNOB + i * 6;
      c.knobs[i] = { cc: d[k + 3], ch: d[k + 2], lo: d[k + 4], hi: d[k + 5] };
      if (d[k] !== 0) outros.push(i + 1);
    }
    for (let i = 0; i < 8; i++) {
      const f = FAD + i * 5;
      c.faders[i] = { cc: d[f + 2], ch: d[f + 1], lo: d[f + 3], hi: d[f + 4] };
      if (d[f] !== 0) fOutros.push(i + 1);
    }
    const tipos = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 32; i++) {
      const p = PAD + i * 74, t = d[p], q = c.pads[i], n = d[p + 9];
      tipos[t]++;
      q.ch = d[p + 1]; q.num = d[p + 2]; q.v1 = d[p + 3] & 127; q.v2 = d[p + 4] & 127;
      q.cor = corDe(d[p + 5], d[p + 6], d[p + 7], B.CORES, q.cor);
      q.mode = [0, 2, 1, 3, 0, 4, 4][t];
      if (t === 0 && d[p + 3] === d[p + 4] && d[p + 3] !== 100) forca.push(i + 1);
      if (t === 0 || t === 4) { q.v1 = 0; q.v2 = 127; }
      if (t === 4) { q.ch = 0; mcp.push(i + 1); }                                   /* o Mackie e sempre no canal 1 */
      if (t === 3) {                                                                /* a ordem dos tres numeros ainda nao foi conferida: nao chuta */
        q.num = 0; q.msb = q.lsb = -1; q.v1 = 0; q.v2 = 127;
        avisos.push(`Pad ${i + 1}: está em Program. Preencha o programa, o MSB e o LSB na aba Controlador (no arquivo aparecem os números ${d[p + 2]}, ${d[p + 3]} e ${d[p + 4]}).`);
      }
      if (t === 5 || t === 6) {
        q.v1 = 0; q.v2 = 127;
        if (n > 16) longos.push(i + 1); else q.hex = hex(d.subarray(p + 10, p + 10 + n));
      }
    }
    const teclas = d[0] & 15, roda = (x) => (x > 15 || x === teclas ? -1 : x);
    c.rodas = { pch: roda(d[RODA]), mch: roda(d[RODA + 1]), mcc: d[RODA + 2] & 127 };
    if (outros.length) avisos.push(`Knobs que não eram CC (${faixas(outros)}): aqui ficam em CC, com o mesmo número e canal.`);
    if (fOutros.length) avisos.push(`Faders que não eram CC (${faixas(fOutros)}): aqui ficam em CC, com o mesmo número e canal.`);
    if (mcp.length) avisos.push(`Pads em MCP (${faixas(mcp)}): viram Note no canal 1, que é o que o Mackie usa. As luzes não acompanham a DAW.`);
    if (longos.length) avisos.push(`Pads com mensagem de mais de 16 bytes (${faixas(longos)}): não coube. Escreva outra na aba Controlador.`);
    if (forca.length) avisos.push(`Pads com força fixa (${faixas(forca)}): no Stage 37 os pads em Note mandam sempre força 100.`);
    if (teclas) avisos.push(`As teclas estavam no canal ${teclas + 1}. O canal das teclas se escolhe no teclado: segure GLOBE e aperte a tecla ${teclas + 1}.`);
    if ([0x2A, 0x6F].some((s) => d[s + 2] || d[s] > 2)) avisos.push('As duas setas tinham uma função sua. No Stage 37 elas não mandam MIDI: se precisar, ponha essa função em um pad.');
    if (d[RODA + 3] !== 0 || d[RODA + 4] !== 127) avisos.push('A roda de modulation tinha mínimo e máximo próprios. Aqui ela vai sempre de 0 a 127.');
    return { ctl: c, avisos, tipos };
  }
  window.MidiSuite = { ler };

  /* ---------------------------------------------------------------- a aba */
  const $ = (id) => document.getElementById(id);
  let mapa = null, nome = '';
  async function abre(f) {
    if (!f) return;
    mapa = null; $('msres').hidden = true; $('mserro').hidden = true;
    $('msnome').textContent = f.name;
    try {
      if (f.size > 1e6) throw new Error('não reconheci este arquivo. Ele precisa ser o preset exportado pelo Midi Suite, terminado em .smk37.');
      const r = ler(new Uint8Array(await f.arrayBuffer()), window.Banco);
      mapa = r.ctl; nome = f.name.replace(/\.smk37$/i, '').slice(0, 40);
      const canais = [...new Set([...mapa.knobs, ...mapa.faders, ...mapa.pads].map((x) => x.ch + 1))].sort((a, b) => a - b);
      $('mslinhas').replaceChildren(...[
        ['Knobs', 'CC ' + faixas(mapa.knobs.map((k) => k.cc))], ['Faders', 'CC ' + faixas(mapa.faders.map((k) => k.cc))],
        ['Pads', ['Note', 'CC Toggle', 'Momentary', 'Program', 'MCP', 'Custom', 'Comb MCP'].map((t, i) => (r.tipos[i] ? r.tipos[i] + ' ' + t : '')).filter(Boolean).join(' · ')],
        ['Canais MIDI', faixas(canais)],
      ].map(([a, b]) => { const tr = document.createElement('tr'); [a, b].forEach((t) => { const td = document.createElement('td'); td.textContent = t; tr.append(td); }); return tr; }));
      $('msavisos').replaceChildren(...r.avisos.map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
      $('mscuide').hidden = !r.avisos.length;
      $('msres').hidden = false;
      $('msres').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      window.dispatchEvent(new CustomEvent('stage37', { detail: { que: 'smk' } }));
    } catch (e) { $('mserro').textContent = 'Não deu para abrir: ' + e.message; $('mserro').hidden = false; }
  }
  $('f_ms').onchange = (e) => { abre(e.target.files[0]); e.target.value = ''; };
  { const z = $('mssolta');
    z.ondragover = (e) => { e.preventDefault(); z.classList.add('sobre'); };
    z.ondragleave = () => z.classList.remove('sobre');
    z.ondrop = (e) => { e.preventDefault(); z.classList.remove('sobre'); abre(e.dataTransfer.files[0]); }; }
  $('msusa').onclick = () => { if (mapa) { window.Palco.poeMapa(mapa, nome); location.hash = '#controlador'; } };
  /* quem abrir um .smk37 pelo "Abrir mapa" do Controlador cai aqui */
  window.MidiSuite.abre = (f) => { location.hash = '#midisuite'; abre(f); };
})();
