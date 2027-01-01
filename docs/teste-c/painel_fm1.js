// SPDX-License-Identifier: GPL-3.0-only
/* Stage 37: o painel do FM-1 desenhado (SVG), com o nome de cada controle e o que ele faz no Stage 37.
 * O mesmo desenho serve a aba Timbres (clicavel, com os timbres nas teclas) e o mapa do Manual.
 * A posicao dos controles foi conferida no desenho do painel da fm1-base (Charles Vestal) e nas medidas da foto do
 * painel do OrganVave / Felucca. As teclas do FM-1 nao tocam: escolhem os timbres (sao um modulo de som).
 *
 *   const P = PainelFM1.cria(caixa, { mapa: true })        so o mapa
 *   const P = PainelFM1.cria(caixa, { ao: (nome) => {}, ve: (nome) => {}, gira: (nome, passos) => {} })
 *   P.poe({ pagina, timbres, sel, cam, acesos, tela })
 * Uma tecla branca por timbre (1 a 16); duas juntas: a primeira e o timbre e a segunda, o layer. A primeira preta abre o Bluetooth e a segunda, o pendrive; as outras nao tem funcao.
 * Nomes: FX SEL ENV LFO EDIT GLO HOME SAVE ARP SEQ PLAY REC OCT- OCT+ MASTER SELECT PRESETS ALGORITHM K1..K4, b1..b16 (teclas
 * brancas), p1..p11 (pretas), TELA */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const CSS = `
  .fmp { display:block; width:100%; min-width:860px; font-family:"Barlow Semi Condensed", "Segoe UI", system-ui, sans-serif; user-select:none; }
  .fmp text { text-anchor:middle; fill:#eef2f0; font-weight:600; pointer-events:none; }
  .fmp .fz { fill:#7ee7a5; font-weight:500; }
  .fmp .cx { fill:#23272a; stroke:#4b5256; stroke-width:1.5; }
  .fmp .on .cx { fill:#2ee670; stroke:#fff; }
  .fmp .on text { fill:#04130a; }
  .fmp .kn circle.k { fill:#17191b; stroke:#545b5f; stroke-width:2; }
  .fmp .tb .cx { fill:#7d8581; stroke:#98a09c; }
  .fmp .tb text { fill:#101613; }
  .fmp .tb.tem .cx { fill:#a9dcbc; stroke:#86c9a0; }
  .fmp .tb.on .cx { fill:#2ee670; stroke:#fff; }
  .fmp .tb.cam .cx { fill:#8ff5ea; stroke:#fff; }
  .fmp .tb.cam text { fill:#04130a; font-weight:800; }
  .fmp .tb.on text { fill:#04130a; font-weight:800; }
  .fmp .tp .cx { fill:#8c9490; stroke:#a7aeaa; }
  .fmp .tp text { fill:#10150f; }
  .fmp .tp.nada { opacity:.4; }
  .fmp .tp.bt .cx { fill:#a9dcbc; stroke:#86c9a0; }
  .fmp .tp.bt text { fill:#04130a; font-weight:700; }
  .fmp .tp.on .cx { fill:#2ee670; stroke:#fff; }
  .fmp.vivo .c { cursor:pointer; }
  .fmp.vivo .kn { cursor:ns-resize; touch-action:none; }
  .fmp.vivo .c:hover .cx, .fmp.vivo .kn:hover circle.k { stroke:#2ee670; stroke-width:2.5; }
  .fmp .c:focus-visible { outline:2px solid #2ee670; outline-offset:3px; border-radius:8px; }
  .fmp .gr { stroke:#2ee670; stroke-width:2; fill:none; }
  .fmp text.gt { font-size:17px; fill:#2ee670; font-weight:700; }
  .fmp .tl text { font-weight:600; } .fmp .tl .e { text-anchor:start; } .fmp .tl .d { text-anchor:end; }`;
  /* o nome no aparelho e o que faz (uma ou duas linhas) */
  const LIN1 = [['FX', 'pânico'], ['SEL', 'ajusta', 'o layer'], ['ENV', 'timbre de', 'fábrica'], ['LFO', 'Leslie'], ['EDIT', 'página', 'dos knobs'], ['GLO', 'ajustes', 'gerais']];
  const LIN2 = [['HOME', 'segura', 'as notas'], ['SAVE', 'salva', 'o timbre'], ['ARP', 'arpejador'], ['SEQ', 'repete', 'as notas'], ['PLAY', 'escala'], ['REC', 'acorde']];
  const PRETA_DEPOIS = [0, 1, 2, 4, 5, 7, 8, 9, 11, 12, 14];      /* de qual branca (0 a 15) cada preta vem depois: o FM-1 comeca no FA */
  const EXEMPLO = { sel: 0, cam: -1, pagina: 0, acesos: [], timbres: null,
    tela: { nome: 'DX PIANO', sub: 'Elétrico FM anos 80', layer: '', knobs: [[0.5, '50', 'CUTOFF'], [0, '0', 'ATAQUE'], [0.25, '25', 'RELEASE'], [0.45, '45', 'CHORUS']] } };
  let nn = 0;

  function cria(caixa, op) {
    op = op || {};
    if (!document.getElementById('fmp-css')) { const s = document.createElement('style'); s.id = 'fmp-css'; s.textContent = CSS; document.head.append(s); }
    const el = (t, a, pai) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (pai) pai.appendChild(e); return e; };
    const tx = (pai, x, y, s, tam, cl, rot) => { const e = el('text', { x, y, 'font-size': tam }, pai); if (cl) e.setAttribute('class', cl); if (rot) e.setAttribute('transform', `rotate(${rot} ${x} ${y})`); e.textContent = s; return e; };
    const poeTx = (e, s) => { if (e.dataset.v !== s) { e.dataset.v = s; e.textContent = s; } };   /* so mexe quando muda (o tradutor observa) */
    const svg = el('svg', { viewBox: '0 0 1000 690', class: 'fmp' + (op.mapa ? '' : ' vivo'), role: op.mapa ? 'img' : 'group', 'aria-label': 'Painel do FM-1' }, caixa);
    const C = {}, vivo = !op.mapa, id = ++nn;
    el('rect', { x: 4, y: 4, width: 992, height: 632, rx: 44, fill: '#33383b', stroke: '#565d61', 'stroke-width': 2 }, svg);

    function liga(g, nome, ler) {          /* clique, teclado e "o que e isto" */
      C[nome] = g; g.dataset.c = nome;
      if (!vivo) return;
      g.classList.add('c'); g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button'); g.setAttribute('aria-label', ler || nome);
      g.addEventListener('click', (e) => op.ao(nome, e));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); op.ao(nome, e); } });
      g.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') op.ve(nome); });
    }
    /* ------------------------------------------------ knobs */
    function knob(x, y, r, rot, fz, nome) {
      const g = el('g', { class: 'kn' }, svg);
      el('circle', { cx: x, cy: y, r: r + 6, fill: '#202427' }, g);
      el('circle', { cx: x, cy: y, r, class: 'k' }, g);
      g.risco = el('line', { x1: x, y1: y - r + 4, x2: x, y2: y - r + 13, stroke: '#fff', 'stroke-width': 3, 'stroke-linecap': 'round' }, g);
      g.cx0 = x; g.cy0 = y;
      tx(g, x, y - r - 12, rot, 15);
      g.fz = tx(g, x, y + r + 22, fz, 14, 'fz');
      el('circle', { cx: x, cy: y, r: r + 12, fill: 'transparent' }, g);
      liga(g, nome, rot);
      if (!vivo) return;
      let y0 = 0, a0 = 0, and = 0;                                        /* arrastar para cima aumenta */
      g.addEventListener('pointerdown', (e) => { g.setPointerCapture(e.pointerId); y0 = a0 = e.clientY; and = 0; });
      g.addEventListener('pointermove', (e) => {
        if (!g.hasPointerCapture(e.pointerId)) return;
        const d = Math.trunc((a0 - e.clientY) / 4);
        if (Math.abs(y0 - e.clientY) > 5) and = 1;
        if (d) { a0 -= d * 4; op.gira(nome, d); }
      });
      g.addEventListener('click', (e) => { if (and) { e.stopImmediatePropagation(); and = 0; } }, true);
      g.addEventListener('keydown', (e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); op.gira(nome, d); } });
    }
    knob(98, 80, 24, 'MASTER', 'volume geral', 'MASTER');
    knob(222, 80, 24, 'SELECT', 'página dos knobs', 'SELECT');
    knob(98, 194, 24, 'PRESETS', 'timbre', 'PRESETS');
    knob(222, 194, 24, 'ALGORITHM', 'layer', 'ALGORITHM');
    for (let i = 0; i < 4; i++) knob(614 + i * 103, 82, 22, 'KNOB ' + (i + 1), '', 'K' + (i + 1));
    /* ------------------------------------------------ botoes */
    function botao(x, y, w, h, [rot, a, b]) {
      const g = el('g', {}, svg);
      el('rect', { x, y, width: w, height: h, rx: 10, class: 'cx' }, g);
      if (h < 50) { tx(g, x + w / 2, y + 17, rot, 14); tx(g, x + w / 2, y + 33, a, 12, 'fz'); }
      else { tx(g, x + w / 2, y + (b ? 19 : 25), rot, 15); tx(g, x + w / 2, y + (b ? 36 : 44), a, 12, 'fz'); if (b) tx(g, x + w / 2, y + 51, b, 12, 'fz'); }
      liga(g, rot);
    }
    el('rect', { x: 50, y: 252, width: 220, height: 60, rx: 14, fill: '#202427' }, svg);
    botao(60, 261, 95, 42, ['OCT-', 'oitava abaixo']); botao(165, 261, 95, 42, ['OCT+', 'oitava acima']);
    el('rect', { x: 562, y: 154, width: 412, height: 158, rx: 16, fill: '#202427' }, svg);
    LIN1.forEach((b, i) => botao(571 + i * 66.5, 163, 62, 66, b));
    LIN2.forEach((b, i) => botao(571 + i * 66.5, 237, 62, 66, b));
    /* ------------------------------------------------ tela (240 x 240, como a do aparelho) */
    el('rect', { x: 296, y: 40, width: 250, height: 272, rx: 24, fill: '#0b0d0e', stroke: '#4b5256', 'stroke-width': 1.5 }, svg);
    const T = el('g', { class: 'tl', transform: 'translate(301 56)' }, svg);
    liga(T, 'TELA', 'Tela');
    el('rect', { x: 0, y: 0, width: 240, height: 240, fill: '#020604' }, T);
    tx(T, 12, 18, 'STAGE 37', 14, 'e fz');
    const cabD = tx(T, 228, 18, 'KNOBS 1/3', 13, 'd');
    el('rect', { x: 6, y: 27, width: 228, height: 88, rx: 9, fill: '#111a14' }, T);
    const barra = el('rect', { x: 6, y: 38, width: 3, height: 64, fill: '#2ee670' }, T);
    const nome = tx(T, 20, 72, '', 27, 'e'), sub = tx(T, 20, 97, '', 14, 'e');
    const cl = el('rect', { x: 6, y: 121, width: 228, height: 44, rx: 9, fill: '#111a14' }, T);
    const lay = tx(T, 20, 149, '', 19, 'e'), lay2 = tx(T, 222, 148, '', 13, 'd');
    const ks = [0, 1, 2, 3].map((i) => {
      const x = 33 + i * 58, arco = (c) => el('circle', { cx: x, cy: 194, r: 18, fill: 'none', stroke: c, 'stroke-width': 4, pathLength: 100, 'stroke-dasharray': '75 100', transform: `rotate(135 ${x} 194)` }, T);
      const fundo = arco('#22302a'), v = arco('#2ee670');
      return { fundo, v, n: tx(T, x, 199, '', 14), r: tx(T, x, 231, '', 12) };
    });
    /* ------------------------------------------------ teclas */
    el('rect', { x: 30, y: 326, width: 940, height: 294, rx: 20, fill: '#202427' }, svg);
    const pas = 57.5, X = (i) => 40 + i * pas, lt = 47;
    PRETA_DEPOIS.forEach((a, k) => {
      const g = el('g', { class: k > 1 ? 'tp nada' : 'tp bt' }, svg), x = X(a + 1) - lt / 2 - 2;
      el('rect', { x, y: 340, width: lt, height: 92, rx: lt / 2, class: 'cx' }, g);
      if (k < 2) tx(g, x + lt / 2 + 5, 386, k ? 'PENDRIVE' : 'BLUETOOTH', 13.5, '', -90);
      liga(g, 'p' + (k + 1), 'Tecla preta ' + (k + 1));
    });
    const G = el('g', { id: vivo ? 'fmteclas' : 'fmteclas-' + id }, svg);
    const TB = [];
    for (let i = 0; i < 16; i++) {
      const g = el('g', { class: 'tb' }, G), x = X(i);
      el('rect', { x, y: 446, width: lt, height: 164, rx: lt / 2, class: 'cx' }, g);
      g.nome = tx(g, x + lt / 2 + 5, 518, '', 15, '', -90);
      tx(g, x + lt / 2, 598, String(i + 1), 17);
      liga(g, 'b' + (i + 1), 'Tecla branca ' + (i + 1));
      TB.push(g);
    }
    const grupo = (a, b, s, l) => { el('path', { d: `M${X(a) + 4} 645v8h${X(b) + lt - X(a) - 8}v-8`, class: 'gr' + l }, svg); tx(svg, (X(a) + X(b) + lt) / 2, 678, s, 17, 'gt' + l); };
    grupo(0, 15, '16 teclas, um timbre em cada. Duas teclas juntas: timbre e layer', '');

    function poe(s) {
      const t = s.tela;
      TB.forEach((g, i) => {
        const n = s.timbres ? s.timbres[i] : null;
        poeTx(g.nome, s.timbres ? (n ? (n.length > 13 ? n.slice(0, 12) + '…' : n) : 'livre') : 'TIMBRE ' + (i + 1));
        g.classList.toggle('tem', !s.timbres || !!n);
        g.classList.toggle('on', s.sel === i); g.classList.toggle('cam', s.cam === i);
        if (vivo) g.setAttribute('aria-pressed', String(s.sel === i || s.cam === i));
      });
      for (const k in C) if (!/^[bp]\d|^TELA$/.test(k)) C[k].classList.toggle('on', s.acesos.includes(k));
      poeTx(cabD, t.oit || 'KNOBS ' + (s.pagina + 1) + '/3');
      poeTx(nome, t.nome); nome.setAttribute('font-size', t.nome.length > 13 ? 20 : t.nome.length > 11 ? 23 : 27);
      poeTx(sub, t.sub || '');
      poeTx(lay, t.layer || '+ LAYER'); lay.setAttribute('font-size', t.layer ? 19 : 14); poeTx(lay2, t.layer ? '' : 'duas teclas juntas');
      barra.setAttribute('y', s.acesos.includes('SEL') ? 127 : 38); barra.setAttribute('height', s.acesos.includes('SEL') ? 32 : 64);
      cl.setAttribute('stroke', t.layer ? 'none' : '#33473c');
      ks.forEach((k, i) => {
        const [v, n, r, morto] = t.knobs[i] || [0, '', '', 1];
        k.v.setAttribute('stroke-dasharray', `${v * 75} 100`); k.v.setAttribute('opacity', v > 0.005 && !morto ? 1 : 0);
        k.fundo.setAttribute('opacity', r ? 1 : 0);
        poeTx(k.n, n); poeTx(k.r, r); k.r.setAttribute('opacity', morto ? 0.5 : 1); k.n.setAttribute('opacity', morto ? 0.5 : 1);
        const g = C['K' + (i + 1)];
        if (vivo) { poeTx(g.fz, r ? r[0] + r.slice(1).toLowerCase() : 'sem uso'); g.risco.setAttribute('transform', `rotate(${v * 270 - 135} ${g.cx0} ${g.cy0})`); }
      });
    }
    if (op.mapa) {                                                        /* no mapa, os quatro knobs dividem uma explicacao */
      el('path', { d: 'M592 124v7h353v-7', class: 'gr' }, svg);
      tx(svg, 768.5, 147, 'os quatro ajustes que aparecem na tela', 14, 'fz');
    }
    poe(EXEMPLO);
    if (op.mapa) TB[0].classList.remove('on');
    return { svg, poe };
  }
  window.PainelFM1 = { cria };
})();
