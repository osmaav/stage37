/* SPDX-License-Identifier: GPL-3.0-only */
/* O editor dos timbres: mexe nos dados do timbre que esta no pad escolhido, ouvindo na hora. Quem edita e o site: no
 * teclado o timbre chega pronto e nao gasta memoria a mais. O formato dos dados esta em app/dsp/palco.h. */
(function () {
  'use strict';
  const B = window.Banco, P = window.Palco, $ = (id) => document.getElementById(id), T = B.T, FX = B.FX;
  const cx = $('editor');
  if (!cx || !P) return;
  const FXN = ['Sem efeito', 'Chorus', 'Tremolo', 'Leslie', 'Abertura do estéreo', 'Ambiência', 'Shimmer'];
  const fxs = (t) => (t.type === T.ORGAN ? [t.fx] : [0, 1, 2, 5, 6].concat(t.type === T.PIANO ? [4] : []));
  /* cada controle: rotulo, le(d), poe(d, v), min, max e, se for lista, as opcoes. d: os bytes do timbre */
  const by = (rot, i, max = 127, min = 0) => ({ rot, min, max, le: (d) => d[i], poe: (d, v) => { d[i] = v; } });
  const sb = (rot, i, min, max) => ({ rot, min, max, sinal: 1, le: (d) => (d[i] << 24) >> 24, poe: (d, v) => { d[i] = v & 255; } });
  const li = (rot, ops, le, poe) => ({ rot, ops, le, poe });
  const fl = (rot, o, min, max, passo = 0.05) => ({ rot, min, max, passo, le: (d) => +new DataView(d.buffer, d.byteOffset).getFloat32(o, true).toFixed(3), poe: (d, v) => new DataView(d.buffer, d.byteOffset).setFloat32(o, v, true) });
  const bit = (d, i, m, on) => { d[i] = on ? d[i] | m : d[i] & ~m; };

  const ONDAS = ['Triângulo', 'Triângulo com dente', 'Dente de serra', 'Quadrada', 'Pulso largo', 'Pulso estreito', 'Senoide'], PES = ["LO", "32'", "16'", "8'", "4'", "2'"];
  const osc = (n) => {
    const m = 1 << n, c = [
      { rot: 'Volume', min: 0, max: 127, le: (d) => (d[12] & m ? d[8 + n] : 0), poe: (d, v) => { d[8 + n] = v; bit(d, 12, m, v > 0); } },
      li('Onda', ONDAS, (d) => Math.min(6, d[3 + n]), (d, v) => { d[3 + n] = v; }), li('Altura', PES, (d) => d[n] % 6, (d, v) => { d[n] = v; })];
    if (n) c.push({ rot: 'Desafinação', min: -100, max: 100, sinal: 1, le: (d) => { const v = d[16 + 2 * n] | d[17 + 2 * n] << 8; return ((v << 16) >> 16); }, poe: (d, v) => { d[16 + 2 * n] = v & 255; d[17 + 2 * n] = v >> 8 & 255; } });
    return c;
  };
  const SYNTH = [
    ['Oscilador 1', osc(0)], ['Oscilador 2', osc(1)], ['Oscilador 3', osc(2)],
    ['Filtro', [by('Cutoff', 32), by('Ressonância', 33), by('Contorno', 34), by('Segue o teclado', 16)]],
    ['Contorno do filtro', [by('Ataque', 35), by('Decay', 36), by('Sustentação', 37)]],
    ['Volume', [by('Ataque', 40), by('Decay', 41), by('Sustentação', 42), by('Release', 43)]],
    ['LFO', [by('Rapidez', 45), sb('Vibrato', 49, -127, 127), { rot: 'No filtro', min: 0, max: 127, le: (d) => (d[12] & 64 ? d[38] : 0), poe: (d, v) => { d[38] = v; bit(d, 12, 64, v > 0); bit(d, 12, 32, false); } }, by('Tremolo', 50),
      li('Forma', ['Suave', 'Quadrada'], (d) => (d[13] & 2 ? 1 : 0), (d, v) => bit(d, 13, 2, v))]],
    ['Geral', [by('Nível', 47), sb('Oitava', 48, -2, 2), li('Notas', ['Várias juntas', 'Uma por vez'], (d) => (d[44] ? 1 : 0), (d, v) => { d[44] = v; }),
      { rot: 'Glide', min: 0, max: 127, le: (d) => (d[13] & 1 ? d[17] : 0), poe: (d, v) => { d[17] = v; bit(d, 13, 1, v > 0); } },
      { rot: 'Ruído', min: 0, max: 127, le: (d) => (d[12] & 8 ? d[11] : 0), poe: (d, v) => { d[11] = v; bit(d, 12, 8, v > 0); } }]],
  ];
  const BAR = ["16'", "5 1/3'", "8'", "4'", "2 2/3'", "2'", "1 3/5'", "1 1/3'", "1'"];
  const ORGAO = [['Barras', BAR.map((r, i) => by(r, i, 8))],
    ['Percussão e vibrato', [li('Percussão', ['Sem', '2ª harmônica', '3ª harmônica'], (d) => (d[9] ? d[9] - 1 : 0), (d, v) => { d[9] = v ? v + 1 : 0; }),
      li('Vibrato', ['Sem', 'V1', 'V2', 'V3', 'C1', 'C2', 'C3'], (d) => (d[10] <= 6 ? d[10] : 0), (d, v) => { d[10] = v; })]]];
  const RHODES = [['Piano elétrico', [li('Modelo', ['Stage 77', 'Suitcase', 'Early Felt', 'Bell Dyno'], (d) => d[0] & 3, (d, v) => { d[0] = v; }), by('Bark (rosnado)', 1), by('Bell (sino)', 2), by('Tone', 3)]],
    ['Toque', [by('Martelo', 4), by('Sustentação', 5), by('Abafador', 6)]]];
  /* o DX7: quais operadores saem no som em cada um dos 32 algoritmos (os outros mexem no timbre desses) */
  const SAEM = [[1, 3], [1, 3], [1, 4], [1, 4], [1, 3, 5], [1, 3, 5], [1, 3], [1, 3], [1, 3], [1, 4], [1, 4], [1, 3], [1, 3], [1, 3], [1, 3], [1], [1], [1], [1, 4, 5], [1, 2, 4], [1, 2, 4, 5], [1, 3, 4, 5],
    [1, 2, 4, 5], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5], [1, 2, 4], [1, 2, 4], [1, 3, 6], [1, 2, 3, 5], [1, 2, 3, 6], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6]];
  const opFm = (n) => {
    const o = 21 * (6 - n);
    return [by('Nível', o + 16, 99), by('Razão', o + 18, 31), by('Razão fina', o + 19, 99), { rot: 'Desafinação', min: -7, max: 7, sinal: 1, le: (d) => d[o + 20] - 7, poe: (d, v) => { d[o + 20] = v + 7; } },
      by('Ataque', o, 99), by('Queda', o + 1, 99), by('Sustentação', o + 6, 99), by('Release', o + 3, 99), by('Sensível à força', o + 15, 7)];
  };
  const FM = [['Geral', [li('Algoritmo', Array.from({ length: 32 }, (_, i) => String(i + 1)), (d) => d[134] & 31, (d, v) => { d[134] = v; }), by('Feedback', 135, 7), by('Rapidez do LFO', 137, 99),
    { rot: 'Vibrato', min: 0, max: 99, le: (d) => (d[143] & 7 ? d[139] : 0), poe: (d, v) => { d[139] = v; if (v && !(d[143] & 7)) d[143] = 3; } }]]]
    .concat([1, 2, 3, 4, 5, 6].map((n) => [(d) => `Operador ${n}: ${SAEM[d[134] & 31].includes(n) ? 'sai no som' : 'muda o timbre'}`, opFm(n)]));
  const CORDAS = [['Cordas e pad', [fl('Ataque (maior = mais rápido)', 0, 0.1, 6), fl('Release (maior = mais curto)', 4, 0.1, 4), fl('Desafinação', 8, 0, 3), fl('Abertura do filtro', 12, -2, 2)]]];
  const AMOSTRA = [['Amostra', [fl('Ataque (segundos)', 4, 0.001, 2, 0.001), fl('Release (segundos)', 8, 0.02, 4, 0.01), fl('Sensível à força', 12, 0, 1, 0.01)]]];
  const DE = { [T.SYNTH]: SYNTH, [T.ORGAN]: ORGAO, [T.RHODES]: RHODES, [T.FM]: FM, [T.STRINGS]: CORDAS, [T.SAMPLE]: AMOSTRA };
  const IGUAIS = [T.SYNTH, T.ORGAN, T.RHODES, T.FM, T.STRINGS, T.SAMPLE];

  let aberto = false, mostrado = null, tempo = 0;
  /* a primeira mexida cria uma copia no pad: o timbre da biblioteca fica como e */
  function copia() {
    const t = P.pads[P.sel()];
    if (t.de) return t;
    const c = Object.assign({}, t, { data: new Uint8Array(t.data), cat: 'Seus timbres', de: t });
    P.pads[P.sel()] = c;
    return c;
  }
  function mexeu(t) {
    mostrado = t;
    clearTimeout(tempo);
    tempo = setTimeout(() => P.editou($('ed_toca').checked), 90);
    $('ed_volta').disabled = !t.de;
  }
  function linha(c) {
    const l = document.createElement('label'), s = document.createElement('span'), v = document.createElement('b');
    l.className = 'edc';
    s.textContent = c.rot;
    l.appendChild(s);
    const t = P.pads[P.sel()], val = c.leT ? c.leT(t) : c.le(t.data);
    let e;
    const poe = (x) => { const n = copia(); if (c.poeT) c.poeT(n, x); else c.poe(n.data, x); mexeu(n); };
    if (c.ops) {
      e = document.createElement('select');
      c.ops.forEach((o, i) => { const op = document.createElement('option'); op.value = c.vals ? c.vals[i] : i; op.textContent = o; e.appendChild(op); });
      e.value = val;
      e.onchange = () => { poe(+e.value); if (c.rot === 'Algoritmo') monta(); };
    } else {
      const mostra = (x) => { v.textContent = (c.sinal && x > 0 ? '+' : '') + x; };
      e = document.createElement('input');
      e.type = 'range'; e.step = c.passo || 1;
      e.min = Math.min(c.min, val); e.max = Math.max(c.max, val); e.value = val;
      mostra(+e.value);
      e.oninput = () => { mostra(+e.value); poe(+e.value); };
      s.appendChild(v);
    }
    l.appendChild(e);
    return l;
  }
  function cartao(tit, cs) {
    const d = document.createElement('div'), h = document.createElement('h4');
    d.className = 'edcard';
    h.textContent = tit;
    d.appendChild(h);
    cs.forEach((c) => d.appendChild(linha(c)));
    return d;
  }
  function monta() {
    const t = P.pads[P.sel()], corpo = $('ed_corpo');
    mostrado = t;
    corpo.innerHTML = '';
    $('ed_tit').textContent = t ? t.name : '';
    $('ed_abre').textContent = aberto ? 'Fechar o editor' : 'Editar este timbre';
    $('ed_dentro').hidden = !aberto || !t;
    cx.hidden = !t;
    if (!aberto || !t) return;
    $('ed_nome').value = t.name;
    $('ed_volta').disabled = !t.de;
    const geral = [];
    const fx = fxs(t);
    if (fx.length > 1) geral.push({ rot: 'Efeito', ops: fx.map((f) => FXN[f]), vals: fx, leT: (x) => x.fx, poeT: (x, v) => { x.fx = v; } });
    if (t.type !== T.SYNTH) geral.push({ rot: 'Cutoff', min: 0, max: 100, leT: (x) => (x.tone >= 0 ? x.tone : 50), poeT: (x, v) => { x.tone = v; } });
    geral.push({ rot: 'Reverb', min: 0, max: 100, leT: (x) => (x.rev >= 0 ? x.rev : 30), poeT: (x, v) => { x.rev = v; } });
    corpo.appendChild(cartao('Efeito e reverb', geral));
    (DE[t.type] || []).forEach(([tit, cs]) => corpo.appendChild(cartao(typeof tit === 'function' ? tit(t.data) : tit, cs)));
    $('ed_nota').textContent = IGUAIS.includes(t.type) ? '' : 'Este é o piano calculado: aqui dá para mudar o nome, o efeito, o cutoff e o reverb.';
  }
  $('ed_abre').onclick = () => { aberto = !aberto; monta(); };
  $('ed_nome').onchange = () => { const n = B.limpa($('ed_nome').value), t = copia(); t.name = n; t.id = n; $('ed_nome').value = n; $('ed_tit').textContent = n; mexeu(t); };
  $('ed_volta').onclick = () => { const t = P.pads[P.sel()]; if (t && t.de) { P.pads[P.sel()] = t.de; P.editou($('ed_toca').checked); monta(); } };
  $('ed_guarda').onclick = () => {                /* uma copia na biblioteca, para por em outro pad */
    const t = P.pads[P.sel()];
    P.lib.push(Object.assign({}, t, { data: new Uint8Array(t.data), cat: 'Seus timbres', de: undefined, meu: 1 }));
    P.tudo(); P.msg(`${t.name} está na biblioteca, em "Seus timbres". Para guardar no computador, use "Salvar configuração".`, 6000);
  };
  /* outro pad, outro timbre no pad: o editor acompanha */
  P.aoDesenhar = () => { if (P.pads[P.sel()] !== mostrado) monta(); };
  monta();
})();
