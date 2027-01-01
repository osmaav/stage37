/* SPDX-License-Identifier: GPL-3.0-only */
/* A pagina: os 16 pads (2 bancos de 8; o 2 comeca vazio), a biblioteca, a importacao e o teclado para tocar. */
(function () {
  'use strict';
  const B = window.Banco, M = window.Motor, $ = (id) => document.getElementById(id);
  /* o modelo do teclado: cada um tem o seu firmware (fw/<pasta>/), a sua identidade no pacote e o seu espaco.
   * Pro, Elite e MKE-P37 sao a mesma placa com nomes diferentes. O FM-1 e outra placa: la o Stage 37 e um modulo de
   * som (as notas chegam pela entrada MIDI de outro teclado), sem modo controlador; o Bluetooth dele recebe as notas. */
  /* usb: o modelo le o pendrive (Pro, Elite e FM-1), com o PNO COMPACT de fabrica; pen: tem tambem os samples nos pads (Pro e Elite) */
  const MODELOS = {
    pro: { nome: 'SMK-37 Pro', curto: 'SMK-37', prod: 'SMK-37 Pro_490101', dir: '', board: 'smk37', max: B.BANK_MAX, usb: 1, pen: 1 },
    elite: { nome: 'SMK-37 Elite', curto: 'SMK-37', prod: 'SMK-37 Elite_490101', dir: 'elite/', board: 'smk37', max: B.BANK_MAX, usb: 1, pen: 1 },
    mke: { nome: 'MKE-P37', curto: 'MKE-P37', prod: 'MKE-P37_490101', dir: 'mke/', board: 'smk37', max: B.BANK_MAX_MKE },
    fm1: { nome: 'FM-1', curto: 'FM-1', prod: 'FM-1_490101', dir: 'fm1/', board: 'fm1', max: B.BANK_MAX_FM1, usb: 1 },
  };
  let modelo = 'pro';
  try { const m = localStorage.getItem('stage37.modelo'); if (MODELOS[m]) modelo = m; } catch (e) { /* sem memoria: fica o Pro */ }
  if (new URLSearchParams(location.search).has('fm1')) modelo = 'fm1';   /* link direto para o FM-1: .../?fm1 */
  const FM1 = () => modelo === 'fm1';
  const MD = () => MODELOS[modelo], bmax = () => MD().max;
  const piano = window.PIANO_B64 ? Uint8Array.from(atob(window.PIANO_B64), (c) => c.charCodeAt(0)) : null;
  const compacto = window.PIANO_COMPACTO_B64 ? Uint8Array.from(atob(window.PIANO_COMPACTO_B64), (c) => c.charCodeAt(0)) : null;
  /* onde o timbre fica, por escrito: pad no SMK-37, tecla branca no FM-1 (uma para cada timbre, 1 a 16) */
  const noPad = (i) => (FM1() ? 'na tecla ' + (i + 1) : 'no pad ' + (i + 1));
  const lib = B.library(piano, window.PALCO_FMINI, compacto);
  for (const e of window.PALCO_EXTRAS || [])     /* timbres gravados, ja convertidos (GeneralUser GS) */
    lib.push({ id: e.name, cat: e.cat, name: e.name, sub: e.sub, type: B.T.SAMPLE, icon: e.icon, fx: e.fx, data: Uint8Array.from(atob(e.b64), (c) => c.charCodeAt(0)) });
  { const k = lib.findIndex((t) => t.cat === 'Diversos');   /* bells, vozes e outros (novos.js), logo depois dos eletricos */
    lib.splice(k, 0, ...(window.PALCO_NOVOS || []).map((e) => ({ id: e.name, cat: e.cat, name: e.name, sub: e.sub, type: e.type, icon: e.icon, fx: e.fx, data: Uint8Array.from(atob(e.b64), (c) => c.charCodeAt(0)) }))); }
  const NP = 16;                                      /* pads 1 a 8: banco 1; 9 a 16: banco 2 (de fabrica: 4 timbres e os drum pads) */
  { const k = lib.findIndex((t) => t.name === 'PNO COMPACT') + 1 || 1;   /* os outros pianos, no mesmo motor do PIANO (pianos.js, feito por app/tools/medir_pianos.py) */
    lib.splice(k, 0, ...(window.PALCO_PIANOS || []).map((e) => ({ id: e.name, cat: 'Pianos', name: e.name, sub: e.sub, type: B.T.PIANO, icon: 0, fx: B.FX.WIDTH, data: Uint8Array.from(atob(e.b64), (c) => c.charCodeAt(0)) }))); }
  if (window.PALCO_FM128) lib.push(...B.fmFabrica(Uint8Array.from(atob(window.PALCO_FM128), (c) => c.charCodeAt(0))));
  const PADRAO = () => (MD().usb ? B.PADRAO_SMK : B.PADRAO);   /* Pro, Elite e FM-1: o PNO COMPACT no lugar do PIANO, para caber tudo */
  const pads = Array.from({ length: NP }, (_, i) => lib.find((t) => t.name === PADRAO()[i]) || null);
  /* os samples dos pads 13 a 16 (samples.js): ficam por cima do pad, no SMK-37; o FM-1 nao tem pads e nao recebe */
  /* 0 a 3: os pads de cima (13 a 16); 4 a 7: os de baixo, na mesma coluna. smpDe: a coluna inteira, do jeito que vai para o teclado
   * (o mesmo objeto enquanto nada muda: o motor da pagina compara) */
  const smp = Array(B.NSAMP).fill(null), junto = Array(B.NSPAD).fill(null).map(() => ({ a: null, b: null, r: null }));
  const smpDe = (i) => {
    if (FM1() || i < B.SPAD0 || i >= B.SPAD0 + B.NSPAD) return null;
    const j = junto[i - B.SPAD0], a = smp[i - B.SPAD0], b = smp[i - B.SPAD0 + B.NSPAD];
    if (j.a !== a || j.b !== b) { j.a = a; j.b = b; j.r = B.padJunta(a, b); }
    return j.r;
  };
  const padsFw = () => pads.map((t, i) => smpDe(i) || t);
  let vb = 0;                                         /* o banco que o desenho mostra: quase sempre o do pad escolhido */
  const selB = [0, 8];                                /* o ultimo pad escolhido de cada banco: a aba volta para ele */
  const FXN = ['Sem efeito', 'Chorus', 'Tremolo', 'Leslie', 'Abertura do estéreo', 'Ambiência', 'Shimmer'], FXD = [50, 45, 35, 0, 50, 60, 60];
  let sel = 0, cam = -1, ouvindo = null, sf2 = null, sf2nome = '', volP = 85, wPitch = 0, wMod = 0, ia = 0, ic = -1, noMotor = null, modoCtl = false, catAberta = null;
  let ctl = B.ctlPadrao();
  /* os presets do controlador (ate 8): ctl e sempre o mapa do que esta na tela; nome: o campo "Nome" */
  let ctls = [{ nome: '', ctl }], cpre = 0;
  const poeCtl = (c, nome) => { ctl = c; ctls[cpre].ctl = c; if (nome !== undefined) { ctls[cpre].nome = String(nome || '').slice(0, 40); $('mapanome').value = ctls[cpre].nome; } };
  const mapasFw = () => (ctls.length > 1 && !FM1() ? ctls : ctl);   /* o FM-1 nao tem modo controlador */
  const tam = () => B.sizeOf(padsFw(), FM1() ? 1 : ctls.length);
  let cb = { k: 0, f: 0, p: 0 }, cs = { g: 'pads', i: 0 };   /* controlador: o banco que o desenho mostra e o controle escolhido */
  const cores = Array(NP).fill(0);             /* a cor da luz de cada pad de timbre (B.CORES) */
  /* o Rhodes e o orgao trazem a sua peca do motor: o primeiro de cada um paga por ela, os outros nao */
  const custo = (t) => { const pr = pads.find((p) => p && p.type === t.type); return t.data.length + (B.MOTOR[t.type] && (!pr || pr === t) ? B.MOTOR[t.type] : 0); };
  const kb = (t) => { const n = custo(t); return n < 1024 ? 'menos de 1 KB' : (n / 1024 < 10 ? (n / 1024).toFixed(1) : Math.round(n / 1024)) + ' KB'; };

  function msg(t, ms = 3500) {
    const m = $('msg');
    m.textContent = t;
    m.style.display = 'block';
    clearTimeout(msg.t);
    msg.t = setTimeout(() => { m.style.display = 'none'; }, ms);
  }
  /* o motor recebe um banco de dois timbres: o que esta sendo tocado e a camada */
  function carregar() {
    const a = ouvindo || pads[sel], c = !ouvindo && cam >= 0 && cam !== sel ? pads[cam] : null;
    if (!a && !smp.some(Boolean)) { M.send('alloff'); return; }
    const cmds = [];
    if (a) {
      $('fxnome').textContent = FXN[a.fx];
      $('c_fx').value = FXD[a.fx];
      $('c_tone').value = a.tone >= 0 ? a.tone : 50;     /* o padrao de fabrica do timbre, como no teclado */
      $('c_tone2').value = c && c.tone >= 0 ? c.tone : 50;
      $('c_rev').value = a.rev >= 0 ? a.rev : 30;
      if (c) $('c_rev2').value = c.rev >= 0 ? c.rev : 30;
      $('l_tone2').style.display = c ? '' : 'none';
      $('l_rel').style.display = a.type === B.T.PIANO || (c && c.type === B.T.PIANO) ? '' : 'none';
      /* o motor recebe todos os pads de uma vez; trocar de timbre ou de layer so muda as partes, e as notas que estao soando nao cortam.
       * So recarrega (e ai corta) quando o conteudo dos pads muda ou ao ouvir um timbre da biblioteca. */
      ia = ouvindo ? 0 : sel; ic = c ? cam : -1;
      cmds.push(['part', 0, ia], ['part', 1, c ? ic : 255], ['fx', ia, FXD[a.fx] / 100], ['tone', ia, 0.5], ['level', 0, Math.pow(volP / 100, 2)], ['level', 1, Math.pow($('c_cam').value / 100, 2)],
        ['release', $('c_rel').value / 100], ['reverb2', 0, $('c_rev').value / 100], ['reverb2', 1, $('c_rev2').value / 100], ['leslie', +$('c_les').value], ['eq', 0, eqv[0]], ['eq', 1, eqv[1]], ['eq', 2, eqv[2]]);
      if (c) cmds.push(['fx', ic, FXD[c.fx] / 100], ['tone', ic, 0.5]);
    } else cmds.push(['part', 0, 255], ['part', 1, 255]);
    const lista = ouvindo ? padsFw().map((t, i) => (i === 0 ? a : smpDe(i))) : padsFw();
    if (!M.node) noMotor = null;                 /* som desligado: nada chegou ao motor */
    if (noMotor && lista.every((t, i) => t === noMotor[i])) cmds.forEach((m) => M.send(...m));
    else { noMotor = M.node ? lista : null; M.bank(B.buildBank(lista), cmds.concat([['oct', 0, +$('c_oct').value], ['oct', 1, +$('c_oct').value]])); }
  }
  /* a caixa que so aparece quando os timbres nao cabem: quanto falta e o que da para fazer */
  const pesados = () => {   /* o que mais ocupa a memoria: cada timbre grande; os Rhodes e os orgaos contam juntos, e os drum pads tambem */
    const r = [], soma = (k) => pads.reduce((n, t) => n + (t && t.type === k ? t.data.length : 0), B.MOTOR[k]);
    if (pads.some((t) => t && t.type === B.T.RHODES)) r.push(['Rhodes', soma(B.T.RHODES)]);
    if (pads.some((t) => t && t.type === B.T.ORGAN)) r.push(['Órgão', soma(B.T.ORGAN)]);
    pads.forEach((t, i) => { if (t && !B.MOTOR[t.type] && !smpDe(i)) r.push([t.name, t.data.length]); });
    const d = FM1() ? 0 : smp.reduce((n, t) => n + (t ? t.data.length : 0), 0);
    if (d) r.push(['Drum pads', d]);
    return r.filter((x) => x[1] >= 10240).sort((x, y) => y[1] - x[1]).slice(0, 5);
  };
  function espaco(cx, n) {
    const falta = n - bmax();
    cx.innerHTML = '';
    cx.hidden = falta <= 0;
    if (cx.hidden) return;
    const p = (t, c) => { const e = document.createElement('p'); if (c) e.className = c; e.textContent = t; cx.appendChild(e); };
    cx.className = 'espaco falta';
    p(`Não coube: passou ${Math.ceil(falta / 1024)} KB da memória do teclado.`, 'tit');
    p(`Usado: ${Math.round(n / 1024)} KB. O máximo é ${Math.round(bmax() / 1024)} KB.`);
    /* o PIANO sozinho ocupa quase metade: a troca pelo PNO COMPACT costuma resolver sem perder nada */
    const ip = pads.findIndex((t) => t && t.name === 'PIANO'), menor = ip < 0 ? null : lib.find((t) => t.name === 'PNO COMPACT');
    if (menor) {
      const b = document.createElement('button'), d = document.createElement('div');
      b.textContent = `Trocar o PIANO pelo PNO COMPACT (abre ${Math.floor((pads[ip].data.length - menor.data.length) / 1024)} KB)`;
      b.onclick = () => { pads[ip] = menor; tudo(); };
      d.className = 'linha'; d.style.marginBottom = '12px'; d.appendChild(b); cx.appendChild(d);
    }
    p('Os que mais ocupam: ' + pesados().map(([x, b]) => `${x} (${Math.round(b / 1024)} KB)`).join(', ') + '.');
    p(FM1() ? 'Tire um deles com o botão “Tirar desta tecla” ou troque por um menor.' : 'Tire um deles no × do pad ou troque por um menor.');
    if (pads.some((t) => t && (t.type === B.T.RHODES || t.type === B.T.ORGAN))) p('O primeiro Rhodes gasta 150 KB e o primeiro órgão, 65 KB. Do segundo em diante, menos de 1 KB cada.', 'peq');
    if (MD().usb) p('Os timbres grandes também podem ficar no pendrive e tocar de lá. A aba Pendrive mostra como.', 'peq');
  }
  function desenha() {
    const P = $('pads');
    P.innerHTML = '';
    pads.forEach((t, i) => {
      const d = document.createElement('div');
      d.className = 'pad' + (i === sel && !ouvindo ? ' sel' : '') + (i === cam ? ' cam' : '') + (t ? '' : ' vazio');
      d.innerHTML = `<div class="n">PAD ${i + 1}</div><div class="nome">${t ? t.name : 'livre'}</div><div class="tipo">${t ? B.TIPO[t.type] + ' · ' + kb(t) : 'não gasta memória'}</div>`;
      if (t) {
        const x = document.createElement('button');
        x.className = 'x'; x.textContent = '×'; x.title = 'Tirar do pad';
        x.onclick = (e) => { e.stopPropagation(); pads[i] = null; if (cam === i) cam = -1; tudo(); };
        d.appendChild(x);
      }
      d.onclick = () => { sel = i; ouvindo = null; tudo(); };
      P.appendChild(d);
    });
    const n = tam(), pc = n / bmax() * 100;
    $('uso').style.width = Math.min(100, pc) + '%';
    $('uso').className = pc > 100 ? 'cheio' : '';
    $('usotxt').textContent = `Espaço usado: ${Math.round(n / 1024)} de ${Math.round(bmax() / 1024)} KB` + (pc > 100 ? ' — não cabe' : '') + (pads.some((p) => p && p.type === 2) ? ' · Rhodes: 150 KB só no primeiro' : '') + (pads.some((p) => p && p.type === 4) ? ' · órgão: 65 KB só no primeiro' : '');
    $('baixar').disabled = pc > 100;
    espaco($('espaco'), n);
    /* a sugestao de sempre, junto dos samples: so enquanto o PIANO grande estiver num pad */
    { const i = pads.findIndex((t) => t && t.name === 'PIANO'), c = lib.find((t) => t.name === 'PNO COMPACT');
      $('sp_troca').hidden = i < 0 || !c;
      $('sp_bat').hidden = !bateFalta().length; $('sp_kit').hidden = !kitFalta();
      if (i >= 0 && c) { $('sp_trocab').textContent = `Trocar o PIANO pelo PNO COMPACT (abre ${Math.floor((pads[i].data.length - c.data.length) / 1024)} KB)`; $('sp_trocab').onclick = () => { pads[i] = c; tudo(); }; } }
    if (typeof medeSf2 === 'function') medeSf2();
    if (window.Palco && window.Palco.aoDesenhar) window.Palco.aoDesenhar();
    if (typeof smk === 'function') smk();
    if (typeof fmDes === 'function') fmDes();
    const C = $('camada');
    C.innerHTML = '<option value="-1">nenhuma</option>' + pads.map((t, i) => (t && i !== sel ? `<option value="${i}"${i === cam ? ' selected' : ''}>Pad ${i + 1}: ${t.name}</option>` : '')).join('');
    const L = $('lib');
    L.innerHTML = '';
    /* so as categorias, em caixinhas; clicar numa abre os timbres dela logo abaixo (uma por vez) */
    const cats = [...new Set(lib.map((t) => t.cat))].sort((a, b) => (a === 'Seus timbres') - (b === 'Seus timbres'));
    const cx = document.createElement('div');
    cx.className = 'cats';
    for (const c of cats) {
      const h = document.createElement('button');
      h.className = 'catb' + (c === catAberta ? ' on' : '');
      h.innerHTML = `<b>${c}</b><span>${((n) => n + (n === 1 ? " timbre" : " timbres"))(lib.filter((x) => x.cat === c).length)}</span>`;
      h.onclick = () => { catAberta = catAberta === c ? null : c; desenha(); };
      cx.appendChild(h);
    }
    L.appendChild(cx);
    if (cats.includes(catAberta)) {
      const g = document.createElement('div');
      g.className = 'lib';
      let grupo = '';
      for (const t of lib.filter((x) => x.cat === catAberta)) {
        if (t.grupo && t.grupo !== grupo) { grupo = t.grupo; const h = document.createElement('p'); h.className = 'olho grupo'; h.textContent = grupo; g.appendChild(h); }
        const d = document.createElement('div');
        d.className = 'item' + (ouvindo === t ? ' on' : '');
        d.title = FM1() ? 'Clique para ouvir este timbre, antes de pôr numa tecla' : 'Clique para tocar este timbre nas teclas, antes de pôr num pad';
        d.innerHTML = `<b>${t.name}</b><span>${t.sub || ''} · ${kb(t)}</span>`;
        d.onclick = (ev) => { if (!ev.target.closest('button')) escolher(t); };
        const bt = document.createElement('div'), p = document.createElement('button');
        bt.className = 'bt';
        p.className = 'mini'; p.textContent = 'Pôr ' + noPad(sel);
        p.onclick = () => { pads[sel] = t; ouvindo = null; tudo(); msg(`${t.name} está ${noPad(sel)}`); avisa('pad'); };
        bt.append(p);
        d.appendChild(bt);
        g.appendChild(d);
      }
      L.appendChild(g);
    }
  }
  function tudo() { desenha(); carregar(); controles(); }
  const temSmp = (b) => b === 1 && !FM1() && smp.some(Boolean);
  /* poe (ou tira, com null) o sample i (0 a 3 = pads 13 a 16, 4 a 7 = os de baixo deles); o timbre que estava la sai do pad */
  function poeSmp(i, t, quieto) {
    const p = B.SPAD0 + i % B.NSPAD;
    smp[i] = t;
    if (t) {
      pads[p] = null;
      if (cam === p) cam = -1;
      if (selB[1] === p) selB[1] = 8;
      if (sel === p) { const k = pads.findIndex(Boolean); sel = k < 0 ? 0 : k; }
      ouvindo = null;
    }
    tudo();
    if (!quieto) { vb = 1; smk(); }
  }
  /* a bateria de fabrica nos pads de baixo que estao vazios sob um sample (Pro e Elite). Devolve quantos entraram; -1: nao cabe */
  const bateFalta = () => (MD().pen && window.PALCO_SAMPLES ? [0, 1, 2, 3].filter((k) => smp[k] && !smp[k + B.NSPAD]) : []);
  function poeBateria() {
    const f = bateFalta(), S = window.PALCO_SAMPLES;
    f.forEach((k) => {
      const p = S.samples[k + B.NSPAD];
      smp[k + B.NSPAD] = { id: p.name, name: p.name, sub: 'Sample', cat: 'Samples', type: B.T_SPAD, icon: 5, fx: 0, tipo: p.tipo, q: +p.q || 1, data: ub64(p.b64) };
    });
    if (f.length && tam() > bmax()) { f.forEach((k) => { smp[k + B.NSPAD] = null; }); return -1; }
    return f.length;
  }
  /* o som de fabrica de um lugar so (0 a 7), para quem tirou um e quer ele de volta. fabrica: o nome dele ('' se nao ha);
   * poeFabrica devolve 1, ou -1 se nao cabe */
  const fabrica = (i) => { const S = MD().pen && window.PALCO_SAMPLES, p = S && S.samples[i]; return p ? p.name : ''; };
  function poeFabrica(i) {
    if (!fabrica(i)) return 0;
    const S = window.PALCO_SAMPLES, p = S.samples[i], lugar = B.SPAD0 + i % B.NSPAD, eraS = smp[i], eraT = pads[lugar];
    const t = { id: p.name, name: p.name, sub: 'Sample', cat: 'Samples', type: B.T_SPAD, icon: 5, fx: 0, tipo: p.tipo, q: +p.q || 1, data: ub64(p.b64) };
    smp[i] = t; pads[lugar] = null;
    const cabe = tam() <= bmax();
    smp[i] = eraS; pads[lugar] = eraT;
    if (!cabe) return -1;
    if (i < B.NSPAD) cores[lugar] = S.cores[i];
    poeSmp(i, t, true);
    return 1;
  }
  /* os 8 sons de fabrica nos pads 13 a 16 (4 em cima, 4 embaixo), so com esses lugares todos livres. Devolve quantos entraram; -1: nao cabe */
  const kitFalta = () => !!(MD().pen && window.PALCO_SAMPLES && !smp.some(Boolean) && !pads.slice(B.SPAD0, B.SPAD0 + B.NSPAD).some(Boolean));
  function poeKit() {
    if (!kitFalta()) return 0;
    const S = window.PALCO_SAMPLES, S0 = B.SPAD0;
    S.samples.slice(0, B.NSPAD).forEach((p, k) => { smp[k] = { id: p.name, name: p.name, sub: 'Sample', cat: 'Samples', type: B.T_SPAD, icon: 5, fx: 0, tipo: p.tipo, q: +p.q || 1, data: ub64(p.b64) }; });
    if (poeBateria() < 0 || tam() > bmax()) { smp.fill(null); return -1; }
    S.cores.forEach((c, k) => { cores[S0 + k] = c; });
    if (cam >= S0) cam = -1;
    if (sel >= S0) { const k = pads.findIndex(Boolean); sel = k < 0 ? 0 : k; }
    if (selB[1] >= S0) selB[1] = 8;
    return smp.filter(Boolean).length;
  }
  /* eles entram uma vez so em cada navegador: quem tirar, fica sem (e tem o botao para por de novo) */
  let aberto = false;                               /* so depois de ler o que estava guardado */
  function entregaKit() {
    if (!aberto || !MD().pen) return;
    try {
      let n = 0;
      if (!localStorage.getItem('stage37.smp4')) n = poeKit();
      if (!localStorage.getItem('stage37.bat') && smp.some(Boolean) && !smp.slice(B.NSPAD).some(Boolean)) n = poeBateria();   /* quem ficou com samples em cima e nada embaixo */
      if (n > 0) { tudo(); if (window.Samples) window.Samples.novo(); }
      localStorage.setItem('stage37.smp4', '1'); localStorage.setItem('stage37.bat', '1');
    } catch (e) { /* sem memoria: segue sem eles */ }
  }
  async function tocaSmp(i, on = true) {
    if (!smp[i]) return;
    if (!M.node) { if (!on) return; await ligar(); }
    M.send(on ? 'pad' : 'padup', B.padFw(i), 110);
    if (on) luzSmp(i);
  }
  /* a cor da luz: a do pad de cima fica em cores; a do de baixo, dentro do proprio sample */
  const corBaixo = (t) => Math.min(B.padLe(t).cor, B.CORES.length - 1);
  const corDe = (i) => (i < B.NSPAD ? cores[B.SPAD0 + i] : smp[i] ? corBaixo(smp[i]) : 0);
  function corSmp(i, c) {
    if (i < B.NSPAD) { cores[B.SPAD0 + i] = c; desenha(); } else if (smp[i]) poeSmp(i, B.padAjusta(smp[i], { cor: c }), true);
  }
  function luzSmp(i) {                              /* o pad do desenho pisca na batida */
    const d = $('dpads').children[i < B.NSPAD ? (B.SPAD0 + i) & 7 : B.padFw(i) - 8];
    if (vb === 1 && !modoCtl && d) { d.classList.add('on'); clearTimeout(luzSmp[i]); luzSmp[i] = setTimeout(() => { if (vb === 1 && !modoCtl) d.classList.remove('on'); }, 220); }
  }
  $('bancos').querySelectorAll('button').forEach((b) => { b.onclick = () => { const n = +b.dataset.b; if (n === vb) return; if (temSmp(n) || n === sel >> 3) { vb = n; smk(); return; } sel = selB[n]; ouvindo = null; tudo(); }; });
  async function ligar() {
    await M.start();
    estado();
    carregar();
  }
  /* o que o botao do topo diz: qual teclado MIDI esta tocando o site (o SMK-37 ou outro controlador) */
  function estado() {
    $('ligar').textContent = midiNome ? 'Teclado conectado' : 'Conectar teclado';
    $('ligar').classList.toggle('forte', !midiNome);
    $('status').innerHTML = midiNome ? `Tocando com <b>${midiNome}</b>` : midiPediu ? 'Nenhum teclado MIDI encontrado: ligue o cabo USB, ou toque com o mouse' : M.node ? 'Toque com o mouse, ou conecte o seu teclado' : 'Nenhum teclado conectado';
  }
  /* clicar no timbre da biblioteca: ele passa a tocar nas teclas (sem demonstracao), ate clicar num pad */
  async function escolher(t) {
    await ligar();
    ouvindo = t;
    tudo();
  }

  /* ---------------------------------------------------------------- teclado */
  const LO = 48, HI = 84, held = new Set();
  let midiNome = '', midiPediu = false;
  function nota(n, on, v = 96) {
    if (on === held.has(n)) return;
    if (on) held.add(n); else held.delete(n);
    if (!M.node) { if (on) ligar().then(() => M.send('on', n, v)); return; }
    M.send(on ? 'on' : 'off', n, v);
    const k = document.querySelector(`#tecl [data-n="${n}"]`);
    if (k) k.classList.toggle('on', on);
  }
  function teclado() {
    const T = $('tecl'), br = [];
    for (let n = LO; n <= HI; n++) if (![1, 3, 6, 8, 10].includes(n % 12)) br.push(n);
    const w = 100 / br.length;
    br.forEach((n, i) => {
      const k = document.createElement('div');
      k.className = 'w'; k.dataset.n = n; k.style.left = i * w + '%'; k.style.width = w + '%';
      T.appendChild(k);
      if ([0, 2, 5, 7, 9].includes(n % 12) && n < HI) {
        const p = document.createElement('div');
        p.className = 'b'; p.dataset.n = n + 1; p.style.left = (i + 0.68) * w + '%'; p.style.width = w * 0.64 + '%';
        T.appendChild(p);
      }
    });
    let cur = null;
    const at = (e) => { const el = document.elementFromPoint(e.clientX, e.clientY); return el && el.dataset.n ? +el.dataset.n : null; };
    const move = (e) => { const n = at(e); if (n !== cur) { if (cur !== null) nota(cur, false); cur = n; if (n !== null) nota(n, true); } };
    T.onpointerdown = (e) => { T.setPointerCapture(e.pointerId); move(e); };
    T.onpointermove = (e) => { if (e.buttons) move(e); };
    T.onpointerup = T.onpointercancel = () => { if (cur !== null) nota(cur, false); cur = null; };
    const PC = 'awsedftgyhujkolp;';
    const key = (e, on) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      const i = PC.indexOf(e.key.toLowerCase());
      if (i >= 0) { nota(60 + i, on); e.preventDefault(); }
    };
    addEventListener('keydown', (e) => key(e, true));
    addEventListener('keyup', (e) => key(e, false));
  }
  $('copiaend').onclick = () => { const b = $('copiaend'), u = location.origin + location.pathname, ok = () => { b.textContent = 'Endereço copiado'; }, nao = () => { b.textContent = u; }; if (navigator.clipboard) navigator.clipboard.writeText(u).then(ok, nao); else nao(); };
  const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);   /* o iPad se apresenta como Mac */
  function midi() {
    if (!navigator.requestMIDIAccess) { $('status').textContent = iOS ? 'Neste navegador dá para ouvir, montar os timbres e salvar o arquivo. Para instalar pelo iPhone ou iPad, abra o site no aplicativo MIDIWeb Browser, da App Store.' : 'Este navegador não fala com teclados MIDI: use o Chrome ou o Edge. Dá para tocar com o mouse.'; return; }
    navigator.requestMIDIAccess().then((acc) => {
      midiPediu = true;
      const liga = () => {
        midiNome = '';
        for (const i of acc.inputs.values()) {
          midiNome = midiNome || i.name;
          i.onmidimessage = (e) => {
            const [s, a, b] = e.data, c = s & 0xF0;
            if (c === 0x90 && b) nota(a, true, b);
            else if (c === 0x80 || c === 0x90) nota(a, false);
            else if (c === 0xB0 && a === 64) M.send('sus', b >= 64 ? 1 : 0);
            else if (c === 0xB0 && a === 1) { wMod = b / 127; M.send('mod', wMod); rodas(); }
            else if (c === 0xE0) { wPitch = ((a | b << 7) - 8192) / 8192; M.send('bend', wPitch * 2); rodas(); }
          };
        }
        estado();
      };
      acc.onstatechange = liga;
      liga();
    }, () => { $('status').textContent = 'O navegador não deixou usar MIDI: permita no cadeado ao lado do endereço.'; });
  }

  /* ---------------------------------------------------------------- o SMK-37 desenhado */
  /* mesmos comandos do firmware (app.c): pads de cima = timbre, de baixo = camada. Knobs no banco A: cutoff, ataque, release e
   * efeito do timbre, sala, velocity, (K7 livre), master; no banco B (KNOB BANK aceso): os quatro da camada, grave, medio, agudo, master.
   * Aqui so mexem os que a pagina consegue tocar (os outros ficam apagados, com o nome); o equalizador do site e so para ouvir. */
  const KNA = [['c_tone', 'Cutoff'], [null, 'Ataque'], ['c_rel', 'Release'], ['c_fx', 'Efeito'], [null, 'Sala'], [null, 'Velocity'], [null, 'Livre'], [null, 'Master']];
  const KNB = [['c_tone2', 'Cutoff'], [null, 'Ataque'], [null, 'Release'], [null, 'Efeito'], ['eq0', 'Grave'], ['eq1', 'Médio'], ['eq2', 'Agudo'], [null, 'Master']];
  let kbB = false;
  const eqv = [0, 0, 0];
  const KN = () => (kbB ? KNB : KNA);
  const kget = (n) => { const id = KN()[n][0]; return !id ? 0 : id[0] === 'e' && id[1] === 'q' ? (eqv[+id[2]] + 12) / 24 : val(id); };
  const kset = (n, v) => {
    const id = KN()[n][0];
    if (!id) return;
    if (id[0] !== 'e' || id[1] !== 'q') { poe(id, v); return; }
    const b = +id[2], d = Math.round(Math.max(0, Math.min(1, v)) * 24 - 12);
    if (d === eqv[b]) return;
    eqv[b] = d; M.send('eq', b, d); controles();
    msg(KNB[4 + b][1] + ': ' + (d > 0 ? '+' : '') + d + ' dB (o do teclado se ajusta no teclado; aqui é só para ouvir)', 3000);
  };
  const FD = [[null, 'Vol. 1'], ['c_cam', 'Vol. layer'], ['c_rev', 'Rev. 1'], ['c_rev2', 'Rev. layer']];
  const BT = ['ARP', 'NOTE REPEAT', 'SCALE', 'CHORD', 'GLOBE', 'BT', 'PATCH', 'PARA', 'FX', 'SEQ', 'SEQ PLAY', 'SEQ REC'];
  /* o que cada um faz no teclado de verdade (o desenho so explica; o manual conta o resto) */
  const BTAJ = {
    0: 'No teclado, um clique em ARP liga o arpejador e abre os ajustes. Outro clique sai, e ele continua ligado. Segurar 1,5 segundo desliga.',
    1: 'No teclado, um clique em NOTE REPEAT liga a repetição das notas que você segura e abre os ajustes. Outro clique sai, e ela continua ligada. Segurar 1,5 segundo desliga.',
    2: 'No teclado, um clique em SCALE liga a escala e abre os ajustes. Outro clique sai, e ela continua ligada. Segurar 1,5 segundo desliga.',
    3: 'No teclado, um clique em CHORD liga o acorde com uma tecla só e abre os ajustes. Outro clique sai, e ele continua ligado. Segurar 1,5 segundo desliga.',
    4: 'No teclado, GLOBE abre os ajustes de canais MIDI, pedal e sensibilidade das teclas. Apertar de novo sai.',
    5: 'No SMK-37 Pro e Elite, BT procura um teclado sem fio para tocar os timbres daqui. No modo controlador, segurar por 1 segundo liga e desliga o Bluetooth.',
    8: 'No teclado, FX abre a tela dos efeitos em 4 partes. Segurar 1 segundo solta todas as notas presas (pânico).',
    9: 'No SMK-37 Pro e Elite, SEQ abre e fecha a tela da porta USB: pendrive ou outro teclado MIDI.',
    10: 'No SMK-37 Pro e Elite, SEQ PLAY toca e para a música do pendrive.',
  };
  const val = (id) => (id ? +$(id).value : volP) / 100;
  const poe = (id, v) => {
    v = Math.round(Math.max(0, Math.min(1, v)) * 100);
    if (!id) { volP = v; M.send('level', 0, Math.pow(v / 100, 2)); } else { $(id).value = v; $(id).dispatchEvent(new Event('input')); }
    controles();
  };
  function arrasta(el, pega, poeV, solta) {         /* arrastar para cima aumenta */
    let y0 = 0, v0 = 0;
    el.onpointerdown = (e) => { el.setPointerCapture(e.pointerId); y0 = e.clientY; v0 = pega(); e.preventDefault(); };
    el.onpointermove = (e) => { if (e.buttons && el.hasPointerCapture(e.pointerId)) poeV(v0 + (y0 - e.clientY) / 90); };
    el.onpointerup = el.onpointercancel = () => { if (solta) solta(); };
  }
  function rodas() {
    $('r_pitch').firstChild.style.top = (50 - wPitch * 42) + '%';
    $('r_mod').firstChild.style.top = (92 - wMod * 84) + '%';
  }
  function controles() {
    if (FM1()) { fmDes(); return; }
    if (modoCtl) return;                          /* no modo controlador o desenho mostra os CC */
    const a = ouvindo || pads[sel], c = !ouvindo && cam >= 0 && cam !== sel ? pads[cam] : null;
    const age = kbB ? [!!c, false, false, false, true, true, true, false]
      : [!!a, false, !!a && (a.type === B.T.PIANO || (!!c && c.type === B.T.PIANO)), !!a && a.fx > 0, false, false, false, false];
    document.querySelectorAll('#knobs .kn').forEach((k, i) => {
      const [id, nome] = KN()[i];
      k.lastChild.textContent = !kbB && i === 3 && a && a.fx > 0 ? FXN[a.fx].split(' ')[0] : nome;
      k.classList.toggle('morto', !id || !age[i]);
      k.title = !kbB && i < 4 ? 'Do timbre (banco A)' : kbB && i < 4 ? 'Do layer (banco B)' : '';
      if (id) k.firstChild.style.transform = `rotate(${kget(i) * 270 - 135}deg)`;
    });
    const kb = document.querySelectorAll('#botoes2 button')[0];
    if (kb) kb.classList.toggle('on', kbB);
    document.querySelectorAll('#faders .fd').forEach((f, i) => { f.querySelector('i').style.top = (100 - val(FD[i][0]) * 100) + '%'; });
  }
  function tocaPad(i, s) {                          /* i: 0 a 7 o timbre, 8 a 15 o layer; s: o lugar (0 a 15) */
    if (i < 8) { sel = s; if (cam === s) cam = -1; ouvindo = null; tudo(); } else if (pads[s] && s !== sel) { cam = cam === s ? -1 : s; ouvindo = null; tudo(); } else if (s === sel) msg('O layer precisa ser um timbre diferente do principal.');
  }
  function smk() {
    const D = $('dpads');
    if (smk.sel !== sel) { smk.sel = sel; vb = sel >> 3; }   /* outro pad escolhido: o desenho vai para o banco dele */
    if (!D.children.length) {                        /* monta uma vez */
      for (let i = 0; i < 16; i++) {
        const d = document.createElement('div');
        d.className = 'dp' + (i < 8 ? '' : ' baixo');
        d.onclick = (e) => {
          if (modoCtl) { escolhe('pads', cb.p * 16 + i); return; }
          const s = (i & 7) + 8 * vb, q = smpDe(s);
          if (q) {                                  /* sample: quem toca e o apertar (embaixo); aqui, so o x */
            const k = s - B.SPAD0 + (i < 8 ? 0 : B.NSPAD);
            if (e.target.tagName === 'EM') poeSmp(k, null); else if ((i < 8 || smp[k]) && window.Samples) window.Samples.mostra(k);
            return;
          }
          if (e.target.tagName === 'EM') { pads[s] = null; if (cam === s) cam = -1; tudo(); return; }
          tocaPad(i, s);
        };
        d.onpointerdown = (e) => {
          const s = (i & 7) + 8 * vb;
          if (modoCtl || !smpDe(s) || e.target.tagName === 'EM') return;
          const k = s - B.SPAD0 + (i < 8 ? 0 : B.NSPAD);
          if (i >= 8 && !smp[k]) { M.send('padoff', s); return; }
          tocaSmp(k);
          const solta = () => { tocaSmp(k, false); removeEventListener('pointerup', solta); removeEventListener('pointercancel', solta); };
          addEventListener('pointerup', solta); addEventListener('pointercancel', solta);
        };
        D.appendChild(d);
      }
      KNA.forEach(([id, nome]) => {
        const k = document.createElement('div');
        const n = $('knobs').children.length;
        k.className = 'kn' + (id ? '' : ' morto'); k.innerHTML = `<u></u><div class="rot">${nome}</div>`;
        arrasta(k, () => kget(n), (v) => { if (!modoCtl) kset(n, v); });
        k.addEventListener('click', () => { if (modoCtl) escolhe('knobs', cb.k * 8 + n); });
        $('knobs').appendChild(k);
      });
      FD.forEach(([id, nome]) => {
        const f = document.createElement('div');
        const n = $('faders').children.length;
        f.className = 'fd'; f.innerHTML = `<div class="rot">${nome}</div><u><i></i></u>`;
        arrasta(f, () => val(id), (v) => { if (!modoCtl) poe(id, v); });
        f.addEventListener('click', () => { if (modoCtl) escolhe('faders', cb.f * 4 + n); });
        $('faders').appendChild(f);
      });
      BT.forEach((n, i) => {
        const b = document.createElement('button');
        b.textContent = n;
        b.onclick = () => {
          if (i === 6) { location.hash = modoCtl ? '#timbres' : '#controlador'; }   /* PATCH: a aba troca o modo, como no teclado */
          else if (BTAJ[i]) msg(BTAJ[i], 6000);
          else msg('Este botão ainda não tem função no firmware.');
        };
        $('botoes').appendChild(b);
      });
      ['KNOB BANK', 'FADER BANK', '<', '>', 'OCTAVE −', 'OCTAVE +'].forEach((n, i) => {
        const b = document.createElement('button');
        b.textContent = n;
        b.onclick = () => {
          if (i >= 4) {
            const o = $('c_oct'), k = Math.max(0, Math.min(o.options.length - 1, o.selectedIndex + (i === 5 ? 1 : -1)));
            if (k !== o.selectedIndex) { o.selectedIndex = k; o.dispatchEvent(new Event('change')); }
            smk();
          } else if (i >= 2) msg('No teclado, segurar as duas setas por 3 segundos volta o timbre ao de fábrica.', 5000);
          else if (modoCtl) { if (i === 0) cb.k ^= 1; else cb.f ^= 1; smk(); painelCtl(); }
          else if (i === 0) { kbB = !kbB; controles(); msg(kbB ? 'Banco B: knobs 1 a 4 no layer; 5, 6 e 7 são o equalizador (grave, médio e agudo).' : 'Banco A: knobs 1 a 4 no timbre; 5 sala, 6 velocity e 8 master. O transpose fica no GLOBE.', 5000); }
          else msg('No teclado, o FADER BANK escolhe quais knobs ficam na tela: 1 a 4 ou 5 a 8. Junto com o KNOB BANK, troca o banco dos pads.', 6000);
        };
        $('botoes2').appendChild(b);
      });
      painelCtl();
      $('r_pitch').addEventListener('click', () => { if (modoCtl) escolhe('rodas', 0); });
      $('r_mod').addEventListener('click', () => { if (modoCtl) escolhe('rodas', 1); });
      arrasta($('r_pitch'), () => wPitch / 2 + 0.5, (v) => { wPitch = Math.max(-1, Math.min(1, v * 2 - 1)); M.send('bend', wPitch * 2); rodas(); }, () => { wPitch = 0; M.send('bend', 0); rodas(); });
      arrasta($('r_mod'), () => wMod, (v) => { wMod = Math.max(0, Math.min(1, v)); M.send('mod', wMod); rodas(); });
      ['c_tone', 'c_tone2', 'c_rel', 'c_fx', 'c_rev', 'c_rev2', 'c_cam'].forEach((id) => $(id).addEventListener('input', controles));
      $('c_les').addEventListener('change', controles);
      rodas();
    }
    $('smk').classList.toggle('ctrl', modoCtl);
    $('corpad').style.display = modoCtl ? 'none' : '';
    $('ctlpanel').classList.toggle('on', modoCtl);
    document.querySelectorAll('#botoes button')[6].classList.toggle('on', modoCtl);   /* PATCH aceso no controlador */
    const oit = +$('c_oct').value / 12;
    if (modoCtl) {
      [...D.children].forEach((d, i) => {
        const v = cb.p * 16 + i, p = ctl.pads[v];
        d.className = 'dp' + (i < 8 ? '' : ' baixo') + (cs.g === 'pads' && cs.i === v ? ' sel' : '');
        d.style.boxShadow = 'inset 0 -5px 0 ' + B.CORES[p.cor | 0][1];
        d.innerHTML = `${v + 1}<small>${p.mode === 4 ? 'Custom' : p.mode === 3 ? 'PC ' + (p.num + 1) : p.mode ? 'CC ' + p.num : 'Note ' + p.num}</small><small>${['', 'Momentary', 'Toggle', 'Program', ''][p.mode]} ch ${p.ch + 1}</small>`;
        d.title = 'Clique para editar este pad';
      });
      document.querySelectorAll('#knobs .kn').forEach((k, i) => { const v = cb.k * 8 + i; k.lastChild.textContent = 'CC ' + ctl.knobs[v].cc; k.classList.toggle('morto', false); k.classList.toggle('sel', cs.g === 'knobs' && cs.i === v); k.firstChild.style.transform = ''; k.title = 'Clique para editar o knob ' + (v + 1); });
      document.querySelectorAll('#faders .fd').forEach((f, i) => { const v = cb.f * 4 + i; f.firstChild.textContent = 'CC ' + ctl.faders[v].cc; f.classList.toggle('sel', cs.g === 'faders' && cs.i === v); f.title = 'Clique para editar o fader ' + (v + 1); });
      $('r_pitch').classList.toggle('sel', cs.g === 'rodas' && cs.i === 0); $('r_mod').classList.toggle('sel', cs.g === 'rodas' && cs.i === 1);
      $('r_pitch').title = $('r_mod').title = 'Clique para escolher o canal desta roda';
      const b2 = document.querySelectorAll('#botoes2 button');
      b2[0].classList.toggle('on', cb.k === 1); b2[1].classList.toggle('on', cb.f === 1);
      $('visor').innerHTML = `<b>STAGE 37</b><strong style="font-size:13px">CONTROLADOR</strong><span>knobs ${cb.k + 1} · faders ${cb.f + 1}</span><span>pads ${cb.p + 1}</span><span>PATCH volta aos timbres</span>`;
      return;
    }
    document.querySelectorAll('#knobs .kn').forEach((k) => { k.classList.remove('sel'); });
    document.querySelectorAll('#faders .fd').forEach((f, i) => { f.firstChild.textContent = FD[i][1]; f.classList.remove('sel'); f.title = ''; });
    document.querySelectorAll('#botoes2 button').forEach((b, i) => { if (i < 2) b.classList.remove('on'); });
    $('r_pitch').classList.remove('sel'); $('r_mod').classList.remove('sel'); $('r_pitch').title = $('r_mod').title = '';
    [...D.children].forEach((d, i) => {
      const s = (i & 7) + 8 * vb, t = pads[s], top = i < 8, q = smpDe(s);
      if (q) {
        const k = s - B.SPAD0, m = smp[top ? k : k + B.NSPAD];
        d.className = 'dp smp' + (top || m ? '' : ' baixo');
        d.style.boxShadow = 'inset 0 -5px 0 ' + B.CORES[top || !m ? cores[s] : corBaixo(m)][1];
        d.innerHTML = `${s + 1}<small>${m ? m.name : top ? 'livre' : 'para'}</small>` + (m ? `<small>${kb(m)}</small><em title="Tirar do pad">×</em>` : '');
        d.title = m ? 'Sample do pad ' + (s + 1) + (top ? '' : ' de baixo') + ': clique para tocar' : top ? 'Pôr um sample no pad ' + (s + 1) : 'Para o sample do pad ' + (s + 1);
        return;
      }
      d.className = 'dp' + (top ? '' : ' baixo') + (t ? ' tem' : '') + (!ouvindo && (top ? sel === s : cam === s && cam !== sel) ? ' on' : '');
      d.style.boxShadow = t ? 'inset 0 -5px 0 ' + B.CORES[cores[s]][1] + (d.className.includes(' on') ? ', 0 0 14px ' + B.CORES[cores[s]][1] : '') : '';
      d.innerHTML = `${s + 1}<small>${top ? (t ? t.name : 'livre') : (t ? 'layer' : '')}</small>` + (top && t ? `<small>${custo(t) < 1024 ? '< 1 KB' : kb(t)}</small><em title="Tirar do pad">×</em>` : '');
      d.title = top ? 'Timbre do pad ' + (s + 1) : 'Layer: soma este timbre ao principal';
    });
    selB[sel >> 3] = sel;
    $('bancos').querySelectorAll('button').forEach((b) => { b.classList.toggle('on', +b.dataset.b === vb); });
    if (FM1()) {                                  /* as luzes do FM-1 nao tem cor para escolher */
      $('corpad').innerHTML = '';
    } else $('corpad').innerHTML = pads[sel] ? `<span class="sub">Cor da luz do pad ${sel + 1}:</span>` + B.CORES.map((k, j) => `<button class="cor${cores[sel] === j ? ' on' : ''}" data-c="${j}" title="${k[0]}" style="background:${k[1]}"></button>`).join('') : '';
    const a = ouvindo || pads[sel], c = !ouvindo && cam >= 0 && cam !== sel ? pads[cam] : null;
    $('visor').innerHTML = `<b>STAGE 37</b><strong>${a ? a.name : 'livre'}</strong><span>${ouvindo ? 'da biblioteca · toque nas teclas' : 'pad ' + (sel + 1) + (a ? ' · ' + B.TIPO[a.type] : '')}</span>` +
      `<span>${c ? '+ ' + c.name : 'sem layer'}</span><span>${a ? FXN[a.fx] : ''}${oit ? ' \u00B7 oitava ' + (oit > 0 ? '+' : '') + oit : ''}</span>`;
    controles();
  }

  /* ---------------------------------------------------------------- o FM-1 desenhado (painel_fm1.js)
   * mesmos comandos do firmware (input_fm1, app.c). O que a pagina consegue tocar funciona; o resto so se explica */
  const FMD = {
    MASTER: 'Volume geral do FM-1.', SELECT: 'Troca a página dos knobs 1 a 4: timbre, mistura e equalizador.',
    PRESETS: 'Passa os timbres um a um. Se houver um layer, ele continua.', ALGORITHM: 'Passa o layer um a um. Antes do primeiro, o layer fica desligado.',
    'OCT-': 'Desce uma oitava, até −2. Com SEL aceso, muda só o layer.', 'OCT+': 'Sobe uma oitava, até +2. Com SEL aceso, muda só o layer.',
    FX: 'Pânico: solta todas as notas presas.', SEL: 'Aceso, os knobs da página do timbre e a oitava ajustam o layer.',
    ENV: 'Segure 3 segundos: o timbre volta aos ajustes de fábrica.', LFO: 'Leslie do órgão: lento ou rápido.',
    EDIT: 'Troca a página dos knobs, como o SELECT.', GLO: 'Abre os ajustes gerais: canal MIDI, velocity, transpose e sala do reverb. De novo, sai.',
    HOME: 'Segura as notas, como um pedal sustain preso. De novo, solta.', SAVE: 'Segure 3 segundos: salva os ajustes do timbre.',
    ARP: 'Um clique liga o arpejador e abre os ajustes. Outro clique sai, e ele continua ligado. Segurar 1,5 segundo desliga.', SEQ: 'Um clique liga a repetição das notas que você segura e abre os ajustes. Outro clique sai, e ela continua ligada. Segurar 1,5 segundo desliga.',
    PLAY: 'Um clique liga a escala e abre os ajustes. Outro clique sai, e ela continua ligada. Segurar 1,5 segundo desliga.', REC: 'Um clique liga o acorde com uma tecla só e abre os ajustes. Outro clique sai, e ele continua ligado. Segurar 1,5 segundo desliga.',
    TELA: 'Mostra o timbre, o layer e o que os knobs 1 a 4 ajustam agora.', K: 'Os knobs 1 a 4 ajustam o que aparece embaixo, na tela. Arraste para cima e para baixo.',
    b: 'Uma tecla sozinha toca só aquele timbre. Duas juntas: a primeira é o timbre e a segunda entra como layer.', n: 'Esta tecla preta não tem função.',
    p2: 'Segure por 1 segundo para abrir o pendrive. SELECT escolhe, SAVE toca a música ou põe o timbre na tecla, e GLO sai.',
    p1: 'Segure por 1 segundo para abrir o Bluetooth. O FM-1 procura e mostra a lista na tela: escolha no SELECT e conecte no SAVE.',
  };
  const fmDesc = (n) => FMD[n] || (/^K/.test(n) ? FMD.K : /^b/.test(n) ? FMD.b : FMD.n);
  let fmP = null, fmPag = 0, fmEd = false, fmSoma = false;   /* fmSoma: a proxima tecla clicada entra como layer */
  /* os quatro knobs da pagina de agora: [o controle do site (null: volume 1; '': so no aparelho), nome, apagado] */
  function fmKn(i) {
    const a = ouvindo || pads[sel], c = !ouvindo && cam >= 0 && cam !== sel ? pads[cam] : null, ed = fmEd && !!c, t = ed ? c : a;
    if (fmPag === 0) return [[ed ? 'c_tone2' : 'c_tone', 'CUTOFF', !t], ['', 'ATAQUE', true],
      [t && t.type === B.T.PIANO && !ed ? 'c_rel' : '', 'RELEASE', !(t && t.type === B.T.PIANO && !ed)],
      [t && t.fx > 0 && !ed ? 'c_fx' : '', t && t.fx > 0 ? ['', 'CHORUS', 'TREMOLO', 'LESLIE', 'ESTÉREO', 'AMBIENTE', 'SHIMMER'][t.fx] : 'EFEITO', !(t && t.fx > 0 && !ed)]][i];
    if (fmPag === 1) return [[null, 'VOL 1', !a], ['c_cam', 'VOL 2', !c], ['c_rev', 'REV 1', !a], ['c_rev2', 'REV 2', !c]][i];
    return [['eq0', 'GRAVE'], ['eq1', 'MÉDIO'], ['eq2', 'AGUDO'], ['', '', true]][i];
  }
  function fmGira(n, d) {
    fmVe(n);
    if (n === 'SELECT') { if (Date.now() - (fmGira.t || 0) < 250) return; fmGira.t = Date.now(); fmPag = Math.max(0, Math.min(2, fmPag + Math.sign(d))); fmDes(); return; }
    if (n === 'PRESETS' || n === 'ALGORITHM') { if (Date.now() - (fmGira.t || 0) < 250) return; fmGira.t = Date.now(); fmPassa(n, Math.sign(d)); return; }
    if (n[0] !== 'K') return;
    const [id, , morto] = fmKn(+n[1] - 1);
    if (id === '' || morto) return;
    if (id && /^eq/.test(id)) {
      const b = +id[2], v = Math.max(-12, Math.min(12, eqv[b] + Math.sign(d)));
      if (v !== eqv[b]) { eqv[b] = v; M.send('eq', b, v); fmDes(); }
    } else poe(id, val(id) + d * 0.02);
  }
  function fmPassa(n, d) {                          /* PRESETS: o timbre seguinte; ALGORITHM: o layer (passa por "desligado") */
    let s = n === 'PRESETS' ? sel : cam, k;
    for (k = 0; k <= NP; k++) {
      s += d;
      if (n === 'PRESETS') s = (s + NP) % NP; else if (s < -1) s = NP - 1; else if (s >= NP) s = -1;
      if (s < 0 || (pads[s] && s !== (n === 'PRESETS' ? cam : sel) && !(FM1() && fmOrg(s, n === 'PRESETS' ? cam : sel)))) break;
    }
    if (n === 'PRESETS') { if (s >= 0 && pads[s]) sel = s; } else cam = s;
    ouvindo = null; tudo();
  }
  function fmVe(n) { const t = fmDesc(n); const e = $('fmdiz'); if (e.lastChild.textContent !== t) { e.firstChild.textContent = /^[bp]\d/.test(n) ? (n[0] === 'b' ? 'Tecla branca ' : 'Tecla preta ') + n.slice(1) : n[0] === 'K' && n.length === 2 ? 'KNOB ' + n[1] : n === 'TELA' ? 'Tela' : n; e.lastChild.textContent = t; } }
  const fmOrg = (a, b) => pads[a] && pads[b] && pads[a].type === B.T.ORGAN && pads[b].type === B.T.ORGAN;
  /* no aparelho sao duas teclas juntas; aqui, o botao Somar um layer (ou Shift) e a segunda tecla */
  function fmTecla(s, junto) {
    if (junto && s !== sel) {
      if (!pads[s]) { msg('Esta tecla está livre. Escolha uma que tenha timbre.'); return; }
      if (fmOrg(s, sel)) { msg('Só um órgão por vez: escolha outro timbre para o layer.'); return; }
      cam = s;
    } else if (junto) { msg('Escolha outra tecla: o layer é um segundo timbre.'); return; } else { sel = s; cam = -1; }
    fmSoma = false; ouvindo = null; tudo();
  }
  function fmBotoes() {                             /* a linha embaixo do painel: a tecla escolhida e o que fazer com ela */
    const E = $('fmacoes'), t = pads[sel], c = !ouvindo && cam >= 0 && cam !== sel ? pads[cam] : null;
    const bt = (txt, f, on) => { const b = document.createElement('button'); b.className = on ? 'on' : ''; b.textContent = txt; b.onclick = f; E.append(b); };
    E.replaceChildren(Object.assign(document.createElement('b'), { textContent: fmSoma ? 'Agora clique na tecla do segundo timbre.' : t ? `Tecla ${sel + 1}: ${t.name}, ${kb(t)}` : 'Esta tecla está livre. Escolha um timbre na biblioteca, aqui embaixo.' }));
    if (!t) return;
    if (fmSoma) bt('Cancelar', () => { fmSoma = false; fmDes(); });
    else if (c) bt('Tirar o layer', () => { cam = -1; tudo(); });
    else bt('Somar um layer', () => { fmSoma = true; fmDes(); });
    if (!fmSoma) bt('Tirar desta tecla', () => { pads[sel] = null; cam = -1; ouvindo = null; tudo(); });
  }
  function fmAo(n, ev) {
    fmVe(n);
    const k = +n.slice(1);
    if (/^b\d/.test(n)) fmTecla(k - 1, fmSoma || !!(ev && ev.shiftKey));
    else if (n === 'SELECT' || n === 'EDIT') { fmPag = (fmPag + 1) % 3; fmDes(); }
    else if (n === 'PRESETS' || n === 'ALGORITHM') fmPassa(n, 1);
    else if (n === 'SEL') { if (cam < 0) msg('Some um layer antes: duas teclas juntas no FM-1, ou o botão Somar um layer aqui.'); else { fmEd = !fmEd; fmDes(); } }
    else if (n === 'LFO') { $('c_les').value = $('c_les').value === '1' ? '0' : '1'; $('c_les').dispatchEvent(new Event('change')); fmDes(); }
    else if (n === 'FX') { held.clear(); M.send('alloff'); document.querySelectorAll('#tecl .on').forEach((x) => x.classList.remove('on')); }
    else if (n === 'OCT-' || n === 'OCT+') {
      const o = $('c_oct'), j = Math.max(0, Math.min(o.options.length - 1, o.selectedIndex + (n === 'OCT+' ? 1 : -1)));
      if (j !== o.selectedIndex) { o.selectedIndex = j; o.dispatchEvent(new Event('change')); }
      fmDes();
    }
  }
  function fmDes() {
    if (!FM1() || !window.PainelFM1) return;
    if (!fmP) { fmP = window.PainelFM1.cria($('fmp'), { ao: fmAo, ve: fmVe, gira: fmGira }); window.PainelFM1.cria($('fmmapa'), { mapa: true }); }
    const a = ouvindo || pads[sel], c = !ouvindo && cam >= 0 && cam !== sel ? pads[cam] : null, oit = +$('c_oct').value / 12;
    if (!c) fmEd = false;
    if (!pads[sel]) fmSoma = false;
    fmBotoes();
    fmP.poe({ pagina: fmPag, timbres: pads.map((t) => t && t.name), sel: ouvindo ? -1 : sel, cam: c ? cam : -1,
      acesos: [fmEd && 'SEL', $('c_les').value === '1' && 'LFO', oit < 0 && 'OCT-', oit > 0 && 'OCT+'].filter(Boolean),
      tela: { nome: a ? a.name : 'LIVRE', sub: a ? a.sub || B.TIPO[a.type] : '', layer: c ? c.name : '', oit: oit ? 'OITAVA ' + (oit > 0 ? '+' : '') + oit : '',
        knobs: [0, 1, 2, 3].map((i) => { const [id, rot, morto] = fmKn(i), eq = id && /^eq/.test(id), v = !rot ? 0 : id === '' ? 0 : eq ? (eqv[+id[2]] + 12) / 24 : val(id);
          return [v, !rot ? '' : id === '' ? '–' : eq ? (eqv[+id[2]] > 0 ? '+' : '') + eqv[+id[2]] : String(Math.round(v * 100)), rot, morto]; }) } });
  }

  /* o painel do modo controlador, no jeito do Midi Suite: clique no controle do desenho e edite aqui */
  const TIPOS = ['Note', 'Momentary', 'Toggle', 'Program', 'Custom'];
  function escolhe(g, i) { cs = { g, i }; painelCtl(); smk(); const e = $('ctl_ed'); if (e && e.getBoundingClientRect().top > innerHeight) e.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
  function abasPreset() {
    $('ctl_pres').innerHTML = ctls.map((p, i) => `<button class="mini${i === cpre ? ' on' : ''}" data-pre="${i}"><b>${i + 1}</b> <span translate="no"></span></button>`).join('') +
      (ctls.length < B.MAX_CTL ? '<button class="mini" data-pre="novo">+ Novo preset</button>' : '');
    ctls.forEach((p, i) => { $('ctl_pres').children[i].lastChild.textContent = p.nome || ''; });
    $('ctl_apaga').disabled = ctls.length < 2;
    $('ctl_copia').disabled = ctls.length >= B.MAX_CTL;
  }
  function vaiPreset(i) { cpre = Math.max(0, Math.min(ctls.length - 1, i)); ctl = ctls[cpre].ctl; $('mapanome').value = ctls[cpre].nome; painelCtl(); smk(); }
  const maisPreset = (p) => { if (ctls.length < B.MAX_CTL) { ctls.push(p); vaiPreset(ctls.length - 1); tudo(); } };
  $('ctl_pres').onclick = (e) => { const b = e.target.closest('button[data-pre]'); if (!b) return; if (b.dataset.pre === 'novo') maisPreset({ nome: '', ctl: B.ctlPadrao() }); else vaiPreset(+b.dataset.pre); };
  $('ctl_copia').onclick = () => maisPreset({ nome: '', ctl: JSON.parse(JSON.stringify(ctl)) });
  $('ctl_apaga').onclick = () => {
    if (ctls.length < 2 || !confirm(`Apagar o preset ${cpre + 1}${ctls[cpre].nome ? ' (' + ctls[cpre].nome + ')' : ''}?`)) return;
    ctls.splice(cpre, 1); vaiPreset(cpre); tudo();
  };
  $('mapanome').addEventListener('input', () => { ctls[cpre].nome = $('mapanome').value.slice(0, 40); abasPreset(); });
  function painelCtl() {
    abasPreset();
    const num = (v, f, min = 0, max = 127, ph = '') => `<input type="number" min="${min}" max="${max}" value="${v}" data-f="${f}"${ph ? ` placeholder="${ph}"` : ''}>`;
    const cmp = (rot, html, dica) => `<label class="cmp"><span>${rot}</span>${html}${dica ? `<em>${dica}</em>` : ''}</label>`;
    const aba = (x, v, txt) => `<button class="mini${cb[x] === v ? ' on' : ''}" data-banco="${x}" data-v="${v}">${txt}</button>`;
    $('ctl_bancos').innerHTML = `<span class="sub">Pads</span>${aba('p', 0, '1 a 16')}${aba('p', 1, '17 a 32')}<span class="sub">Knobs</span>${aba('k', 0, '1 a 8')}${aba('k', 1, '9 a 16')}<span class="sub">Faders</span>${aba('f', 0, '1 a 4')}${aba('f', 1, '5 a 8')}`;
    const o = cs.g === 'rodas' ? ctl.rodas : ctl[cs.g][cs.i];
    const canalR = (v, f) => `<select data-f="${f}"><option value="-1"${v < 0 ? ' selected' : ''}>O das teclas</option>${Array.from({ length: 16 }, (_, k) => `<option value="${k}"${v === k ? ' selected' : ''}>${k + 1}</option>`).join('')}</select>`;
    let h;
    if (cs.g === 'rodas') {
      h = cs.i === 0 ? `<h4>Pitch <span class="sub">a roda da esquerda</span></h4><div class="cmps">${cmp('Canal', canalR(o.pch, 'pch'), 'O das teclas: segue o canal escolhido com GLOBE')}</div>`
        : `<h4>Modulation <span class="sub">a roda da direita</span></h4><div class="cmps">${cmp('Canal', canalR(o.mch, 'mch'), 'O das teclas: segue o canal escolhido com GLOBE')}${cmp('CC', num(o.mcc, 'mcc'), '1 é o modulation normal')}</div>`;
    } else if (cs.g === 'pads') {
      const p = o, j = cs.i & 15;
      h = `<h4>Pad ${cs.i + 1} <span class="sub">banco ${(cs.i >> 4) + 1} · ${j < 8 ? 'fileira de cima' : 'fileira de baixo'}</span></h4><div class="cmps">` +
        cmp('Tipo', `<select data-f="mode">${TIPOS.map((t, k) => `<option value="${k}"${p.mode === k ? ' selected' : ''}>${t}</option>`).join('')}</select>`) +
        cmp('Canal', num(p.ch + 1, 'ch', 1, 16));
      if (p.mode === 0) h += cmp('Nota', num(p.num, 'num'), 'força fixa 100');
      else if (p.mode === 1) h += cmp('CC', num(p.num, 'num')) + cmp('Apertado', num(p.v2, 'v2')) + cmp('Solto', num(p.v1, 'v1'));
      else if (p.mode === 2) h += cmp('CC', num(p.num, 'num')) + cmp('Ligado', num(p.v2, 'v2')) + cmp('Desligado', num(p.v1, 'v1'));
      else if (p.mode === 3) h += cmp('Programa', num(p.num + 1, 'num', 1, 128)) + cmp('MSB', num(p.msb >= 0 ? p.msb : '', 'msb', 0, 127, '–'), 'vazio: não manda') + cmp('LSB', num(p.lsb >= 0 ? p.lsb : '', 'lsb', 0, 127, '–'));
      else {
        const x = B.hexBytes(p.hex), fim = x && x.length && x[0] === 0xF0 && x[x.length - 1] !== 0xF7;
        h += `<label class="cmp largo"><span>Mensagem</span><input type="text" data-f="hex" value="${String(p.hex).replace(/"/g, '')}" placeholder="F0 7F 7F 06 02 F7" spellcheck="false"><em class="${!x || fim ? 'erro' : ''}">${!x ? 'Use pares hexadecimais separados por espaço, até 16 bytes.' : fim ? 'Um SysEx começa com F0 e termina com F7.' : x.length ? x.length + (x.length > 1 ? ' bytes, mandados ao apertar' : ' byte, mandado ao apertar') : 'Escreva os bytes em hexadecimal.'}</em></label>`;
      }
      h += `</div><div class="cores"><span class="sub">Cor da luz</span>${B.CORES.map((c, k) => `<button class="cor${(p.cor | 0) === k ? ' on' : ''}" data-cor="${k}" title="${c[0]}" style="background:${c[1]}"></button>`).join('')}</div>`;
    } else {
      const nome = cs.g === 'knobs' ? 'Knob' : 'Fader', por = cs.g === 'knobs' ? 8 : 4;
      h = `<h4>${nome} ${cs.i + 1} <span class="sub">banco ${Math.floor(cs.i / por) + 1}${cs.g === 'knobs' && cs.i % 8 === 4 ? ' · no modo timbres é a sala do reverb' : ''}</span></h4><div class="cmps">` +
        cmp('CC', num(o.cc, 'cc')) + cmp('Canal', num(o.ch + 1, 'ch', 1, 16)) + cmp('Mínimo', num(o.lo, 'lo')) + cmp('Máximo', num(o.hi, 'hi'), o.lo > o.hi ? 'invertido' : '') + '</div>';
    }
    $('ctl_ed').innerHTML = h;
    $('ctl_ped').value = ctl.ped;
    const ex = ctl.exp;
    $('ctl_exp').innerHTML = ctl.ped === 3 ? `<div class="cmps">${cmp('CC', num(ex.cc, 'ecc'), '11 é o de expressão')}${cmp('Canal', canalR(ex.ch, 'ech'))}${cmp('Mínimo', num(ex.lo, 'elo'))}${cmp('Máximo', num(ex.hi, 'ehi'), ex.lo > ex.hi ? 'invertido' : '')}</div>` +
      '<p class="sub">Depois de ligar o teclado, pise até o fim e solte até o fim uma vez: ele aprende até onde o seu pedal vai. Se funcionar ao contrário, troque o mínimo pelo máximo.</p>' : '';
    $('ctl_toque').value = ctl.toque;
  }
  $('ctlpanel').addEventListener('change', (e) => {
    const f = e.target.dataset.f;
    if (!f) return;
    if (f === 'ped' || f === 'toque') { ctl[f] = +e.target.value; if (f === 'ped') painelCtl(); smk(); return; }
    if (f === 'ech') { ctl.exp.ch = +e.target.value; smk(); return; }
    if (f === 'ecc' || f === 'elo' || f === 'ehi') { const v = Math.max(0, Math.min(127, Math.round(+e.target.value) || 0)); ctl.exp[{ ecc: 'cc', elo: 'lo', ehi: 'hi' }[f]] = v; e.target.value = v; painelCtl(); smk(); return; }
    if (f === 'pch' || f === 'mch') { ctl.rodas[f] = +e.target.value; smk(); return; }
    if (f === 'mcc') { const v = Math.max(0, Math.min(127, Math.round(+e.target.value) || 0)); ctl.rodas.mcc = v; e.target.value = v; smk(); return; }
    const o = ctl[cs.g][cs.i];
    if (f === 'hex') { o.hex = e.target.value.slice(0, 64); painelCtl(); smk(); return; }
    let v = Math.round(+e.target.value) || 0;
    if (f === 'mode') { o.mode = v; painelCtl(); smk(); return; }
    if (f === 'ch') { v = Math.max(1, Math.min(16, v)); o.ch = v - 1; }
    else if (f === 'msb' || f === 'lsb') { if (e.target.value === '') { o[f] = -1; smk(); return; } v = Math.max(0, Math.min(127, v)); o[f] = v; }   /* vazio: nao manda */
    else if (f === 'num' && o.mode === 3) { v = Math.max(1, Math.min(128, v)); o.num = v - 1; }                 /* programa 1..128 na tela */
    else { v = Math.max(0, Math.min(127, v)); o[f] = v; }
    e.target.value = v;
    if (f === 'lo' || f === 'hi') painelCtl();
    smk();
  });
  $('ctlpanel').addEventListener('click', (e) => {
    const c = e.target.closest('button[data-cor]'), bb = e.target.closest('button[data-banco]');
    if (c) { ctl.pads[cs.i].cor = +c.dataset.cor; painelCtl(); smk(); }
    if (bb) {
      const x = bb.dataset.banco, v = +bb.dataset.v, g = { p: 'pads', k: 'knobs', f: 'faders' }[x], n = { p: 16, k: 8, f: 4 }[x];
      cb[x] = v;
      cs = { g, i: v * n + (cs.g === g ? cs.i % n : 0) };
      painelCtl(); smk();
    }
  });
  $('corpad').onclick = (e) => { const b = e.target.closest('button.cor'); if (b) { cores[sel] = +b.dataset.c; smk(); } };
  $('ctlpad').onclick = () => { poeCtl(B.ctlPadrao()); painelCtl(); smk(); msg('Mapa inicial do site de volta na tela. O teclado só muda quando você enviar.', 5000); };

  /* ---------------------------------------------------------------- importar */
  const novo = (t) => { lib.push(t); catAberta = t.cat; return t; };   /* o que chega de fora ja aparece aberto */
  const depois = (fn) => setTimeout(fn, 30);           /* deixa a mensagem aparecer antes da conta pesada */
  $('f_syx').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const v = B.syxParse(await f.arrayBuffer());
    if (!v.length) { msg('Não achei timbres de DX7 neste arquivo.'); return; }
    v.forEach((t) => { t.cat = 'Seus timbres'; novo(t); });
    desenha();
    msg(`${v.length} timbres de DX7 entraram em "Seus timbres".`);
  };
  function listaSf2() {
    const q = $('sf2busca').value.toLowerCase(), L = $('sf2lista');
    L.innerHTML = sf2.presets.filter((p) => p.name.toLowerCase().includes(q)).map((p) => `<option value="${p.i}">${String(p.bank).padStart(3, '0')}:${String(p.preset).padStart(3, '0')}  ${p.name}</option>`).join('');
  }
  $('f_sf2').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    msg('Lendo o SF2…', 60000);
    try {
      sf2 = B.sf2Parse(await f.arrayBuffer());
      sf2nome = f.name;
      $('sf2box').style.display = 'block';
      medeSf2();
      listaSf2();
      msg(`${sf2.presets.length} timbres em ${f.name}. Escolha um e clique em Converter.`);
    } catch (err) { msg('Não consegui ler: ' + err.message, 6000); }
  };
  $('sf2busca').oninput = listaSf2;
  /* medidor: o que os 8 pads ja ocupam (verde) mais o timbre que vai ser convertido (branco) dentro da memoria do teclado */
  function medeSf2() {
    const usado = tam(), novoKb = +$('sf2kb').value, tot = bmax(), sobra = tot - usado - novoKb * 1024, cheio = sobra < 0;
    $('sf2kbt').textContent = novoKb + ' KB';
    $('sf2uso').style.width = Math.min(100, usado / tot * 100) + '%';
    $('sf2novo').style.width = Math.max(0, Math.min(100 - usado / tot * 100, novoKb * 1024 / tot * 100)) + '%';
    $('sf2novo').className = cheio ? 'cheio' : '';
    $('sf2mem').innerHTML = `Memória do teclado: ${Math.round(tot / 1024)} KB · ${FM1() ? 'seus timbres' : 'seus pads'} usam ${Math.round(usado / 1024)} KB · este timbre ${novoKb} KB · ` +
      (cheio ? `<b style="color:var(--alerta)">passa ${Math.round(-sobra / 1024)} KB: diminua o tamanho ou tire um timbre de ${FM1() ? 'uma tecla' : 'um pad'}</b>` : `<b>sobram ${Math.round(sobra / 1024)} KB</b>`);
    document.querySelectorAll('#sf2tam button').forEach((b) => b.classList.toggle('on', +b.dataset.kb === novoKb));
  }
  $('sf2kb').oninput = medeSf2;
  $('sf2max').onclick = () => {                 /* o maior tamanho que cabe com os pads de agora (o controle vai de 20 a 415, de 5 em 5) */
    const livre = Math.floor((bmax() - tam()) / 1024 / 5) * 5 - 5;
    if (livre < 20) { msg(FM1() ? 'Não sobra espaço: tire um timbre de uma tecla (botão “Tirar desta tecla”) para abrir memória.' : 'Não sobra espaço: tire um timbre de um pad (o × no canto) para abrir memória.', 6000); return; }
    $('sf2kb').value = Math.min(415, livre);
    medeSf2();
  };
  document.querySelectorAll('#sf2tam button').forEach((b) => { b.onclick = () => { $('sf2kb').value = b.dataset.kb; medeSf2(); }; });
  document.querySelectorAll('.tam.fim button').forEach((b) => { b.onclick = () => { b.parentNode.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); }; });
  const fim = (id) => +(document.querySelector('#' + id + ' button.on') || { dataset: { t: 0 } }).dataset.t;
  $('aukb').oninput = () => { $('aukbt').textContent = $('aukb').value + ' KB'; };
  $('sf2conv').onclick = () => {
    const i = +$('sf2lista').value;
    if (!sf2 || !$('sf2lista').value) { msg('Escolha um timbre da lista.'); return; }
    msg('Convertendo…', 60000);
    depois(() => {
      try {
        const t = novo(B.comRelease(B.sf2Convert(sf2, i, +$('sf2kb').value, 2, fim('sf2am')), fim('sf2fim')));
        const z = t.info;
        msg(`${t.name}: ${kb(t)}, ${z.length} ${z.length > 1 ? 'regiões' : 'região'} (${[...new Set(z.map((x) => x.kind))].join(', ')}). Ouça antes de pôr ${FM1() ? 'na tecla' : 'no pad'}.`, 7000);
        escolher(t);
      } catch (err) { msg('Não deu para converter: ' + err.message, 6000); }
    });
  };
  $('f_au').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    msg('Convertendo…', 60000);
    try {
      const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100, 44100), a = await ctx.decodeAudioData(await f.arrayBuffer());
      const pcm = new Float32Array(a.length);
      for (let c = 0; c < a.numberOfChannels; c++) { const d = a.getChannelData(c); for (let i = 0; i < a.length; i++) pcm[i] += d[i] / a.numberOfChannels; }
      let i0 = 0, pk = 0;
      for (let i = 0; i < pcm.length; i++) pk = Math.max(pk, Math.abs(pcm[i]));
      while (i0 < pcm.length && Math.abs(pcm[i0]) < pk * 0.02) i0++;        /* tira o silencio do comeco */
      const t = novo(B.comRelease(B.audioToTimbre(pcm.subarray(Math.max(0, i0 - 32)), a.sampleRate, f.name.replace(/\.[^.]+$/, ''), +$('aukb').value), fim('aufim')));
      msg(`${t.name}: ${kb(t)}, nota ${['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][t.info[0].root % 12]}${Math.floor(t.info[0].root / 12) - 1}, ${t.info[0].kind}.`, 7000);
      escolher(t);
    } catch (err) { msg('Não consegui abrir este áudio: ' + err.message, 6000); }
  };

  /* ---------------------------------------------------------------- controles e download */
  $('ligar').onclick = async () => { await ligar(); midi(); };
  $('camada').onchange = (e) => { cam = +e.target.value; ouvindo = null; tudo(); };
  $('c_tone').oninput = (e) => M.send('tone', ia, e.target.value / 100);
  $('c_tone2').oninput = (e) => { if (ic >= 0) M.send('tone', ic, e.target.value / 100); };
  $('c_fx').oninput = (e) => M.send('fx', ia, e.target.value / 100);
  $('c_rev').oninput = (e) => M.send('reverb2', 0, e.target.value / 100);
  $('c_rel').oninput = (e) => M.send('release', e.target.value / 100);
  $('c_rev2').oninput = (e) => M.send('reverb2', 1, e.target.value / 100);
  $('c_cam').oninput = (e) => M.send('level', 1, Math.pow(e.target.value / 100, 2));
  $('c_oct').onchange = (e) => { M.send('oct', 0, +e.target.value); M.send('oct', 1, +e.target.value); };
  $('c_les').onchange = (e) => M.send('leslie', +e.target.value);
  /* o pacote de instalacao: a variante do firmware que os timbres pedem (com ou sem a peca do Rhodes e a do orgao)
   * e o banco colado depois dela; fwpkg.js monta no mesmo formato da fm1-base */
  const pega = async (f) => { const r = await fetch('fw/' + f + '?v=166'); if (!r.ok) throw new Error('não achei fw/' + f); return new Uint8Array(await r.arrayBuffer()); };
  const variante = () => { const r = pads.some((t) => t && t.type === B.T.RHODES), o = pads.some((t) => t && t.type === B.T.ORGAN); return r && o ? 'completo' : r ? 'sem-orgao' : o ? 'sem-rhodes' : 'basico'; };
  async function pacote() {
    const v = variante();
    const md = MD();
    const [fw, ota, uboot, cfgTool, eq] = await Promise.all([md.dir + v + '.bin', md.dir + 'ota.bin', 'uboot.boot', 'cfg_tool.bin', 'eq_cfg_hw.bin'].map(pega));
    return { v, md, pkg: FwPkg.build(fw, B.buildBank(padsFw(), mapasFw(), cores), ota, { uboot, cfgTool, eq }, md.prod, md.board) };
  }
  /* instalar pelo navegador: o mesmo pacote, mandado ao teclado pelo protocolo de atualizacao por USB-MIDI da
   * fm1-base (fm1ota.js, MPL-2.0; mudou a procura do teclado e a troca com o modelo marcado pela pessoa). O teclado pede os pedacos do arquivo e o site responde. */
  let gravando = false, ocupado = false;
  window.addEventListener('beforeunload', (e) => { if (gravando) { e.preventDefault(); e.returnValue = 'A instalação está em andamento.'; } });
  const ERRO = {
    notfound: 'Não achei o teclado. Confira o cabo USB e feche outros programas que usem o teclado (DAW, M-Flasher, outra aba).',
    model: 'O aparelho ligado não é um SMK-37 Pro, SMK-37 Elite, MKE-P37 ou FM-1. Este firmware é só para esses modelos.',
    open: 'Este aparelho está com um firmware que não aceita esta instalação (no FM-1, o firmware Open da M-VAVE). Volte antes ao firmware original da M-VAVE e instale de novo.',
    get stopped() { return FM1() ? 'O FM-1 parou de responder antes de gravar. Nada foi escrito. Confira em “Ver a versão do meu FM-1” se ele está no V15 ou no V16 e tente de novo.' : 'O teclado parou de responder antes de gravar. Nada foi escrito. Confira em “Ver a versão do meu teclado” se ele está no V016 e tente de novo.'; },
    lost: 'O cabo foi desligado. Ligue de novo e clique em Instalar outra vez.',
    get noloader() { return FM1() ? 'O modo de atualização não apareceu. Tire e ponha o cabo USB e clique em Instalar de novo: o FM-1 fica esperando. Se ele não estava no V15 nem no V16, desligue e ligue e coloque o V16 antes.' : 'O modo de atualização não apareceu. Tire e ponha o cabo USB e clique em Instalar de novo: o teclado fica esperando. Se o teclado não estava no V016, desligue e ligue ele e coloque o V016 antes.'; },
    noreturn: 'A gravação terminou, mas o teclado não voltou sozinho. Desligue e ligue o teclado.',
    badreq: 'O teclado pediu um pedaço que não existe no arquivo. Nada mais foi escrito; tente de novo.',
  };
  /* conta para o guia da primeira instalacao (guia.js) o que aconteceu */
  const avisa = (que, r) => window.dispatchEvent(new CustomEvent('stage37', { detail: { que, r } }));
  const trava = (x) => { document.querySelectorAll('#instalar, .enviar, #ofinst, #voinst, .verteclado').forEach((b) => { b.disabled = x || ((b.id === 'ofinst' || b.id === 'voinst') && !(ofPkg && ofPkg.q === b.id.slice(0, 2) && (ofPkg.q === 'of' || ofPkg.chave === voMod))); }); };
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  /* o aviso ao lado: na primeira instalacao (saindo do firmware da M-VAVE) o Chrome do Windows costuma congelar inteiro
   * quando o teclado reinicia. Ele precisa estar na tela ANTES do envio, porque a pagina congela junto. So no Windows:
   * os passos sao os do Gerenciador de Tarefas. Quem ja esta com o Stage 37 nao ve */
  const aoLado = async (x) => { document.body.classList.toggle('travou', x && /Windows/.test(navigator.userAgent)); if (x) await espera(700); };
  async function acessoMidi(diz) {
    if (!navigator.requestMIDIAccess) { diz('Este navegador não fala com o teclado. Use o Chrome ou o Edge, no computador ou no Android. No iPhone ou iPad, abra pelo aplicativo MIDIWeb Browser, da App Store.'); return null; }
    try { return await navigator.requestMIDIAccess({ sysex: true }); } catch (e) { diz('O navegador não deixou usar MIDI. No Google Chrome, clique no ícone ao lado do endereço do site, deixe “Dispositivos MIDI” em Permitir e clique de novo.'); return null; }
  }
  /* os nomes que um teclado nosso tem no navegador (a mesma lista de fm1ota.js) */
  const NOSSO = /fm-?1|smk|elite|mke-p37|starry|felucca|amber ?37|ota|composite|sinco|usb-midi/i;
  const nosso = (p) => NOSSO.test(p.name || '');
  const vivos = (m) => [...m.values()].filter((p) => p.state !== 'disconnected');
  /* fm1ota.js so conversa com o teclado quando a entrada e a saida dele tem o mesmo nome. Ha computador que da nomes
   * diferentes as duas ("... IN" e "... OUT", "MIDIIN2 (...)" e "MIDIOUT2 (...)"): aqui a saida do teclado passa a
   * responder pelo nome da entrada. So entra saida com nome de teclado nosso: nada e mandado a outro aparelho */
  const semLado = (n) => String(n || '').toLowerCase().replace(/midi ?(in|out)\d*|\b(in|out|input|output|entrada|sa[ií]da)\b/g, '').replace(/[^a-z0-9]+/g, '');
  function pares(midi) {
    const veste = (o, nome) => ({ get name() { return nome; }, get state() { return o.state; }, open: () => o.open(), send: (b) => o.send(b) });
    return {
      get inputs() { return midi.inputs; },
      get outputs() {
        const m = new Map(midi.outputs), outs = [...m.entries()], ins = vivos(midi.inputs).filter(nosso), dado = new Set();
        for (const i of ins) {
          if (outs.some(([, o]) => o.name === i.name)) continue;                                   /* o par certo existe */
          const livres = outs.filter(([k, o]) => o.state !== 'disconnected' && nosso(o) && !dado.has(k) && !ins.some((x) => x.name === o.name));
          const par = livres.find(([, o]) => semLado(o.name) === semLado(i.name)) || (livres.length === 1 ? livres[0] : null);
          if (par) { dado.add(par[0]); m.set(par[0], veste(par[1], i.name)); }
        }
        return m;
      },
    };
  }
  const novoUp = async (midi) => { const { Updater } = await import('./fm1ota.js?v=1302'); return new Updater(pares(midi)); };
  /* o teclado nao respondeu: o que o navegador esta vendo, para a pessoa saber o que fazer (e mandar a foto da tela) */
  function naoAchei(midi) {
    const ins = vivos(midi.inputs), outs = vivos(midi.outputs), e = ins.some(nosso), s = outs.some(nosso);
    const lista = (l) => (l.length ? l.map((p) => p.name || 'sem nome').join(', ') : 'nenhuma');
    const ve = ' Entradas que o navegador vê: ' + lista(ins) + '. Saídas: ' + lista(outs) + '.';
    const fecha = 'feche o M-Flasher, o M-UPGRADE, o Midi Suite, o programa de gravação e as outras abas deste site, tire e ponha o cabo USB e clique de novo.';
    if (!e && !s) return 'Não achei o teclado: o navegador não está vendo ele. Confira se ele está ligado, troque o cabo ou a porta USB e clique de novo.' + ve;
    if (e && !s) return 'O navegador recebe do teclado, mas não consegue mandar para ele. Quase sempre é outro programa usando o teclado: ' + fecha + ve;
    if (!e && s) return 'O navegador manda para o teclado, mas não recebe dele. Quase sempre é outro programa usando o teclado: ' + fecha + ve;
    if (ins.concat(outs).some((p) => /amber/i.test(p.name || ''))) return 'O teclado aparece com o firmware Amber 37, mas não respondeu. Se ele está no modo controlador, segure OCT− e OCT+ juntos por 1 segundo, para ir ao modo sintetizador, e clique no botão de novo. Nada foi mudado no teclado.';
    return 'O teclado aparece, mas não respondeu. Desligue e ligue o teclado. Se continuar, ' + fecha + ve;
  }
  /* o firmware que esta no teclado, pela identidade que ele responde ("SMK-37 Pro_016", "ota-SMK-37 Pro_900"). A
   * primeira instalacao so funciona saindo do V016 da M-VAVE: o modo de atualizacao das versoes antigas nao foi feito
   * para este instalador e a instalacao para no meio (a mesma regra da pagina do genkigenki). tipo: 'antigo' (M-VAVE
   * antes do V016), 'oficial' (M-VAVE V016 ou mais novo), 'stage' (a identidade dos nossos pacotes), 'outro' (outro
   * firmware da comunidade), 'ota-nosso' / 'ota-mvave' (em modo de atualizacao: o nosso carregador responde _900, o da
   * M-VAVE a versao dela), 'estranho' (nao e um dos tres modelos) */
  function situacao(id) {
    const ota = /^ota-/i.test(id.model), base = id.model.replace(/^ota-/i, '');
    const k = Object.keys(MODELOS).find((x) => MODELOS[x].nome.toLowerCase() === base.toLowerCase());
    let tipo;
    if (!k) tipo = 'estranho';
    else if (ota) tipo = id.version < 100 ? 'ota-mvave' : 'ota-nosso';
    else if (id.open) tipo = 'aberto';               /* FM-1 com o firmware Open da M-VAVE: ele recusa */
    else if (id.version < (k === 'fm1' ? 15 : 16)) tipo = 'antigo';   /* o FM-1 sai do V15 ou do V16 */
    else if (id.version < 100) tipo = 'oficial';
    else tipo = id.text === MODELOS[k].prod ? 'stage' : 'outro';
    return { tipo, k, v: 'V' + String(id.version).padStart(3, '0'), nome: k ? MODELOS[k].nome : base, texto: id.text };
  }
  const SIT = {
    antigo: (s) => ['ruim', s.k === 'fm1' ? `Seu FM-1 está com o firmware ${s.v} da M-VAVE. O Stage 37 instala saindo do V15 ou do V16: atualize antes pelo programa M-UPGRADE da M-VAVE.` : `Seu ${s.nome} está com o firmware ${s.v} da M-VAVE. Assim o Stage 37 não instala: coloque o V016 primeiro (veja “Como colocar o V016”).`],
    aberto: (s) => ['ruim', `Seu ${s.nome} está com o firmware Open da M-VAVE (${s.texto}), que não aceita outro firmware. Volte antes ao firmware original da M-VAVE pelo programa M-UPGRADE e instale de novo.`],
    oficial: (s) => ['ok', `${s.nome} com o firmware ${s.v} da M-VAVE. Pode instalar o Stage 37.`],
    stage: (s) => ['ok', `${s.nome} já com o Stage 37 (ou outro firmware da mesma família). Pode instalar por cima.`],
    outro: (s) => ['', `${s.nome} com outro firmware (responde como ${s.texto}). Se a instalação não completar, volte antes ao firmware original ${s.k === 'fm1' ? 'V16' : 'V016'}.`],
    'ota-nosso': () => ['', 'O teclado está em modo de atualização, de uma instalação que parou. Clique em Instalar no teclado: ela continua.'],
    'ota-mvave': (s) => ['ruim', `O teclado está no modo de atualização do firmware da M-VAVE (${s.texto}), de uma instalação que parou. Desligue e ligue o teclado para o firmware dele voltar. Se não voltar, termine com o arquivo V016 em “Como colocar o V016”.`],
    estranho: (s) => ['ruim', `O aparelho ligado responde como ${s.texto}. O Stage 37 é só para o SMK-37 Pro, o SMK-37 Elite, o MKE-P37 e o FM-1.`],
  };
  function irV016() {
    const vai = () => { $('v016').open = true; $('v016').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    if (location.hash !== '#instalar') { location.hash = '#instalar'; setTimeout(vai, 80); } else vai();
  }
  document.querySelectorAll('.irv016').forEach((a) => { a.onclick = (e) => { e.preventDefault(); if (fechaCfm) fechaCfm(); irV016(); }; });
  async function verTeclado() {
    const diz = (t, c) => document.querySelectorAll('.vteclado').forEach((x) => { x.textContent = t; x.className = 'vteclado ' + (c || ''); });
    if (ocupado) return;
    const midi = await acessoMidi((t) => diz(t, 'ruim'));
    if (!midi) { avisa('versao', 'semmidi'); return; }
    let achei = 'nada';
    ocupado = true; trava(true); diz('Procurando o teclado…');
    try {
      const visto = await (await novoUp(midi)).findAny(() => true);
      if (!visto) diz(naoAchei(midi), 'ruim');
      else {
        visto.link.close();
        const s = situacao(visto.id), [c, t] = SIT[s.tipo](s);
        achei = s.tipo;
        diz(t, c);
        if (s.k && s.k !== modelo) poeModelo(s.k);
        if (s.tipo === 'antigo' && s.k !== 'fm1') $('v016').open = true;
      }
    } catch (e) { diz('Não consegui falar com o teclado: ' + (e && e.message), 'ruim'); }
    ocupado = false; trava(false); avisa('versao', achei);
  }
  document.querySelectorAll('.verteclado').forEach((b) => { b.onclick = verTeclado; });
  /* a caixa de confirmacao: a pessoa marca cada aviso antes de o botao liberar -> true (instalar) ou false */
  let fechaCfm = null;
  function confirma(titulo, pergunta, itens, botao, ajudaV016) {
    return new Promise((resolve) => {
      const box = $('cfm'), sim = $('cfyes'), nao = $('cfno');
      $('cftit').textContent = titulo; $('cfq').textContent = pergunta; sim.textContent = botao; $('cfajuda').hidden = !ajudaV016;
      const caixas = [];
      $('cfitens').replaceChildren(...itens.map(([forte, resto, destaque]) => {
        const l = document.createElement('label'), c = document.createElement('input'), sp = document.createElement('span'), b = document.createElement('b');
        l.className = 'cfitem' + (destaque ? ' destaque' : ''); c.type = 'checkbox'; b.textContent = forte; sp.append(b, ' ' + resto); l.append(c, sp);
        c.onchange = () => { sim.disabled = !caixas.every((m) => m.checked); };
        caixas.push(c);
        return l;
      }));
      sim.disabled = true;
      const fim = (ok) => { box.hidden = true; document.removeEventListener('keydown', tecla); sim.onclick = nao.onclick = box.onclick = null; fechaCfm = null; resolve(ok); };
      const tecla = (e) => { if (e.key === 'Escape') { e.preventDefault(); fim(false); } };
      sim.onclick = () => { if (caixas.every((m) => m.checked)) fim(true); };
      nao.onclick = () => fim(false);
      box.onclick = (e) => { if (e.target === box) fim(false); };
      fechaCfm = () => fim(false);
      document.addEventListener('keydown', tecla);
      box.hidden = false; nao.focus();
    });
  }
  const AVISO_FM1 = ['Meu FM-1 está com o firmware original V15 ou V16 da M-VAVE', '(ou já está com o Stage 37). O firmware Open da M-VAVE não aceita esta instalação.'];
  const AVISOS = [
    ['Meu teclado está com o firmware original V016 da M-VAVE', '(ou já está com o Stage 37). Com versão mais antiga, V013 ou V015, a instalação trava no meio.'],
    ['Sei que o Stage 37 não é oficial.', 'Não tem ligação com a M-VAVE, é um projeto gratuito e aberto, e eu instalo por minha conta.'],
    ['Sei que o firmware do teclado será trocado.', 'O que ele guardou (ajustes, sons gravados nele) é substituído, e por este caminho não há backup. Quem quer backup usa o M-Flasher (veja “Instalar com backup, pelo M-Flasher”, nesta aba).'],
    ['Não vou mexer no cabo USB nem desligar o teclado', 'até aparecer “Pronto”, e vou deixar esta aba aberta e o computador acordado. Se parar no meio, ligo o cabo de novo e clico em Instalar outra vez: ela continua.'],
  ];
  /* o aviso do layer, em destaque; quem ja tem o Stage 37 e nao ve mais os outros avisos ve este sozinho, uma vez por navegador */
  const AVISO_LAYER = ['Sei que dois timbres juntos (layer) podem dar estalos no som,', 'principalmente com 5 notas ou mais ao mesmo tempo e com o pedal de sustain. Para o som sair limpo, o melhor é usar um timbre por vez.', true];
  /* o titulo da caixinha flutuante: Enviando enquanto grava; no fim, Pronto, Instalado, Nada foi enviado ou A instalacao parou */
  const titulo = (t) => { const b = $('envio').querySelector('b'); if (b) b.textContent = t; if (t !== 'Enviando para o teclado') avisa('fim', t); };
  /* a barra e o texto de uma instalacao, na aba e na caixinha flutuante */
  const mostra = (idTxt, idBarra) => ({
    st: (t) => { $(idTxt).textContent = t; $('enviotxt').textContent = t; $('envio').classList.add('on'); },
    barra: (v) => { $(idBarra).value = v; $('enviobar').value = v; },
  });
  const passos = (st, barra, total) => (k, a) => {
    if (k === 'start') st('Teclado encontrado (' + a + '). Conferindo o arquivo…');
    if (k === 'verify') barra(Math.min(5, a / 15));
    if (k === 'loader') st('Entrando no modo de atualização…');
    if (k === 'write') { const p = Math.min(99, 5 + a / total * 94); barra(p); st('Gravando: ' + Math.round(p) + '%. Não mexa no cabo e não desligue o seu ' + MD().curto + '.'); }
    if (k === 'reboot') { barra(100); st('Gravado! Aguarde: o teclado está reiniciando sozinho (até 1 minuto). Não desligue o teclado.'); }
  };
  async function instalar() {
    const { st, barra } = mostra('inststatus', 'instbar');
    if (ocupado) return;
    avisa('stage');
    titulo('Enviando para o teclado');
    if (!pads.some(Boolean)) { st(FM1() ? 'Ponha pelo menos um timbre em uma tecla, na aba Timbres.' : 'Ponha pelo menos um timbre em um pad, na aba Timbres.'); titulo('Nada foi enviado'); return; }
    if (tam() > bmax()) { st('Não cabe no teclado: veja na aba Timbres o que dá para fazer.'); titulo('Nada foi enviado'); return; }
    const midi = await acessoMidi(st);
    if (!midi) { titulo('Nada foi enviado'); return; }
    ocupado = true; trava(true); barra(0);
    const sai = (t) => { if (t) { st(t); titulo('Nada foi enviado'); } gravando = false; ocupado = false; trava(false); aoLado(false); };
    try {
      const up = await novoUp(midi);
      st('Procurando o teclado…');
      const visto = await up.findAny(() => true);                         /* que teclado esta ligado, e com que firmware */
      if (!visto) { sai(naoAchei(midi)); return; }
      visto.link.close();
      const s = situacao(visto.id);
      if (s.tipo === 'estranho') { sai(ERRO.model); return; }
      if (s.tipo === 'antigo' || s.tipo === 'ota-mvave' || s.tipo === 'aberto') {             /* nada e enviado: o V016 vem antes */
        const [c, t] = SIT[s.tipo](s);
        document.querySelectorAll('.vteclado').forEach((x) => { x.textContent = t; x.className = 'vteclado ' + c; });
        if (s.k !== modelo) poeModelo(s.k);
        if (s.k !== 'fm1') { $('v016').open = true; $('v016').dataset.precisa = 1; }
        sai(t + ' Nada foi enviado.'); return;
      }
      if (s.k !== modelo) { poeModelo(s.k); st('Achei um ' + s.nome + ' ligado: vou enviar a versão dele.'); await espera(1500); }
      if (tam() > bmax()) { sai('Estes timbres não cabem no ' + MD().nome + ': veja na aba Timbres o que dá para fazer e envie de novo.'); return; }
      let jaEnviou = false, viuLayer = false;
      try { jaEnviou = !!localStorage.getItem('stage37.enviado'); viuLayer = !!localStorage.getItem('stage37.layer'); } catch (e) { /* sem registro */ }
      /* os avisos: na primeira instalacao (e sempre que o teclado nao esta com o Stage 37); nao ao continuar uma
       * instalacao que parou, nem ao reenviar timbres para um teclado que este navegador ja instalou */
      const so = s.tipo === 'stage' && jaEnviou;                       /* so o aviso do layer */
      if (s.tipo !== 'ota-nosso' && !(so && viuLayer)) {
        const [, oque] = SIT[s.tipo](s);
        st('Leia e marque os avisos para continuar.');
        const ok = await confirma('Antes de instalar, confirme', (FM1() ? 'Aparelho ligado: ' : 'Teclado ligado: ') + oque + ' Vai ser instalado o Stage 37 para o ' + MD().nome + '.', so ? [AVISO_LAYER] : [...(FM1() ? [AVISO_FM1, ...AVISOS.slice(1)] : AVISOS), AVISO_LAYER], 'Instalar no teclado', !FM1() && !so);
        if (!ok) { sai('Instalação cancelada. Nada foi enviado.'); return; }
        try { localStorage.setItem('stage37.layer', '1'); } catch (e) { /* sem registro: o aviso volta na proxima */ }
      }
      gravando = true; avisa('gravando');
      if (s.tipo !== 'stage') await aoLado(true);
      const { pkg } = await pacote();
      const img = new Uint8Array(pkg.length - 20);                     /* o arquivo sem os 20 bytes de identidade */
      for (let i = 0; i < 20; i++) img.set(pkg.subarray(i * 0x30, i * 0x30 + 0x2F), i * 0x2F);
      img.set(pkg.subarray(20 * 0x30), 20 * 0x2F);
      const PROD = MD().prod, step = passos(st, barra, Math.ceil(img.length / 512));
      const ota = await up.find((id) => /^ota-/i.test(id.model));      /* ja estava em modo de atualizacao: continua */
      let ok = true;
      if (ota) {
        ota.link.close();
        if (situacao(ota.id).tipo !== 'ota-nosso') { sai(SIT['ota-mvave'](situacao(ota.id))[1] + ' Nada foi enviado.'); return; }
        ok = await up.resume(img, step, PROD);
      } else await up.install(img, PROD, step);
      if (ok) { barra(100); st('Pronto! O teclado reiniciou com o Stage 37.'); titulo('Pronto'); enviou(); } else { st(ERRO.stopped); titulo('A instalação parou'); }
    } catch (e) {
      if (e && e.code === 'mismatch') { barra(100); st('Instalado. O teclado respondeu como ' + e.detail + '.'); titulo('Instalado'); enviou(); }
      else { st((e && e.code === 'notfound' ? naoAchei(midi) : e && ERRO[e.code]) || ('Não deu certo: ' + (e && e.message))); titulo('A instalação parou'); }
    }
    sai();
  }
  /* o V016 oficial pelo site: o arquivo vem do computador da pessoa (baixado da M-VAVE), oficial.js confere se e o
   * V016 certo e o envio e o mesmo protocolo. Sao dois lugares na aba Instalar, com os mesmos controles: "of", o
   * teclado com firmware antigo da M-VAVE (ou parado em modo de atualizacao); "vo", a volta do Stage 37 (ou de outro
   * firmware da comunidade) para o original */
  let ofPkg = null, voMod = '';
  /* a volta: a pessoa marca o modelo escrito no aparelho. Quem manda e essa escolha, nao o nome que o firmware mostra */
  const voDiz = (t) => { $('vostatus').textContent = t; };
  function voConfere() {
    if (!voMod) voDiz('Marque o seu modelo no passo 1.');
    else if (!ofPkg || ofPkg.q !== 'vo') voDiz('Escolha o arquivo no passo 3.');
    else if (ofPkg.chave !== voMod) voDiz('O arquivo é do ' + ofPkg.nome + ', mas você marcou ' + MODELOS[voMod].nome + '. Baixe o arquivo do seu modelo no passo 2.');
    else voDiz('Arquivo certo: firmware ' + ofPkg.v + ' oficial da M-VAVE para o ' + ofPkg.nome + '. Ligue o aparelho e clique em Voltar ao original.');
    trava(ocupado);
  }
  document.querySelectorAll('input[name="vomod"]').forEach((x) => { x.checked = false; x.onchange = () => {
    if (ocupado) { x.checked = x.value === voMod; return; }
    voMod = x.value;
    document.querySelectorAll('[data-vo]').forEach((p) => { p.hidden = p.dataset.vo !== voMod; });
    poeModelo(voMod); voConfere();
  }; });
  /* o FM-1 que recusou o V16: o comeco da memoria dele nao e o do V16. Ai quem volta e o V15 */
  let voQuer15 = false; try { voQuer15 = !!sessionStorage.getItem('stage37.fm15'); } catch (e) { /* */ }
  const pede15 = () => { voQuer15 = true; $('vo15').hidden = false; try { sessionStorage.setItem('stage37.fm15', '1'); } catch (e) { /* */ } };
  if (voQuer15) $('vo15').hidden = false;
  async function ofArquivo(file, q) {
    if (!file || ocupado) return;
    const diz = (t) => { $(q + 'status').textContent = t; };
    ofPkg = null; $(q + 'nome').textContent = file.name; diz('Conferindo o arquivo…');
    try {
      const lido = await window.Oficial.reconhece(new Uint8Array(await file.arrayBuffer()));
      if (q === 'of' && lido.chave === 'fm1') { diz('Este arquivo é do FM-1. Baixe o V016 do seu teclado pelo link do passo 1.'); trava(false); return; }
      ofPkg = { ...lido, q };
      if (q === 'vo') { voConfere(); return; }
      diz('Arquivo certo: firmware V016 oficial da M-VAVE para o ' + ofPkg.nome + '. Ligue o teclado e clique em Instalar o V016.');
    } catch (e) {
      diz((q === 'vo' ? {
        comunidade: 'Este arquivo é de um firmware da comunidade (' + e.message + '), não é o original da M-VAVE. Baixe pelo link do passo 2.',
        versao: 'Este arquivo é da M-VAVE, mas é a versão V' + e.message + ', que este site não usa. Baixe pelo link do passo 2.',
        estragado: 'O arquivo está diferente do original da M-VAVE (download incompleto ou arquivo alterado). Baixe de novo pelo link do passo 2 e escolha sem mexer nele.',
        desconhecido: 'Não reconheci este arquivo como um firmware oficial da M-VAVE. Baixe pelo link do passo 2.',
      } : {
        comunidade: 'Este arquivo é de um firmware da comunidade (' + e.message + '), não é o original da M-VAVE. Baixe o V016 pelo link do passo 1.',
        versao: 'Este arquivo é da M-VAVE, mas é a versão V' + e.message + '. Precisa ser o V016: baixe pelo link do passo 1.',
        estragado: 'O arquivo parece o V016, mas está diferente do original (download incompleto ou arquivo alterado). Baixe de novo da M-VAVE e escolha sem mexer nele.',
      })[e.code] || 'Não reconheci este arquivo como o V016 oficial do SMK-37 Pro, do SMK-37 Elite ou do MKE-P37. Se for de outro modelo ou uma versão mais nova, use o programa M-UPGRADE da M-VAVE.');
    }
    trava(false);
  }
  for (const q of ['of', 'vo']) { const z = $(q + 'solta');
    $(q + 'arq').onchange = (e) => ofArquivo(e.target.files[0], q);
    z.ondragover = (e) => { e.preventDefault(); z.classList.add('sobre'); };
    z.ondragleave = () => z.classList.remove('sobre');
    z.ondrop = (e) => { e.preventDefault(); z.classList.remove('sobre'); ofArquivo(e.dataTransfer.files[0], q); }; }
  /* a volta sai do Stage 37 (ou de outro firmware da familia): o atualizador dele so aceita o carregador da M-VAVE quando o
   * comeco da memoria do teclado e igual ao de fabrica, e quem pos o m-bootloader pelo M-Flasher tem outro comeco (ele para
   * com -5, antes de gravar). Por isso o V016 vai com o nosso carregador, o mesmo da instalacao do Stage 37: o programa
   * gravado e o da M-VAVE, byte a byte, e o comeco da memoria (de fabrica ou m-bootloader) fica como esta */
  async function comNossoCarregador(k) {
    const pkg = FwPkg.ufw(k.flash, await pega(MODELOS[k.chave].dir + 'ota.bin'), k.product), img = new Uint8Array(pkg.length - 20);
    for (let i = 0; i < 20; i++) img.set(pkg.subarray(i * 0x30, i * 0x30 + 0x2F), i * 0x2F);
    img.set(pkg.subarray(20 * 0x30), 20 * 0x2F);
    return img;
  }
  /* a volta ao original com o modelo que a pessoa marcou. O nome que o firmware mostra so barra em dois casos: um FM-1
   * marcado como SMK-37 (ou o contrario), que sao aparelhos diferentes, e o firmware "SMK-37_9xx", que so aceita o
   * atualizador dele. Pro, Elite e MKE-P37 sao o mesmo teclado com nomes diferentes: se o nome nao bate, a pessoa confere.
   * O FM-1 tem dois arquivos: o V16 vai como veio (ele so entra em quem tem o comeco de memoria do V16; os outros recusam
   * antes de gravar) e ai entra o V15 com o nosso carregador, que cabe em qualquer um. O V16 nunca vai com o nosso
   * carregador: ele e maior do que a area que o nosso grava no FM-1 */
  async function voltar(up, s, k, st, barra, sai) {
    const base = s.texto.replace(/^ota-/i, ''), ehFm = /^FM-?1_/i.test(base), ota = /^ota-/i.test(s.texto);
    const smk = /^(SMK-37([ +_].*)?|MKE-P37_.*|STARRYKEY-37.*)$/i.test(base), fm = k.chave === 'fm1';
    if (!ehFm && !smk) { sai('O aparelho ligado responde como ' + s.texto + ' e não é um SMK-37 nem um FM-1. Nada foi enviado.'); return; }
    if (ehFm !== fm) { sai('Você marcou ' + k.nome + ', mas o aparelho ligado é um ' + (ehFm ? 'FM-1' : 'SMK-37') + ' (responde como ' + s.texto + '). Marque o modelo certo no passo 1. Nada foi enviado.'); return; }
    if (/^SMK-37_9\d\d$/i.test(base)) { sai('O firmware que está no teclado (' + s.texto + ') só aceita o atualizador dele, por isso a volta não funciona por aqui. Use o M-Flasher (jeito 2). Nada foi enviado.'); return; }
    const v15 = fm && k.v === 'V15', aberto = s.tipo === 'aberto';
    if (fm && !v15 && aberto) { pede15(); sai('Seu FM-1 está com o firmware Open da M-VAVE, que só volta com o arquivo V15. Baixe o V15 no aviso acima e escolha ele no passo 3. Nada foi enviado.'); return; }
    if (fm && s.tipo === 'ota-nosso' && !(v15 && voQuer15)) { sai('O FM-1 está em modo de atualização, de uma instalação que parou. Termine a instalação do Stage 37 nesta aba e depois volte ao original. Nada foi enviado.'); return; }
    if (v15 && !aberto && !voQuer15) { sai('Comece pelo V16, no link do passo 2. O V15 só entra se o seu FM-1 recusar o V16. Nada foi enviado.'); return; }
    st('Leia e marque os avisos para continuar.');
    const outroNome = base.split('_')[0].toLowerCase() !== k.nome.toLowerCase();
    const ok0 = await confirma('Voltar ao firmware original?', 'O aparelho ligado responde como ' + s.texto + '. Vai ser instalado o firmware original ' + k.v + ' da M-VAVE para o ' + k.nome + '.', [
      ['O modelo escrito no meu aparelho é ' + k.nome + '.', outroNome ? 'Eu olhei nele agora: o firmware que está nele mostra outro nome.' : 'O arquivo que escolhi é dele.', outroNome],
      ...(s.tipo === 'oficial' ? [['Ele responde como firmware original da M-VAVE.', 'Mesmo assim quero gravar o original de novo.', true]] : []),
      ['Sei que os timbres e os ajustes guardados nele podem se perder,', 'junto com a calibração e os aparelhos de Bluetooth. Quem quer uma cópia de tudo faz antes o backup no M-Flasher.'],
      ['Não vou mexer no cabo USB nem desligar o aparelho', 'até aparecer “Pronto”, e vou deixar esta aba aberta e o computador acordado. Se parar no meio, ligo o cabo de novo e clico no mesmo botão outra vez.'],
    ], 'Voltar ao original', false);
    if (!ok0) { sai('Cancelado. Nada foi enviado.'); return; }
    gravando = true; avisa('gravando');
    if (s.tipo !== 'stage') await aoLado(true);
    /* como veio: saindo da M-VAVE antiga, do modo de atualizacao dela, do firmware Open dela e o V16 do FM-1 */
    const inteiro = fm ? !v15 || aberto || s.tipo === 'ota-mvave' : ['antigo', 'ota-mvave'].includes(s.tipo) || (ota && s.tipo === 'estranho') || /_8\d{6}$/.test(base);
    const image = inteiro ? k.image : await comNossoCarregador(k), step = passos(st, barra, Math.ceil(image.length / 512));
    let ok = true;
    try {
      if (ota) ok = await up.resume(image, step, k.product, true); else await up.install(image, k.product, step, true);
    } catch (e) {
      /* parou lendo o comeco do arquivo (0x400 a 0x43ff): o comeco da memoria deste FM-1 e outro, e nada foi gravado */
      if (fm && !v15 && e && e.code === 'stopped' && e.refusedAt >= 0x400 && e.refusedAt < 0x4400) {
        pede15(); st('Este FM-1 não aceita o V16 por aqui, e nada foi gravado. Ele volta com o V15: siga o aviso acima.'); titulo('Nada foi gravado'); return;
      }
      throw e;
    }
    if (!ok) { st('O aparelho parou de responder. Ligue o cabo de novo e clique no mesmo botão outra vez.'); titulo('A instalação parou'); return; }
    barra(100); st('Pronto! O aparelho voltou ao firmware original ' + k.v + ' da M-VAVE.'); titulo('Pronto');
    if (fm) { voQuer15 = false; $('vo15').hidden = true; try { sessionStorage.removeItem('stage37.fm15'); } catch (e) { /* */ } }
    document.querySelectorAll('.vteclado').forEach((x) => { x.textContent = ''; });
  }
  async function instalarOficial(q) {
    const volta = q === 'vo', { st, barra } = mostra(q + 'status', q + 'bar'), k = ofPkg;
    if (ocupado || !k || k.q !== q || (volta && k.chave !== voMod)) return;
    avisa(volta ? 'volta' : 'oficial');
    titulo('Enviando para o teclado');
    const midi = await acessoMidi(st);
    if (!midi) { titulo('Nada foi enviado'); return; }
    ocupado = true; trava(true); barra(0);
    const sai = (t) => { if (t) { st(t); titulo('Nada foi enviado'); } gravando = false; ocupado = false; trava(false); aoLado(false); };
    try {
      const up = await novoUp(midi);
      st('Procurando o teclado…');
      const visto = await up.findAny(() => true);
      if (!visto) { sai(naoAchei(midi)); return; }
      visto.link.close();
      const s = situacao(visto.id);
      if (volta) { await voltar(up, s, k, st, barra, sai); sai(); return; }
      if (s.tipo === 'estranho') { sai(SIT.estranho(s)[1]); return; }
      if (s.tipo === 'stage' || s.tipo === 'outro') { sai('Este teclado não está com o firmware da M-VAVE (responde como ' + s.texto + '). Este botão é para atualizar o firmware original antigo. Se o seu já está com o Stage 37, não precisa do V016 para instalar de novo; para voltar ao original, veja “Voltar ao firmware original”. Nada foi enviado.'); return; }
      if (s.k !== k.chave) { sai('O arquivo é do ' + k.nome + ' e o teclado ligado é um ' + s.nome + '. Baixe o V016 do modelo que está escrito no seu teclado. Nada foi enviado.'); return; }
      st('Leia e marque os avisos para continuar.');
      const ok0 = await confirma('Instalar o firmware V016 da M-VAVE?', 'Teclado ligado: ' + s.nome + ' (' + s.texto + '). Vai ser instalado o firmware original V016 da M-VAVE para o ' + k.nome + '.', [
        ['O arquivo é o do meu teclado:', 'o modelo escrito nele é ' + k.nome + '.'],
        ['Sei que o firmware do teclado será trocado', 'pelo V016 original, e que o que ele guardou pode ser substituído.'],
        ['Não vou mexer no cabo USB nem desligar o teclado', 'até aparecer “Pronto”, e vou deixar esta aba aberta e o computador acordado. Se parar no meio, ligo o cabo de novo e clico no mesmo botão outra vez.'],
      ], 'Instalar o V016', false);
      if (!ok0) { sai('Cancelado. Nada foi enviado.'); return; }
      gravando = true; avisa('gravando');
      if (s.tipo !== 'stage') await aoLado(true);
      const image = s.tipo === 'ota-nosso' ? await comNossoCarregador(k) : k.image;   /* saindo da M-VAVE o arquivo vai como veio */
      const step = passos(st, barra, Math.ceil(image.length / 512));
      const ota = await up.find((id) => /^ota-/i.test(id.model));      /* parado em modo de atualizacao: o V016 termina */
      let ok = true;
      if (ota) { ota.link.close(); ok = await up.resume(image, step, k.product); } else await up.install(image, k.product, step);
      if (ok) { barra(100); st('Pronto! O teclado está com o firmware V016 da M-VAVE. Agora é só instalar o Stage 37, logo abaixo.'); titulo('Pronto'); document.querySelectorAll('.vteclado').forEach((x) => { x.textContent = ''; }); }
      else { st('O teclado parou de responder. Ligue o cabo de novo e clique no mesmo botão outra vez.'); titulo('A instalação parou'); }
    } catch (e) {
      if (e && e.code === 'mismatch') { barra(100); st('Gravado, mas o teclado respondeu como ' + e.detail + '. Desligue e ligue o teclado e confira em “Ver a versão do meu teclado”.'); titulo('Confira o teclado'); }
      else if (e && e.code === 'stopped') { st('O firmware do teclado não aceitou o arquivo e nada foi gravado. Desligue e ligue o teclado e tente de novo; se repetir, ' + (volta ? 'use o M-Flasher (jeito 2).' : 'use o programa M-UPGRADE da M-VAVE (jeito 1).')); titulo('Nada foi gravado'); }
      else { st((e && e.code === 'notfound' ? naoAchei(midi) : e && ERRO[e.code]) || ('Não deu certo: ' + (e && e.message))); titulo('A instalação parou'); }
    }
    sai();
  }
  $('ofinst').onclick = () => instalarOficial('of');
  $('voinst').onclick = () => instalarOficial('vo');
  const enviou = () => { try { localStorage.setItem('stage37.enviado', JSON.stringify({ quando: Date.now(), cfg: JSON.stringify(cfgDe()) })); } catch (e) { /* */ } if (typeof noTeclado === 'function') noTeclado(); };
  $('instalar').onclick = instalar;
  $('enviofecha').onclick = () => { if (!gravando) $('envio').classList.remove('on'); };
  $('baixarfw').onclick = async () => {
    if (!pads.some(Boolean)) { msg(FM1() ? 'Ponha pelo menos um timbre em uma tecla, na aba Timbres.' : 'Ponha pelo menos um timbre em um pad.'); return; }
    if (tam() > bmax()) { msg('Não cabe no teclado: veja embaixo do medidor o que dá para fazer.', 7000); return; }
    try {
      const { v, md, pkg } = await pacote();
      const nome = ($('cfgnome').value.trim() || 'meus timbres').replace(/[\\/:*?"<>|]/g, ' ');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([pkg], { type: 'application/octet-stream' }));
      a.download = 'stage37 v1.3.0-beta10 ' + md.nome + ' - ' + nome + '.fwsc';
      a.click();
      msg(`Firmware do ${md.nome} pronto (${Math.round(pkg.length / 1024)} KB, variante ${v}). Grave com o M-Flasher, depois do backup.`, 8000);
    } catch (e) {
      msg('Não consegui montar o firmware: ' + e.message, 9000);
    }
  };
  $('baixar').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([B.buildBank(padsFw(), mapasFw(), cores)], { type: 'application/octet-stream' }));
    a.download = 'stage37-banco.plb';
    a.click();
  };
  /* ---------------------------------------------------------------- configuracoes (arquivo .stage37) */
  /* um timbre da biblioteca vai so pelo nome; um importado (SF2, audio, DX7) leva os seus dados */
  const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const ub64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  /* sem nada no banco 2, o arquivo sai com 8 pads, igual ao de antes (abre tambem nas versoes antigas do site) */
  const nPads = () => (pads.slice(8).some(Boolean) || smp.some(Boolean) ? NP : 8);
  const cfgDe = () => ({ stage37: 1, nome: $('cfgnome').value.trim(), sel, cam, ctl: ctls[0].ctl, ...(ctls.length > 1 ? { ctls } : {}), cores: cores.slice(0, nPads()), 
    pads: pads.slice(0, nPads()).map((t) => !t ? null : lib.includes(t) && !t.meu && t.cat !== 'Seus timbres' ? { id: t.id, cat: t.cat } : { name: t.name, sub: t.sub || '', cat: t.cat || '', type: t.type, icon: t.icon, fx: t.fx, ...(t.tone >= 0 ? { tone: t.tone } : {}), ...(t.rev >= 0 ? { rev: t.rev } : {}), b64: b64(t.data) }),
    ...(smp.some(Boolean) ? { samples: smp.map((t) => t && { name: t.name, tipo: t.tipo || '', q: t.q || 1, b64: b64(t.data) }) } : {}) });
  function cfgPara(o) {
    if (!o || o.stage37 !== 1 || !Array.isArray(o.pads) || (o.pads.length !== 8 && o.pads.length !== NP)) throw new Error('não é um arquivo de configuração do Stage 37');
    const falta = [];
    falta.vazios = [];              /* os pads cujo timbre nao veio no arquivo (ver abaixo) */
    const novos = o.pads.map((p, np) => {
      if (!p) return null;
      if (p.id === 'PIANO LEVE' || p.id === 'COMPACTO') p = { ...p, id: 'PNO COMPACT' };       /* o LEVE saiu na 1.3 e o outro so mudou de nome no teste */
      if (p.id === 'GRAND 2') p = { ...p, id: 'HONKY-TONK' };         /* mudou de nome ainda no teste da 1.3 */
      if (p.id) { const t = lib.find((x) => x.id === p.id && x.cat === p.cat) || lib.find((x) => x.id === p.id); if (!t) falta.push(p.id); return t || null; }
      /* ate 28/12/2026 o site salvava o timbre convertido (SF2, audio, DX7) so pela categoria, sem os dados: o arquivo
       * nao tem o timbre. O resto abre e o pad fica livre */
      if (typeof p.b64 !== 'string' && p.type === undefined) { falta.vazios.push(np + 1); return null; }
      if (typeof p.b64 !== 'string' || !(p.type >= 0 && p.type <= 6)) throw new Error('timbre com dados inválidos');
      return { id: String(p.name), name: String(p.name).slice(0, 15), sub: String(p.sub || ''), cat: String(p.cat || ''), type: p.type, icon: p.icon | 0, fx: p.fx | 0, ...(p.tone >= 0 && p.tone <= 100 ? { tone: p.tone | 0 } : {}), ...(p.rev >= 0 && p.rev <= 100 ? { rev: p.rev | 0 } : {}), data: ub64(p.b64) };
    });
    const sons = Array.isArray(o.samples) ? o.samples.slice(0, B.NSAMP).map((p) => {
      if (!p) return null;
      const data = ub64(String(p.b64 || ''));
      if (!B.padOk(data)) throw new Error('sample com dados inválidos');
      return { id: B.limpa(String(p.name)), name: B.limpa(String(p.name)), sub: 'Sample', cat: 'Samples', type: B.T_SPAD, icon: 5, fx: 0, tipo: String(p.tipo || '').slice(0, 11), q: +p.q || 1, data };
    }) : [];
    const mesmo = (a, b) => a.length === b.length && a.every((v, k) => v === b[k]);
    novos.forEach((t, k) => {
      if (!t || t.cat !== 'Seus timbres' || lib.includes(t)) return;
      const ja = lib.find((x) => x.cat === t.cat && x.name === t.name && x.type === t.type && x.fx === t.fx && x.tone === t.tone && x.rev === t.rev && mesmo(x.data, t.data));
      if (ja) novos[k] = ja; else lib.push(t);
    });
    for (let i = 0; i < NP; i++) pads[i] = novos[i] || null;
    for (let i = 0; i < B.NSAMP; i++) { smp[i] = sons[i] || null; if (smp[i]) pads[B.SPAD0 + i % B.NSPAD] = null; }
    if (sons.length && sons.length <= B.NSPAD) poeBateria();      /* guardada antes da beta 6, que so tinha os samples de cima */
    if (window.Samples) window.Samples.novo();
    sel = o.sel >= 0 && o.sel < NP ? o.sel | 0 : 0;
    cam = o.cam >= 0 && o.cam < NP && pads[o.cam] ? o.cam | 0 : -1;
    ctls = Array.isArray(o.ctls) && o.ctls.length > 1 ? o.ctls.slice(0, B.MAX_CTL).map((p) => ({ nome: String((p && p.nome) || '').slice(0, 40), ctl: ctlDe(p && p.ctl) })) : [{ nome: '', ctl: ctlDe(o.ctl) }];
    cpre = 0; ctl = ctls[0].ctl; $('mapanome').value = ctls[0].nome;
    selB[0] = 0; selB[1] = 8;
    for (let i = 0; i < NP; i++) cores[i] = Array.isArray(o.cores) && o.cores[i] >= 0 && o.cores[i] < B.CORES.length ? o.cores[i] | 0 : 0;
    if (o.samples && sel >= B.SPAD0 && !pads[sel]) { const k = pads.findIndex(Boolean); sel = k < 0 ? 0 : k; }
    ouvindo = null;
    $('cfgnome').value = String(o.nome || '').slice(0, 40);
    tudo();
    if (typeof painelCtl === 'function') painelCtl();
    return falta;
  }
  /* o mapa do controlador vindo de um arquivo, conferido campo a campo (o que faltar fica no padrao) */
  function ctlDe(c) {                             /* aceita o mapa da 1.0 (um banco: o banco 2 fica no padrao) e o da 1.1 */
    const p = B.ctlPadrao();
    if (!c || !Array.isArray(c.knobs) || !Array.isArray(c.faders) || !Array.isArray(c.pads)) return p;
    const b7 = (x, d) => (x >= 0 && x <= 127 ? x | 0 : d);
    c.knobs.slice(0, 16).forEach((k, i) => { p.knobs[i] = { cc: k.cc & 127, ch: k.ch & 15, lo: b7(k.lo, 0), hi: b7(k.hi, 127) }; });
    c.faders.slice(0, 8).forEach((k, i) => { p.faders[i] = { cc: k.cc & 127, ch: k.ch & 15, lo: b7(k.lo, 0), hi: b7(k.hi, 127) }; });
    c.pads.slice(0, 32).forEach((k, i) => {
      p.pads[i] = { mode: k.mode >= 0 && k.mode <= 4 ? k.mode | 0 : 0, num: k.num & 127, ch: k.ch & 15, cor: k.cor >= 0 && k.cor < B.CORES.length ? k.cor | 0 : 0,
        msb: b7(k.msb, -1), lsb: b7(k.lsb, -1), v1: b7(k.v1, 0), v2: b7(k.v2, 127), hex: typeof k.hex === 'string' ? k.hex.slice(0, 64) : '' };
    });
    p.ped = [0, 1, 2, 3].includes(c.ped) ? c.ped : -1;
    if (c.exp) p.exp = { cc: b7(c.exp.cc, 11), ch: c.exp.ch >= 0 && c.exp.ch <= 15 ? c.exp.ch | 0 : -1, lo: b7(c.exp.lo, 0), hi: b7(c.exp.hi, 127) };
    p.toque = [0, 1, 2, 3].includes(c.toque) ? c.toque : -1;
    if (c.rodas) { const ch = (x) => (x >= 0 && x <= 15 ? x | 0 : -1); p.rodas = { pch: ch(c.rodas.pch), mch: ch(c.rodas.mch), mcc: c.rodas.mcc >= 0 && c.rodas.mcc <= 127 ? c.rodas.mcc | 0 : 1 }; }
    return p;
  }
  /* so o mapa do controlador, num arquivo proprio: um para cada teclado ou modulo que a pessoa controla */
  const baixa = (obj, arq) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' })); a.download = arq.replace(/[\\/:*?"<>|]/g, ' '); a.click(); };
  $('mapasalvar').onclick = () => {
    const nome = $('mapanome').value.trim() || 'meu mapa';
    baixa({ stage37mapa: 1, nome, ctl }, 'stage37 mapa - ' + nome + '.stage37');
    msg(`Mapa "${nome}" salvo na pasta de downloads.`, 5000);
  };
  $('mapaabrir').onclick = () => $('f_mapa').click();
  $('f_mapa').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (/\.smk37$/i.test(f.name) && window.MidiSuite) { window.MidiSuite.abre(f); return; }   /* preset do Midi Suite: a aba dele converte */
    try {
      const o = JSON.parse(await f.text());
      if (!o || !o.ctl || !(o.stage37mapa === 1 || o.stage37 === 1)) throw new Error('não é um arquivo do Stage 37');
      poeCtl(ctlDe(o.ctl), o.nome);
      painelCtl(); smk();
      msg(`Mapa "${$('mapanome').value || f.name}" aberto.` + (o.stage37 === 1 ? ' Peguei só o mapa do controlador desse arquivo; os timbres não mudaram.' : ''), 6000);
    } catch (err) {
      msg('Não consegui abrir esse arquivo: ' + err.message, 7000);
    }
  };
  $('cfgsalvar').onclick = () => {
    const nome = $('cfgnome').value.trim() || 'minha configuracao';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(cfgDe())], { type: 'application/json' }));
    a.download = 'stage37 - ' + nome.replace(/[\\/:*?"<>|]/g, ' ') + '.stage37';
    a.click();
    msg(`Configuração "${nome}" salva na pasta de downloads.`, 5000);
  };
  $('cfgabrir').onclick = () => $('f_cfg').click();
  let atuAbre = false;   /* o arquivo foi pedido pela caixa "Atualizar" do Inicio: depois de abrir, leva ao envio */
  $('f_cfg').onchange = async (e) => {
    const f = e.target.files[0], doInicio = atuAbre;
    atuAbre = false;
    e.target.value = '';
    if (!f) return;
    try {
      const falta = cfgPara(JSON.parse(await f.text()));
      const cabe = tam() <= bmax();
      msg(`Configuração "${$('cfgnome').value || f.name}" aberta.` + (falta.length ? ` Não achei na biblioteca: ${falta.join(', ')} (${FM1() ? 'a tecla ficou livre' : 'o pad ficou livre'}).` : '') + (falta.vazios.length ? ` O timbre ${FM1() ? 'da tecla' : 'do pad'} ${falta.vazios.join(', ')} não veio: este arquivo é de uma versão antiga do site, que não guardava o timbre convertido. Converta de novo e salve a configuração outra vez.` : '') + (cabe ? '' : ' Mas não coube tudo: veja embaixo do medidor o que tirar.'), falta.vazios.length ? 15000 : 7000);
      if (doInicio) irEnvio();
      avisa('config');
    } catch (err) {
      msg('Não consegui abrir esse arquivo: ' + err.message, 7000);
    }
  };
  const SOSMK = ['controlador', 'midisuite'];   /* abas que o FM-1 nao tem */
  function poeModelo(k) {
    if (!MODELOS[k]) return;
    modelo = k;
    try { localStorage.setItem('stage37.modelo', k); } catch (e) { /* */ }
    document.querySelectorAll('select.modelo').forEach((x) => { x.value = k; });
    if (k !== 'fm1') try { localStorage.setItem('stage37.smk', k); } catch (e) { /* */ }   /* para o seletor do alto voltar ao mesmo SMK-37 */
    document.querySelectorAll('.qual button').forEach((b) => { const on = (b.dataset.ap === 'fm1') === (k === 'fm1'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    (k === 'fm1' ? $('fmtec') : $('smk')).append($('tecl'));   /* o teclado de tocar: no SMK-37 e dele; no FM-1 e o outro teclado, ligado nele */
    document.body.classList.toggle('fm1', k === 'fm1');   /* o que so vale para um dos dois aparelhos (.sosmk / .sofm1) */
    if (k === 'fm1' && SOSMK.includes(location.hash.slice(1))) location.hash = '#timbres';
    document.querySelectorAll('.nm').forEach((x) => { x.textContent = MD().nome; });
    document.querySelectorAll('.nm0').forEach((x) => { x.textContent = MD().curto; });
    entregaKit();
    desenha();
    window.dispatchEvent(new Event('stage37modelo'));   /* o idioma.js troca as palavras que mudam de um aparelho para o outro */
  }
  document.querySelectorAll('.qual button').forEach((b) => { b.onclick = () => {
    if ((b.dataset.ap === 'fm1') === FM1()) return;
    let k = 'pro'; try { k = localStorage.getItem('stage37.smk') || 'pro'; } catch (e) { /* */ }
    poeModelo(b.dataset.ap === 'fm1' ? 'fm1' : k); controles();
  }; });
  document.querySelectorAll('select.modelo').forEach((x) => { x.onchange = () => poeModelo(x.value); });
  poeModelo(modelo);
  /* o editor mexeu no timbre do pad: o motor recebe de novo, e o que estava seguro continua soando */
  function editou(toca) {
    if (!M.node) { if (toca) ligar().then(() => editou(true)); else tudo(); return; }
    ouvindo = null;
    tudo();
    if (held.size) held.forEach((n) => M.send('on', n, 96));
    else if (toca) { const base = 60; M.seq([[10, 'on', base, 92], [10, 'on', base + 4, 84], [10, 'on', base + 7, 84], [900, 'off', base], [900, 'off', base + 4], [900, 'off', base + 7]]); }
  }
  window.Palco = { fabrica, poeFabrica, smp, poeSmp, bateFalta, poeBateria, kitFalta, poeKit, tocaSmp, corSmp, corDe, sel: () => sel, editou, msg, pads, lib, escolher, cfgDe, cfgPara, cores, ctlAtual: () => ctl, bmax, tudo, pacote, variante, modelo: () => modelo, poeModelo,
    poeMapa: (c, nome) => { poeCtl(ctlDe(c), nome); painelCtl(); smk(); msg(`Mapa "${$('mapanome').value}" aberto.`, 5000); avisa('mapa'); } };   /* o mapa que veio do Midi Suite (midisuite.js) */
  teclado();
  if (navigator.permissions && navigator.requestMIDIAccess)        /* so conecta sozinho se a pessoa ja permitiu antes */
    navigator.permissions.query({ name: 'midi' }).then((r) => { if (r.state === 'granted') midi(); }, () => {});
  tudo();
  /* ---------------------------------------------------------------- lembrar
   * o navegador guarda o que esta montado (volta igual ao reabrir o site) e o que foi enviado ao teclado por ultimo */
  const LS = { cfg: 'stage37.cfg', env: 'stage37.enviado' };
  const semNome = (o) => JSON.stringify(Object.assign({}, o, { nome: '' }));
  let salvo = '';
  function lembra() {
    try { const j = JSON.stringify(cfgDe()); if (j !== salvo) { localStorage.setItem(LS.cfg, j); salvo = j; noTeclado(); } } catch (e) { /* cheio ou bloqueado: segue sem lembrar */ }
  }
  function noTeclado() {
    let t = 'O site ainda não enviou nada para o teclado por este navegador.';
    try {
      const e = JSON.parse(localStorage.getItem(LS.env) || 'null');
      if (e) {
        const d = new Date(e.quando), igual = semNome(JSON.parse(e.cfg)) === semNome(cfgDe());
        t = `Último envio ao teclado: ${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. ` + (igual ? 'O que está na tela é o que está no teclado.' : 'Você mudou coisas depois disso: envie de novo para o teclado ficar igual à tela.');
      }
    } catch (e) { /* sem registro */ }
    document.querySelectorAll('.noteclado').forEach((x) => { x.textContent = t; });
  }
  /* quem guardou os 8 timbres de fabrica da 1.1 sem mexer (com o ENSEMBLE, que nao cabe mais no SMK-37 com Bluetooth e
   * pendrive) passa para os de fabrica de agora (B.PADRAO_SMK) */
  const FABRICA_12 = ['PIANO', 'DX PIANO', 'MOOG BASS', 'PAD LOW', 'GOSPEL', 'FULL ORGAN', 'FLAUTA', 'MINI LEAD'];
  const FABRICA_11 = ['PIANO', 'DX PIANO', 'ENSEMBLE', 'PAD LOW', 'JAZZ B3', 'FULL ORGAN', 'FLAUTA', 'MINI LEAD'];
  const FABRICA_B9 = [...B.PADRAO_SMK.slice(0, 11), 'STRINGS SLOW'];   /* a da beta 9: so o ultimo mudou (FLAUTA) */
  const migra = (o) => {
    if (o && Array.isArray(o.pads) && o.pads.length === NP && o.pads.every((p, i) => (i < 12 ? p && p.id === FABRICA_B9[i] && !p.b64 : !p))) {
      const t = lib.find((x) => x.name === 'FLAUTA');
      o.pads[11] = { id: t.id, cat: t.cat };
      return o;
    }
    if (modelo === 'mke' || !o || !Array.isArray(o.pads) || o.pads.length !== 8) return o;
    const deFab = (l) => o.pads.every((p, i) => p && p.id === l[i] && !p.b64);
    if (!deFab(FABRICA_11) && !(MD().usb && deFab(FABRICA_12))) return o;      /* os da 1.2 (com o PIANO grande) nao cabem mais no Pro, no Elite e no FM-1 */
    o.pads = Array.from({ length: NP }, (_, i) => { const t = lib.find((x) => x.name === PADRAO()[i]); return t ? { id: t.id, cat: t.cat } : null; });
    return o;
  };
  try { const j = localStorage.getItem(LS.cfg); if (j) { cfgPara(migra(JSON.parse(j))); salvo = j; } } catch (e) { /* registro velho ou quebrado: fica o padrao */ }
  aberto = true;
  entregaKit();
  noTeclado();
  setInterval(lembra, 1500);
  $('cfgzera').onclick = () => { if (confirm(FM1() ? 'Voltar aos timbres iniciais do site? Os timbres desta tela serão trocados. O seu FM-1 não muda até você enviar de novo.' : 'Voltar aos timbres iniciais do site? Os pads, as cores e o mapa do controlador desta tela serão trocados. O seu teclado não muda até você enviar de novo.')) { try { localStorage.removeItem(LS.cfg); localStorage.removeItem('stage37.smp4'); } catch (e) { /* */ } location.reload(); } };
  document.querySelectorAll('.enviar').forEach((b) => { b.onclick = instalar; });
  function irEnvio() { location.hash = '#timbres'; setTimeout(() => { const h = $('envtitulo'); if (h) h.scrollIntoView({ behavior: 'smooth' }); }, 60); }
  $('atuvai').onclick = irEnvio;
  $('atuabre').onclick = () => { atuAbre = true; $('f_cfg').click(); };
  /* ---------------------------------------------------------------- abas */
  const ABAS = ['inicio', 'timbres', 'controlador', 'midisuite', 'instalar', 'pendrive', 'manual', 'feedback', 'versoes', 'sobre'];
  /* celular e tablet: do topo, so a fileira das abas fica presa na tela, e a aba aberta aparece no meio dela */
  const topoEl = document.querySelector('.topo'), abasEl = $('abas');
  const abasMais = () => abasEl.classList.toggle('mais', abasEl.scrollLeft + abasEl.clientWidth < abasEl.scrollWidth - 4);
  function topoCel() {
    const cel = matchMedia('(max-width:1000px)').matches, on = abasEl.querySelector('a.on');
    topoEl.style.top = cel ? 6 - abasEl.offsetTop + 'px' : '';
    if (cel && on) abasEl.scrollLeft = on.offsetLeft - abasEl.offsetLeft - (abasEl.clientWidth - on.offsetWidth) / 2;
    abasMais();
  }
  abasEl.addEventListener('scroll', abasMais, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(topoCel).observe(topoEl);
  /* os desenhos dos teclados foram feitos para 860px ou mais: em tela menor, encolhem por igual ate caber, sem cortar nem mudar a proporcao */
  const DES = ['smk', 'fmp', 'fmtec', 'fmmapa'].map($).filter(Boolean);
  function encaixa() {
    DES.forEach((e) => { const w = e.parentElement.clientWidth; if (!w) return; const p = w < 860; e.classList.toggle('cabe', p); e.style.zoom = p ? w / 860 : ''; e.parentElement.style.overflowX = p ? 'hidden' : ''; });
  }
  if (window.ResizeObserver) { const ro = new ResizeObserver(encaixa); DES.forEach((e) => ro.observe(e.parentElement)); }
  addEventListener('resize', encaixa); encaixa();
  /* virou o celular com o desenho na tela: ele continua na tela, agora inteiro */
  if (window.IntersectionObserver) {
    const vendo = new Set();
    const io = new IntersectionObserver((l) => l.forEach((x) => vendo[x.isIntersecting ? 'add' : 'delete'](x.target)));
    ['smk', 'fmp'].forEach((i) => { if ($(i)) io.observe($(i)); });
    matchMedia('(orientation:landscape)').addEventListener('change', () => { const e = [...vendo][0]; if (e && innerWidth <= 1000 && !document.querySelector('.gbts')) setTimeout(() => { encaixa(); e.scrollIntoView({ block: 'start' }); }, 250); });
  }
  function aba() {
    if (FM1() && SOSMK.includes(location.hash.slice(1))) { location.hash = '#timbres'; return; }
    const n = ABAS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'inicio';
    document.querySelectorAll('[data-aba]').forEach((e) => e.classList.toggle('fora', !e.dataset.aba.split(' ').includes(n)));
    document.querySelectorAll('#abas a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + n));
    topoCel();
    if ((n === 'timbres' || n === 'controlador') && modoCtl !== (n === 'controlador')) { modoCtl = n === 'controlador'; smk(); if (!modoCtl) tudo(); }
    window.scrollTo(0, 0);
  }
  /* a aba Feedback: o formulario do Google abre com o aparelho, a versao e os timbres montados aqui ja preenchidos */
  const FB = { url: 'https://docs.google.com/forms/d/e/1FAIpQLSc7WBETk74jKkh6aJ0td8w5XF2E2KuVbV_-szacwHsWJvVxQg/viewform', ap: 209767291, ver: 1382038635, timbres: 1727886248 };
  function fbLink() {
    const t = padsFw().slice(0, nPads()).map((p, i) => { const b = smpDe(i) && smp[i - B.SPAD0 + B.NSPAD], a = smpDe(i) ? smp[i - B.SPAD0] : p; return [a && (i + 1) + ' ' + a.name, b && (i + 1) + ' embaixo ' + b.name].filter(Boolean).join(', '); }).filter(Boolean).join(', ');
    const q = new URLSearchParams({ usp: 'pp_url', ['entry.' + FB.ap]: MODELOS[$('fbap').value].nome, ['entry.' + FB.ver]: $('fbver').value, ['entry.' + FB.timbres]: t });
    $('fbabre').href = FB.url + '?' + q;
  }
  const fbAba = () => { if (location.hash === '#feedback') { $('fbap').value = modelo; fbLink(); } };
  document.querySelectorAll('[data-ap]').forEach((b) => b.addEventListener('click', () => setTimeout(fbAba)));
  $('fbabre').addEventListener('click', fbLink);
  $('fbap').onchange = $('fbver').onchange = fbLink;
  window.addEventListener('hashchange', fbAba);
  window.addEventListener('hashchange', aba);
  fbAba();
  aba();
})();
