/* SPDX-License-Identifier: GPL-3.0-only */
/* Os samples dos pads 13 a 16, os de cima e os de baixo: importar um audio, cortar, ouvir com o reverb do teclado e por no pad. Quem toca e o motor do
 * firmware (o mesmo codigo), entao o que se ouve aqui e o que sai la. O formato esta em app/dsp/palco.h (pkb_spad). */
(function () {
  'use strict';
  const B = window.Banco, P = window.Palco, $ = (id) => document.getElementById(id), cx = $('samples');
  if (!cx || !P) return;
  const TIPOS = Object.fromEntries(B.SPAD), N = B.NSAMP, SR = 44100;
  const MODOS = [['0', 'Até o fim (bater de novo recomeça)'], ['2', 'Até o fim (bater de novo corta)'], ['1', 'Enquanto segura o pad'], ['3', 'Repete até bater de novo']];
  const QUAL = [[0.65, 'Leve'], [1, 'Normal'], [1.6, 'Alta']];
  let vez = 0, arrasta = '', tempo = 0;
  /* de cada pad, enquanto a pagina esta aberta: o audio original e o corte. Depois de recarregar, corta-se o que ja esta no pad */
  const fonte = Array(N).fill(null), novoTipo = Array(N).fill('');
  const numero = (i) => B.SPAD0 + i % B.NSPAD + 1, lugar = (i) => numero(i) + (i < B.NSPAD ? '' : ' de baixo');
  const kbTxt = (t) => (t.data.length / 1024).toFixed(1).replace('.', ',') + ' KB';
  const seg = (s) => s.toFixed(2).replace('.', ',') + ' s';
  const el = (tag, o, ...f) => { const e = Object.assign(document.createElement(tag), o || {}); e.append(...f); return e; };

  function adivinha(nome) {
    const n = nome.toLowerCase(), acha = [[/808/, '808'], [/rev(erse|\b|_)|revers/, 'REVERSE'], [/ris[ei]|uplift|sweep|swell/, 'RISE'], [/clap|palma/, 'CLAP'], [/meia.?lua|half.?moon|tamb|pandeir|shaker/, 'MEIA LUA'], [/clave|rim.?shot|wood.?block/, 'CLAVE'], [/open.?h|(hat|hh|chimbal).?(open|ab|op([^a-z]|$))/, 'CHIMBAL AB'], [/chimbal|(^|[^a-z])(hi)?.?hats?([^a-z]|$)|(^|[^a-z])hh([^a-z]|$)/, 'CHIMBAL'], [/spank/, 'SPANKA'], [/kick|bumbo|(^|[^a-z])bd([^a-z]|$)/, 'BUMBO'], [/snare|caixa/, 'CAIXA'], [/stack/, 'STACK'],
      [/boom/, 'BOOMY'], [/impact|\bhit\b|crash/, 'IMPACT'], [/sub/, 'SUB'], [/low|drone/, 'LOWS']].find(([r]) => r.test(n));
    return acha ? acha[1] : '';
  }
  /* onde o som comeca e acaba de verdade: tira o silencio das pontas. A cauda ja bem baixa tambem sai: o reverb do teclado continua */
  function pontas(x) {
    let pk = 0, a = 0, b = x.length - 1;
    for (const v of x) pk = Math.max(pk, Math.abs(v));
    if (!(pk > 1e-4)) throw new Error('este áudio não tem som');
    while (a < b && Math.abs(x[a]) < pk * 0.006) a++;
    while (b > a && Math.abs(x[b]) < pk * 0.004) b--;
    return [Math.max(0, a - 40) / SR, Math.min(x.length, b + 200) / SR];
  }
  function aplica(i, ajuste, toca) {              /* converte de novo o pedaco escolhido, com os ajustes do pad */
    const f = fonte[i], t0 = P.smp[i], c = Object.assign(t0 ? B.padLe(t0) : {}, ajuste || {}), T = TIPOS[f.tipo] || TIPOS.STACK;
    const t = B.padSample(f.pcm, f.sr, { nome: c.nome || (t0 && t0.name) || f.tipo || 'SAMPLE', modo: c.modo, vol: c.vol, rev: c.rev, rt: c.rt, forca: c.forca || 0, cor: i < B.NSPAD ? undefined : c.cor,
      ini: f.ini, fim: f.fim, fmt: T.fmt || 0, taxa: Math.min(f.volta ? f.sr : 32000, T.taxa * f.q) });
    t.tipo = f.tipo; t.q = f.q;
    P.poeSmp(i, t, true);
    desenha();
    if (toca) P.tocaSmp(i);
  }
  function logo(i, ajuste, toca) { clearTimeout(tempo); tempo = setTimeout(() => { try { aplica(i, ajuste, toca); } catch (e) { P.msg('Não deu: ' + e.message, 5000); } }, 130); }
  function mexe(i, o, toca) {                     /* volume, reverb, modo: so o cabecalho muda */
    const t = B.padAjusta(P.smp[i], o);
    P.poeSmp(i, t, true);
    if (toca) { clearTimeout(tempo); tempo = setTimeout(() => P.tocaSmp(i), 160); }
  }
  function daFonte(i) {                           /* a pagina foi recarregada: a fonte passa a ser o proprio sample */
    if (fonte[i] || !P.smp[i]) return fonte[i];
    const r = B.padPcm(P.smp[i]);
    fonte[i] = { pcm: r.pcm, sr: r.sr, dur: r.pcm.length / r.sr, ini: 0, fim: r.pcm.length / r.sr, tipo: P.smp[i].tipo || '', q: P.smp[i].q || 1, volta: 1 };
    return fonte[i];
  }
  async function importa(i, arq) {
    if (!arq) return;
    P.msg('Convertendo…', 60000);
    try {
      const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, SR, SR), a = await ctx.decodeAudioData(await arq.arrayBuffer());
      const n = Math.min(a.length, SR * 60), pcm = new Float32Array(n);
      for (let c = 0; c < a.numberOfChannels; c++) { const d = a.getChannelData(c); for (let k = 0; k < n; k++) pcm[k] += d[k] / a.numberOfChannels; }
      const tipo = novoTipo[i] || adivinha(arq.name) || 'STACK', T = TIPOS[tipo], [ini, fim] = pontas(pcm);
      const lim = 60 * 1024 / (T.taxa * (T.fmt === 2 ? 33 / 32 : 0.5));      /* comeca com no maximo 60 KB; a pessoa estica se quiser */
      const sobe = tipo === 'RISE' || tipo === 'REVERSE';                     /* nesses o auge e o fim: corta-se o comeco */
      fonte[i] = { pcm, sr: SR, dur: n / SR, ini: sobe ? Math.max(ini, fim - lim) : ini, fim: sobe ? fim : Math.min(fim, ini + lim), tipo, q: 1 };
      P.corSmp(i, T.cor);
      aplica(i, { nome: tipo, modo: T.modo, vol: T.vol, rev: T.rev, rt: T.rt, forca: T.forca || 0, cor: T.cor });
      P.msg(`${tipo} está no pad ${lugar(i)}: ${kbTxt(P.smp[i])}.` + (fim > ini + lim ? (sobe ? ' O áudio é longo e ficou só o final: ajuste as pontas no desenho.' : ' O áudio é longo e ficou só o começo: ajuste as pontas no desenho.') : ''), 7000);
      P.tocaSmp(i);
    } catch (e) { P.msg('Não consegui abrir este áudio: ' + (/^este /.test(e.message) ? e.message : 'formato que o navegador não lê'), 6000); }
  }
  function poeTipo(i, tipo) {
    novoTipo[i] = tipo;
    if (!P.smp[i]) { desenha(); return; }
    const T = TIPOS[tipo], f = daFonte(i), nome = P.smp[i].name;
    f.tipo = tipo;
    P.corSmp(i, T.cor);
    aplica(i, { nome: TIPOS[nome] ? tipo : nome, modo: T.modo, vol: T.vol, rev: T.rev, rt: T.rt, forca: T.forca || 0, cor: T.cor }, true);
  }

  /* ---------------------------------------------------------------- o desenho */
  function onda(cv, f) {
    const w = cv.width = Math.max(300, cv.clientWidth * (window.devicePixelRatio || 1)), h = cv.height, g = cv.getContext('2d'), x = f.pcm, a = f.ini / f.dur * w, b = f.fim / f.dur * w;
    let pk = 1e-6;
    for (const v of x) pk = Math.max(pk, Math.abs(v));
    g.clearRect(0, 0, w, h);
    for (let c = 0; c < w; c++) {
      const i0 = Math.floor(c / w * x.length), i1 = Math.max(i0 + 1, Math.floor((c + 1) / w * x.length)), p = Math.max(1, (i1 - i0) >> 6);
      let m = 0;
      for (let i = i0; i < i1; i += p) m = Math.max(m, Math.abs(x[i]));
      m = m / pk * (h / 2 - 6);
      g.fillStyle = c >= a && c <= b ? '#2ee670' : '#2f4138';
      g.fillRect(c, h / 2 - m, 1, Math.max(1, m * 2));
    }
    g.fillStyle = '#f4faf6';
    for (const [p, l] of [[a, 1], [b, -1]]) { g.fillRect(Math.max(0, Math.min(w - 3, p - 1.5)), 0, 3, h); g.beginPath(); g.moveTo(p, 0); g.lineTo(p + l * 14, 0); g.lineTo(p, 14); g.fill(); }
  }
  function corte(cv, i) {
    const f = fonte[i], em = (e) => { const r = cv.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * f.dur; };
    cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); const t = em(e); arrasta = Math.abs(t - f.ini) < Math.abs(t - f.fim) ? 'ini' : 'fim'; cv.onpointermove(e); };
    cv.onpointermove = (e) => {
      if (!arrasta || !cv.hasPointerCapture(e.pointerId)) return;
      const t = em(e), min = Math.min(0.03, f.dur);
      if (arrasta === 'ini') f.ini = Math.min(t, f.fim - min); else f.fim = Math.max(t, f.ini + min);
      onda(cv, f); $('sp_corte').textContent = `${seg(f.ini)} a ${seg(f.fim)}`;
    };
    cv.onpointerup = cv.onpointercancel = () => { if (arrasta) { arrasta = ''; logo(i, null, true); } };
  }
  function campo(rot, ctl, nota) { return el('label', { className: 'edc' }, el('span', {}, document.createTextNode(rot)), ctl, ...(nota ? [el('small', { className: 'sub', textContent: nota })] : [])); }
  function faixa(i, rot, chave, v) {
    const b = el('b', { textContent: v }), r = el('input', { type: 'range', min: 0, max: 100, value: v });
    r.oninput = () => { b.textContent = r.value; };
    r.onchange = () => mexe(i, { [chave]: +r.value }, true);
    const l = campo(rot, r); l.firstChild.append(b);
    return l;
  }
  function lista(ops, v, ao) { const s = el('select'); ops.forEach(([k, t]) => s.append(el('option', { value: k, textContent: t }))); s.value = String(v); s.onchange = () => ao(s.value); return s; }
  function desenha() {
    const ab = $('sp_pads'), ed = $('sp_ed'), t = P.smp[vez];
    ab.replaceChildren(...P.smp.map((s, i) => {
      const b = el('button', { className: 'catb' + (i === vez ? ' on' : '') }, el('b', { textContent: 'Pad ' + numero(i) + (i < B.NSPAD ? '' : ' embaixo') }), el('span', { textContent: s ? s.name + ' · ' + kbTxt(s) : 'sem sample' }));
      b.onclick = () => { vez = i; desenha(); if (P.smp[i]) P.tocaSmp(i); };
      return b;
    }));
    $('sp_bat').hidden = !P.bateFalta().length;
    $('sp_kit').hidden = !P.kitFalta();
    ed.replaceChildren();
    const tipo = (t && t.tipo) || novoTipo[vez], chips = el('div', { className: 'tam' });
    for (const [n] of B.SPAD) { const b = el('button', { textContent: n, className: n === tipo ? 'on' : '' }); b.setAttribute('translate', 'no'); b.onclick = () => poeTipo(vez, n); chips.append(b); }
    const arq = el('input', { type: 'file', accept: 'audio/*,.wav,.mp3,.flac,.ogg,.aif,.aiff', hidden: true }), i = vez;
    arq.onchange = () => importa(i, arq.files[0]);
    const pede = el('button', { className: t ? '' : 'forte', textContent: t ? 'Trocar o áudio' : 'Escolher o áudio' });
    pede.onclick = () => arq.click();
    if (!t) {
      /* o som que veio de fabrica neste lugar, para quem tirou e quer ele de volta */
      const fab = P.fabrica(i), volta = fab ? el('button', { textContent: 'Voltar o de fábrica: ' + fab }) : null;
      if (volta) volta.onclick = () => {
        const n = P.poeFabrica(i);
        if (n > 0) { fonte[i] = null; novoTipo[i] = ''; desenha(); P.tocaSmp(i); P.msg(`${fab} voltou para o pad ${lugar(i)}. Falta enviar para o teclado.`, 6000); }
        else P.msg(`${fab} não cabe. Tire um timbre ou use um piano menor.`, 7000);
      };
      ed.append(el('p', { className: 'rotulo', textContent: 'Que som é?' }), chips, el('p', { className: 'sub', textContent: 'O tipo já deixa o volume, o reverb e o tamanho no ponto. Se você não marcar, o site tenta descobrir pelo nome do arquivo.' }), el('div', { className: 'linha' }, pede, arq, ...(volta ? [volta] : [])));
      return;
    }
    const f = daFonte(vez), c = B.padLe(t), cv = el('canvas', { height: 130 });
    const ouve = el('button', { className: 'forte', textContent: 'Ouvir' }), para = el('button', { textContent: 'Parar' }), tira = el('button', { className: 'mini', textContent: 'Tirar do pad' });
    ouve.onpointerdown = () => { P.tocaSmp(i); addEventListener('pointerup', () => P.tocaSmp(i, false), { once: true }); };
    ouve.onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) P.tocaSmp(i); };
    para.onclick = () => window.Motor.send('padoff', B.padFw(i));
    tira.onclick = () => { fonte[i] = null; novoTipo[i] = ''; P.poeSmp(i, null, true); desenha(); };
    const nome = el('input', { type: 'text', maxLength: 11, value: t.name });
    nome.onchange = () => { mexe(i, { nome: nome.value.trim() || tipo || 'SAMPLE' }); desenha(); };
    const forca = el('input', { type: 'checkbox', checked: c.forca > 0 });
    forca.onchange = () => mexe(i, { forca: forca.checked ? 70 : 0 });
    const q = el('div', { className: 'tam' });
    QUAL.forEach(([v, n]) => { const b = el('button', { textContent: n, className: f.q === v ? 'on' : '' }); b.onclick = () => { f.q = v; logo(i, null, true); }; q.append(b); });
    const cores = el('div', { className: 'linha' });
    B.CORES.forEach((k, j) => { const b = el('button', { className: 'cor' + (P.corDe(i) === j ? ' on' : ''), title: k[0] }); b.style.background = k[1]; b.onclick = () => { P.corSmp(i, j); desenha(); }; cores.append(b); });
    ed.append(chips, cv,
      el('div', { className: 'linha', style: 'justify-content:space-between' }, el('span', { className: 'sub' }, 'Arraste as pontas para cortar: ', el('b', { id: 'sp_corte', textContent: `${seg(f.ini)} a ${seg(f.fim)}` })), el('span', { className: 'sub' }, 'Ocupa ', el('b', { textContent: kbTxt(t) }))),
      el('div', { className: 'linha' }, ouve, para, pede, arq, tira),
      el('div', { className: 'edgr' },
        el('div', { className: 'edcard' }, el('h4', { textContent: 'Som' }), faixa(i, 'Volume', 'vol', c.vol), faixa(i, 'Reverb', 'rev', c.rev),
          campo('Tipo de reverb', lista([['1', 'Gigante'], ['0', 'A sala do teclado (knob 5)']], c.rt, (v) => mexe(i, { rt: +v }, true)))),
        el('div', { className: 'edcard' }, el('h4', { textContent: 'Toque' }), campo('Quando eu bato no pad, toca', lista(MODOS, c.modo, (v) => { const era = c.modo === 3, vai = +v === 3; mexe(i, { modo: +v }); if (era !== vai) logo(i, { modo: +v }); })),
          el('label', { className: 'sub' }, forca, ' Bater mais forte toca mais alto')),
        el('div', { className: 'edcard' }, el('h4', { textContent: 'Nome, cor e tamanho' }), campo('Nome na tela', nome), cores, el('div', { className: 'edc' }, el('span', { textContent: 'Qualidade (a leve ocupa menos)' }), q))));
    onda(cv, f); corte(cv, i);
  }
  window.Samples = { mostra: (i) => { if (vez !== i) { vez = i; desenha(); } }, novo: () => { fonte.fill(null); novoTipo.fill(''); desenha(); }, importa, fonte };
  addEventListener('hashchange', () => { if (location.hash === '#timbres') desenha(); });
  addEventListener('resize', () => { const cv = cx.querySelector('canvas'); if (cv && fonte[vez] && cv.clientWidth) onda(cv, fonte[vez]); });
  /* arquivo solto em cima da caixa */
  cx.ondragover = (e) => { e.preventDefault(); };
  cx.ondrop = (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) importa(vez, e.dataTransfer.files[0]); };
  $('sp_batb').onclick = () => {
    const n = P.poeBateria();
    if (n > 0) { P.tudo(); desenha(); P.msg('Bateria nos pads de baixo. Falta enviar para o teclado.', 6000); }
    else if (n < 0) P.msg('A bateria não cabe. Tire um timbre ou use um piano menor.', 7000);
  };
  $('sp_kitb').onclick = () => {
    const n = P.poeKit();
    if (n > 0) { P.tudo(); window.Samples.novo(); P.msg('Os 8 sons de fábrica estão nos pads 13 a 16. Falta enviar para o teclado.', 6000); }
    else if (n < 0) P.msg('Os 8 sons não cabem. Tire um timbre ou use um piano menor.', 7000);
  };
  desenha();
})();
