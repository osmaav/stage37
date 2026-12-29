/* Stage 37: converte músicas (MP3, WAV, M4A...) para o WAV que o pendrive toca: 44100 Hz, 16 bits, estéreo.
 * Tudo no navegador (decodeAudioData + OfflineAudioContext): nenhum arquivo sai do computador. O Chrome abre MP3, WAV,
 * M4A/AAC, FLAC, OGG, Opus, WebM e o audio de video MP4; AIFF (o do Mac) e lido aqui mesmo (aiff); WMA nao abre. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const en = () => !!(window.STAGE37_IDIOMA && window.STAGE37_IDIOMA.get() === 'en');
  const T = (pt, ing) => (en() ? ing : pt);

  /* AudioBuffer (44100 Hz) -> WAV PCM 16 bits estéreo. o: as partes da musica { marcas: [{ q, nome }], tom, volta }, no
   * formato padrao do WAV ("cue " e LIST/adtl/labl), mais o pedaco "s37m" (versao, tonica 0 a 11 ou 255, repetir) */
  function wav(buf, o) {
    const n = buf.length, l = buf.getChannelData(0), r = buf.numberOfChannels > 1 ? buf.getChannelData(1) : l;
    const txt = (s) => [...new TextEncoder().encode(s)], u32 = (v) => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24];
    const ck = (id, b) => [...txt(id), ...u32(b.length), ...b, ...(b.length & 1 ? [0] : [])];
    let ex = [];
    if (o) {
      const m = o.marcas;
      if (m.length) {
        ex = ck('cue ', [...u32(m.length), ...m.flatMap((x, i) => [...u32(i + 1), ...u32(x.q), ...txt('data'), ...u32(0), ...u32(0), ...u32(x.q)])]);
        ex.push(...ck('LIST', [...txt('adtl'), ...m.flatMap((x, i) => ck('labl', [...u32(i + 1), ...txt(x.nome), 0]))]));
      }
      ex.push(...ck('s37m', [1, o.tom, o.volta ? 1 : 0, 0]));
      ex.push(...ck('JUNK', new Array((512 - (36 + ex.length + 16) % 512) % 512).fill(0)));   /* o som comeca num setor inteiro */
    }
    const h = 44 + ex.length, dv = new DataView(new ArrayBuffer(h + n * 4)), u8 = new Uint8Array(dv.buffer);
    u8.set([...txt('RIFF'), ...u32(h - 8 + n * 4), ...txt('WAVE'), ...ck('fmt ', [1, 0, 2, 0, ...u32(44100), ...u32(176400), 4, 0, 16, 0]), ...ex, ...txt('data'), ...u32(n * 4)]);
    for (let i = 0, k = h; i < n; i++) {
      for (const c of [l, r]) {
        const v = Math.max(-1, Math.min(1, c[i]));
        dv.setInt16(k, v < 0 ? v * 32768 : v * 32767, true);
        k += 2;
      }
    }
    return new Blob([dv.buffer], { type: 'audio/wav' });
  }

  /* AIFF / AIFF-C sem compressao (NONE, sowt): PCM de 8, 16, 24 ou 32 bits -> AudioBuffer. null se nao for */
  function aiff(ab, ctx) {
    const dv = new DataView(ab), tag = (o) => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
    if (ab.byteLength < 12 || tag(0) !== 'FORM' || (tag(8) !== 'AIFF' && tag(8) !== 'AIFC')) return null;
    let ch = 0, n = 0, bits = 0, sr = 0, le = false, dados = -1;
    for (let o = 12; o + 8 <= ab.byteLength;) {
      const id = tag(o), tam = dv.getUint32(o + 4);
      if (id === 'COMM') {
        ch = dv.getUint16(o + 8); n = dv.getUint32(o + 10); bits = dv.getUint16(o + 14);
        const ex = dv.getUint16(o + 16) & 0x7FFF, hi = dv.getUint32(o + 18), lo = dv.getUint32(o + 22);
        sr = (hi * 4294967296 + lo) * Math.pow(2, ex - 16383 - 63);       /* o numero de 80 bits da taxa */
        if (tag(8) === 'AIFC') { const c = tag(o + 26); if (c === 'sowt') le = true; else if (c !== 'NONE') return null; }
      } else if (id === 'SSND') dados = o + 16 + dv.getUint32(o + 8);
      o += 8 + tam + (tam & 1);
    }
    if (!ch || !n || dados < 0 || !sr || ![8, 16, 24, 32].includes(bits)) return null;
    const by = bits / 8, buf = ctx.createBuffer(ch, n, Math.round(sr));
    n = Math.min(n, Math.floor((ab.byteLength - dados) / (by * ch)));
    for (let c = 0; c < ch; c++) {
      const out = buf.getChannelData(c);
      for (let i = 0, o = dados + c * by; i < n; i++, o += by * ch) {
        let v;
        if (bits === 8) v = dv.getInt8(o) / 128;
        else if (bits === 16) v = dv.getInt16(o, le) / 32768;
        else if (bits === 24) v = (le ? (dv.getInt8(o + 2) << 16) | (dv.getUint8(o + 1) << 8) | dv.getUint8(o) : (dv.getInt8(o) << 16) | (dv.getUint8(o + 1) << 8) | dv.getUint8(o + 2)) / 8388608;
        else v = dv.getInt32(o, le) / 2147483648;
        out[i] = v;
      }
    }
    return buf;
  }

  async function decodifica(f) {                       /* -> AudioBuffer estéreo de 44100 Hz */
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    let a;
    try {
      const ab = await f.arrayBuffer();
      a = aiff(ab, ctx) || await ctx.decodeAudioData(ab);
    } finally { ctx.close && ctx.close(); }
    const n = Math.ceil(a.duration * 44100);
    const off = new OfflineAudioContext(2, n, 44100);   /* muda para 44100 Hz e para estéreo */
    const src = off.createBufferSource();
    src.buffer = a;
    src.connect(off.destination);
    src.start();
    return off.startRendering();
  }
  const converte = async (f) => wav(await decodifica(f));

  /* o nome do arquivo no pendrive, com ate 30 letras: o teclado guarda so as 33 primeiras, e dois nomes compridos com o mesmo
   * comeco seriam o mesmo para ele. Fica o comeco e o fim, que e onde costuma estar a diferenca. feitos: os nomes ja usados */
  function nomeCurto(nome, ext, feitos) {
    const M = 30, L = (s) => [...s].length;
    let s = nome.normalize('NFC').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
    if (L(s) > M) {
      const p = s.split(' ');
      let a = '', b = '';
      while (p.length && L(a) + L(p[0]) + 1 <= 18) a = (a + ' ' + p.shift()).trim();
      while (p.length && L(a) + L(b) + L(p[p.length - 1]) + 2 <= M) b = (p.pop() + ' ' + b).trim();
      const solta = /^(\S{1,2}|que|das|dos|com|por|the|and|for)$/i;                  /* "de", "do", "-" soltos na emenda */
      { const x = a.split(' '), y = b.split(' '); while (x.length > 1 && solta.test(x[x.length - 1])) x.pop(); while (y.length > 1 && solta.test(y[0]) && !/\d/.test(y[0])) y.shift(); a = x.join(' '); b = y.join(' '); }
      if (!a || !b) { const c = [...s]; a = a || c.slice(0, 16).join(''); b = c.slice(-(M - 1 - L(a))).join('').trim(); }
      s = (a + ' ' + b).replace(/^[\s_.-]+|[\s_.-]+$/g, '');
    }
    s = s || 'audio';
    for (let k = 2, c = s; feitos && feitos.has(s.toLowerCase()); k++) s = [...c].slice(0, M - 1 - String(k).length).join('').trim() + ' ' + k;
    if (feitos) feitos.add(s.toLowerCase());
    return s + ext;
  }
  function nomeWav(nome, feitos) { return nomeCurto(nome.replace(/\.[^.]+$/, ''), '.wav', feitos); }   /* "Minha música.mp3" -> "Minha música.wav" */
  const encurtou = (antes, depois) => antes.replace(/\.[^.]+$/, '').trim() !== depois.replace(/\.[^.]+$/, '');

  async function escolheu(e) {
    const fs = [...e.target.files];
    const txt = $('pentxt'), lista = $('penlista');
    lista.innerHTML = '';
    const feitos = new Set();
    let ok = 0, curtos = 0;
    for (let i = 0; i < fs.length; i++) {
      const f = fs[i];
      txt.textContent = T(`Convertendo ${i + 1} de ${fs.length}: ${f.name}…`, `Converting ${i + 1} of ${fs.length}: ${f.name}…`);
      try {
        const b = await converte(f);
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = nomeWav(f.name, feitos);
        if (encurtou(f.name, a.download)) curtos++;
        a.textContent = '⬇ ' + a.download + ' (' + (b.size / 1048576).toFixed(1) + ' MB)';
        lista.appendChild(a);
        a.click();
        ok++;
      } catch (err) {
        const d = document.createElement('div');
        d.className = 'sub';
        d.textContent = /\.wma$/i.test(f.name)
          ? T(`${f.name}: WMA não abre no navegador. Converta em outro programa para MP3 ou WAV.`, `${f.name}: WMA doesn't open in the browser. Convert it to MP3 or WAV in another program.`)
          : T(`Não consegui ler ${f.name}: o navegador não abre esse formato, ou o arquivo está danificado.`, `Couldn't read ${f.name}: the browser can't open this format, or the file is damaged.`);
        lista.appendChild(d);
      }
    }
    txt.textContent = (ok
      ? T(`Pronto: ${ok} ${ok > 1 ? 'arquivos convertidos' : 'arquivo convertido'}. Copie para o pendrive. Se o navegador perguntar, permita baixar vários arquivos; os links ficam aqui embaixo.`,
          `Done: ${ok} ${ok > 1 ? 'files' : 'file'} converted. Copy to the flash drive. If the browser asks, allow multiple downloads; the links stay below.`)
      : T('Nenhum arquivo convertido.', 'No file converted.'))
      + (curtos ? T(' Os nomes compridos foram encurtados para o teclado não confundir um arquivo com outro.', ' Long names were shortened so the keyboard does not mix the files up.') : '');
    e.target.value = '';
  }

  /* ---- as partes de uma musica: estrofe, refrao, ponte... As setas do teclado andam entre elas (pen_toca.h) ---- */
  const R = 44100, MAXP = 24, NOMES = [['Intro', 'Intro'], ['Estrofe', 'Verse'], ['Pré-refrão', 'Pre-chorus'], ['Refrão', 'Chorus'], ['Ponte', 'Bridge'], ['Solo', 'Solo'], ['Final', 'Ending']];
  const TONS = ['Dó (C)', 'Dó# (C#)', 'Ré (D)', 'Mi♭ (Eb)', 'Mi (E)', 'Fá (F)', 'Fá# (F#)', 'Sol (G)', 'Lá♭ (Ab)', 'Lá (A)', 'Si♭ (Bb)', 'Si (B)'];
  const TOM_EN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const pm = { buf: null, nome: '', marcas: [], pos: 0, ctx: null, src: null, t0: 0, picos: null, sel: -1 };
  const tempo = (q) => { const s = q / R; return Math.floor(s / 60) + ':' + (s % 60).toFixed(1).padStart(4, '0'); };
  const fala = (s, fim) => { $('pmtxt').textContent = fim ? '' : s; $('pmfim').textContent = fim ? s : ''; };   /* fim: o recado da musica pronta fica junto do botao de baixar */
  /* um WAV que ja tem partes (daqui ou de um editor de audio): elas voltam para a tela */
  function leMarcas(ab) {
    const dv = new DataView(ab), fim = ab.byteLength, u = (o) => dv.getUint32(o, true), id = (o) => String.fromCharCode(...new Uint8Array(ab, o, 4)), cues = new Map(), sai = { marcas: [], tom: 255, volta: false };
    if (fim < 12 || id(0) !== 'RIFF' || id(8) !== 'WAVE') return sai;
    let sr = R;
    for (let o = 12, v = 0; o + 8 <= fim && v < 64; v++) {
      const k = id(o), t = u(o + 4), a = o + 8;
      if (a + t > fim && k !== 'data') break;
      if (k === 'fmt ' && t >= 16) sr = u(a + 4) || R;
      else if (k === 'cue ' && t >= 4) for (let i = 0; i < Math.min(u(a), MAXP) && 4 + (i + 1) * 24 <= t; i++) cues.set(u(a + 4 + i * 24), { q: u(a + 24 + i * 24), nome: '' });
      else if (k === 's37m' && t >= 4 && dv.getUint8(a) === 1) { sai.tom = dv.getUint8(a + 1) < 12 ? dv.getUint8(a + 1) : 255; sai.volta = !!(dv.getUint8(a + 2) & 1); }
      else if (k === 'LIST' && t >= 4 && id(a) === 'adtl')
        for (let p = a + 4; p + 12 <= a + t;) {
          const n = u(p + 4), c = cues.get(u(p + 8));
          if (n < 4 || p + 8 + n > a + t) break;
          if (id(p) === 'labl' && c) c.nome = new TextDecoder().decode(new Uint8Array(ab, p + 12, n - 4)).replace(/\0[\s\S]*$/, '');
          p += 8 + n + (n & 1);
        }
      o = a + t + (t & 1);
    }
    sai.marcas = [...cues.values()].map((c) => ({ q: Math.round(c.q * R / sr), nome: limpaNome(c.nome) || T('Parte', 'Part') }));
    return sai;
  }
  /* o teclado mostra 14 letras, das que a tela dele tem (Latin-1) */
  function limpaNome(s) { return [...s.normalize('NFC')].filter((c) => { const n = c.charCodeAt(0); return c.length === 1 && n >= 32 && n < 256 && !(n > 126 && n < 160); }).join('').trim().slice(0, 14); }
  const onde = () => (pm.src ? Math.min(pm.buf.length, pm.pos + Math.round((pm.ctx.currentTime - pm.t0) * R)) : pm.pos);
  function para() {
    if (!pm.src) return;
    pm.pos = onde(); pm.src.onended = null;
    try { pm.src.stop(); } catch (e) { /* ja tinha acabado */ }
    pm.src = null;
    $('pmtoca').textContent = T('▶ Tocar', '▶ Play');
  }
  function toca(q) {
    if (!pm.buf) return;
    para();
    if (q !== undefined) pm.pos = Math.max(0, Math.min(pm.buf.length - 1, q));
    if (pm.pos >= pm.buf.length - 1) pm.pos = 0;
    pm.ctx = pm.ctx || new (window.AudioContext || window.webkitAudioContext)();
    pm.ctx.resume();
    const s = pm.ctx.createBufferSource();
    s.buffer = pm.buf; s.connect(pm.ctx.destination); s.start(0, pm.pos / R);
    s.onended = () => { if (pm.src === s) { pm.src = null; pm.pos = 0; $('pmtoca').textContent = T('▶ Tocar', '▶ Play'); desenha(); } };
    pm.src = s; pm.t0 = pm.ctx.currentTime;
    $('pmtoca').textContent = T('❚❚ Pausar', '❚❚ Pause');
    requestAnimationFrame(anda);
  }
  function anda() { desenha(); if (pm.src) requestAnimationFrame(anda); }
  function anda5(s) { const q = Math.max(0, Math.min(pm.buf.length - 1, onde() + s * R)); if (pm.src) toca(q); else { pm.pos = q; desenha(); } }
  /* o desenho: em cima a musica inteira, embaixo os 8 segundos em volta do ponto de agora */
  function desenha() {
    const c = $('pmonda');
    if (!pm.buf || !c.clientWidth) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr), g = c.getContext('2d'), n = pm.buf.length, q = onde();
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    g.fillStyle = '#060908'; g.fillRect(0, 0, w, h);
    const P = pm.picos, faixa = (y, alt, a, b, letra) => {
      const nx = (v) => (v - a) / (b - a) * w;
      for (let x = 0; x < w; x++) {
        const i = Math.floor((a + (b - a) * x / w) / 128), j = Math.max(i + 1, Math.floor((a + (b - a) * (x + 1) / w) / 128));
        let v = 0;
        for (let k = Math.max(0, i); k < j && k < P.length; k++) if (P[k] > v) v = P[k];
        g.fillStyle = a + (b - a) * x / w < q ? '#2ee670' : '#2c6b48';
        g.fillRect(x, y + alt / 2 - v * alt / 2, 1, Math.max(1, v * alt));
      }
      g.font = `${12 * dpr}px system-ui, sans-serif`;
      let livre = -1;
      pm.marcas.forEach((m, k) => {
        const x = nx(m.q);
        if (x < 0 || x > w) return;
        g.fillStyle = k === pm.sel ? '#ffb547' : '#f4faf6';
        g.fillRect(x, y, dpr * 1.5, alt);
        if (letra && x >= livre) { g.fillText(m.nome, x + 5 * dpr, y + 13 * dpr); livre = x + 12 * dpr + g.measureText(m.nome).width; }
      });
      g.fillStyle = '#ff5b5b'; g.fillRect(nx(q), y, dpr * 1.5, alt);
    };
    const a = q - 4 * R;
    faixa(0, h * 0.4, 0, n, false);
    g.fillStyle = '#26342d'; g.fillRect(0, h * 0.43, w, dpr);
    faixa(h * 0.46, h * 0.54, a, a + 8 * R, true);
    $('pmtempo').textContent = tempo(q) + ' / ' + tempo(n);
  }
  /* o comeco do som mais perto do toque: quem marca ouvindo aperta um pouco depois da batida */
  function encaixa(q) {
    const d = pm.buf.getChannelData(0), H = 220, ini = Math.max(0, Math.floor(q - 0.22 * R)), fim = Math.min(d.length - H * 3, q + 0.08 * R);
    let ant = 1e-4, me = 0, onda = q;
    for (let i = ini - 6 * H; i < fim; i += H) {
      let s = 0;
      for (let k = Math.max(0, i); k < i + H; k++) s += d[k] * d[k];
      s = Math.sqrt(s / H);
      const sobe = (s - ant) * Math.min(4, s / (ant + 1e-4));
      if (i >= ini && sobe > me) { me = sobe; onda = i; }
      ant = ant * 0.7 + s * 0.3;
    }
    return me > 0.02 ? Math.max(0, onda - 60) : q;
  }
  function marca(i) {
    if (!pm.buf) return;
    if (pm.marcas.length >= MAXP) { fala(T(`Cada música pode ter até ${MAXP} partes.`, `Each song can have up to ${MAXP} parts.`)); return; }
    const agora = onde(), q = agora < R / 4 ? 0 : pm.src ? encaixa(agora) : agora, base = i < 0 ? T('Parte', 'Part') : T(...NOMES[i]);
    if (pm.marcas.some((m) => Math.abs(m.q - q) < R / 2)) { fala(T('Já tem uma parte marcada aqui.', 'There is already a part marked here.')); return; }
    const k = pm.marcas.filter((m) => m.nome === base || m.nome.startsWith(base + ' ')).length, m = { q, nome: k || i < 0 ? `${base} ${k + 1}` : base };
    pm.marcas.push(m); pm.marcas.sort((a, b) => a.q - b.q); pm.sel = pm.marcas.indexOf(m);
    fala(T(`${m.nome} marcada em ${tempo(q)}.`, `${m.nome} marked at ${tempo(q)}.`));
    partes(); desenha();
  }
  function partes() {
    const L = $('pmlista'); L.innerHTML = '';
    pm.marcas.forEach((m, i) => {
      const d = document.createElement('div'); d.className = 'pmparte' + (i === pm.sel ? ' on' : '');
      const bt = (t, nome, f) => { const b = document.createElement('button'); b.className = 'mini'; b.type = 'button'; b.textContent = t; b.title = nome; b.setAttribute('aria-label', nome); b.onclick = f; d.appendChild(b); return b; };
      const h = document.createElement('span'); h.className = 'pmhora'; h.textContent = tempo(m.q);
      const muda = (s) => { const a = i ? pm.marcas[i - 1].q + R / 4 : 0, b = i + 1 < pm.marcas.length ? pm.marcas[i + 1].q - R / 4 : pm.buf.length - R / 4; m.q = Math.round(Math.max(a, Math.min(b, m.q + s * R))); pm.sel = i; h.textContent = tempo(m.q); toca(m.q); };
      const n = document.createElement('input'); n.type = 'text'; n.value = m.nome; n.maxLength = 14; n.setAttribute('aria-label', T('Nome da parte', 'Part name'));
      n.onchange = () => { m.nome = limpaNome(n.value) || T('Parte', 'Part'); n.value = m.nome; desenha(); };
      bt('▶', T('Ouvir a partir daqui', 'Listen from here'), () => { pm.sel = i; L.querySelectorAll('.pmparte').forEach((x, k) => x.classList.toggle('on', k === i)); toca(m.q); });
      d.append(h, n);
      bt('−', T('Um pouco antes', 'A little earlier'), () => muda(-0.03));
      bt('+', T('Um pouco depois', 'A little later'), () => muda(0.03));
      bt('✕', T('Apagar esta parte', 'Delete this part'), () => { pm.marcas.splice(i, 1); pm.sel = -1; partes(); desenha(); });
      L.appendChild(d);
    });
  }
  async function abreMusica(e) {
    const f = e.target.files[0];
    if (!f) return;
    para(); pm.buf = null; $('pmcaixa').hidden = true;
    fala(T(`Abrindo ${f.name}…`, `Opening ${f.name}…`));
    try {
      const m = leMarcas(await f.arrayBuffer());
      pm.buf = await decodifica(f);
      const d = pm.buf.getChannelData(0), P = new Float32Array(Math.ceil(d.length / 128));
      let max = 0.01;
      for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > P[i >> 7]) P[i >> 7] = v; if (v > max) max = v; }
      for (let i = 0; i < P.length; i++) P[i] /= max;
      Object.assign(pm, { nome: f.name, picos: P, pos: 0, sel: -1, marcas: m.marcas.filter((x) => x.q < pm.buf.length - R / 4).sort((a, b) => a.q - b.q) });
      $('pmtom').value = m.tom; $('pmvolta').checked = m.volta;
      $('pmcaixa').hidden = false;
      partes(); desenha();
      fala(pm.marcas.length ? T(`${f.name}: ${pm.marcas.length} partes já marcadas.`, `${f.name}: ${pm.marcas.length} parts already marked.`) : T(`${f.name}: toque em Tocar e marque cada parte quando ela começar.`, `${f.name}: press Play and mark each part as it starts.`));
    } catch (err) {
      pm.buf = null;
      fala(T(`Não consegui ler ${f.name}: o navegador não abre esse formato, ou o arquivo está danificado.`, `Couldn't read ${f.name}: the browser can't open this format, or the file is damaged.`));
    }
    e.target.value = '';
  }
  /* repetir sem parar: tira o que e mais baixo nas pontas (o pad que nasce e morre) e emenda o fim no comeco, em 3 s */
  function semParar(buf) {
    const H = 4410, l = buf.getChannelData(0), nb = Math.floor(buf.length / H), e = [];
    for (let i = 0; i < nb; i++) { let s = 0; for (let k = i * H; k < (i + 1) * H; k += 2) s += l[k] * l[k]; e.push(Math.sqrt(s)); }
    const lim = [...e].sort((a, b) => a - b)[nb >> 1] * 0.6;
    let a = 0, b = nb;
    while (a < b && e[a] < lim) a++;
    while (b > a && e[b - 1] < lim) b--;
    if ((b - a) * H < 2 * R) { a = 0; b = nb; }
    const n = (b - a) * H, x = Math.min(3 * R, n >> 2), N = n - x, ctx = new OfflineAudioContext(2, N, R), o = ctx.createBuffer(2, N, R);
    for (let c = 0; c < 2; c++) {
      const s = buf.getChannelData(c).subarray(a * H, b * H), d = o.getChannelData(c);
      d.set(s.subarray(0, N));
      for (let i = 0; i < x; i++) { const t = i / x * Math.PI / 2; d[i] = Math.min(1, Math.max(-1, s[i] * Math.sin(t) + s[N + i] * Math.cos(t))); }
    }
    return { buf: o, tira: a * H };
  }
  function baixaMusica() {
    if (!pm.buf) return;
    const volta = $('pmvolta').checked, v = volta ? semParar(pm.buf) : { buf: pm.buf, tira: 0 };
    const marcas = pm.marcas.map((m) => ({ q: Math.max(0, m.q - v.tira), nome: m.nome })).filter((m) => m.q < v.buf.length - R / 4);
    const b = wav(v.buf, { marcas, tom: +$('pmtom').value, volta }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = nomeWav(pm.nome);
    a.textContent = '⬇ ' + a.download + ' (' + (b.size / 1048576).toFixed(1) + ' MB)';
    $('pmpronto').appendChild(a); a.click();
    fala(T(`Pronto: ${a.download}. Copie para o pendrive.`, `Done: ${a.download}. Copy it to the flash drive.`), 1);
  }
  /* os botoes e o tom sao feitos aqui: mudam com o idioma */
  function pmTextos() {
    const B = $('pmnomes'), s = $('pmtom'), v = s.value || '255';
    B.innerHTML = '';
    [...NOMES.map((x) => T(...x)), T('Outra', 'Other')].forEach((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => marca(i < NOMES.length ? i : -1); B.appendChild(b); });
    s.innerHTML = '';
    [[255, T('Não sei', "I don't know")], ...TONS.map((t, i) => [i, en() ? TOM_EN[i] : t])].forEach(([k, t]) => { const o = document.createElement('option'); o.value = k; o.textContent = t; s.appendChild(o); });
    s.value = v;
    $('pmtoca').textContent = pm.src ? T('❚❚ Pausar', '❚❚ Pause') : T('▶ Tocar', '▶ Play');
    partes();
  }
  function pmInicio() {
    if (!$('f_parte')) return;
    $('f_parte').addEventListener('change', abreMusica);
    $('pmtoca').onclick = () => { if (pm.src) { para(); desenha(); } else toca(); };
    $('pmvolta5').onclick = () => anda5(-5);
    $('pmvai5').onclick = () => anda5(5);
    $('pmbaixa').onclick = baixaMusica;
    $('pmonda').addEventListener('pointerdown', (ev) => {
      if (!pm.buf) return;
      const r = ev.currentTarget.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width, q = (ev.clientY - r.top) / r.height < 0.45 ? x * pm.buf.length : onde() + (x - 0.5) * 8 * R;
      if (pm.src) toca(Math.round(q)); else { pm.pos = Math.round(Math.max(0, Math.min(pm.buf.length - 1, q))); desenha(); }
    });
    window.addEventListener('resize', desenha);
    window.addEventListener('hashchange', () => { if (location.hash !== '#pendrive') { para(); } });
    pmTextos();
    new MutationObserver(pmTextos).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }

  /* ---- timbre que toca do pendrive: um SF2 vira .s37 (pendrive_som.js) ---- */
  let sf = null, fazendo = false;
  const diz = (s) => { $('pensftxt').textContent = s; $('pensffim').textContent = ''; }, fez = (s) => { $('pensffim').textContent = s; };
  function lista() {
    const q = $('pensfbusca').value.toLowerCase(), L = $('pensflista');
    L.innerHTML = '';
    for (const p of sf.presets) {
      if (!p.name.toLowerCase().includes(q)) continue;
      const o = document.createElement('option');
      o.value = p.i; o.textContent = String(p.bank).padStart(3, '0') + ':' + String(p.preset).padStart(3, '0') + '  ' + p.name;
      L.appendChild(o);
    }
    if (L.options.length) L.selectedIndex = 0;
  }
  async function abriu(e) {
    const f = e.target.files[0];
    if (!f) return;
    sf = null; $('pensf2').hidden = true;
    diz(T(`Lendo ${f.name}…`, `Reading ${f.name}…`));
    try {
      sf = window.Banco.sf2Parse(await f.arrayBuffer());
      $('pensfbusca').value = '';
      lista();
      $('pensf2').hidden = false;
      diz(T(`${f.name} aberto. Tem ${sf.presets.length} ${sf.presets.length > 1 ? 'timbres: escolha um e toque' : 'timbre: toque'} em Fazer o arquivo.`, `${f.name} is open. ${sf.presets.length} ${sf.presets.length > 1 ? 'sounds: choose one and press' : 'sound: press'} Make the file.`));
      mostra($('pensftxt'));
    } catch (err) {
      if (/SF3/.test(err.message)) diz(T(`${f.name} é um SF3, que vem comprimido. Abra no programa Polyphone e salve como .sf2.`, `${f.name} is an SF3, which is compressed. Open it in the Polyphone app and save it as .sf2.`));
      else diz(T(`Não consegui ler ${f.name}: não é um SoundFont .sf2, está danificado ou é grande demais para este aparelho.`, `Couldn't read ${f.name}: it isn't an .sf2 SoundFont, it is damaged, or it is too large for this device.`));
    }
    e.target.value = '';
  }
  async function faz() {
    const v = $('pensflista').value;
    if (!sf || fazendo) return;
    if (v === '') { fez(T('Escolha um timbre da lista.', 'Choose a sound from the list.')); return; }
    fazendo = true; $('pensfaz').disabled = true;
    try {
      const r = await window.PendriveSom.sf2(sf, +v, {}, (x) => { fez(T(`Fazendo o arquivo: ${Math.round(x * 100)}%`, `Making the file: ${Math.round(x * 100)}%`)); return new Promise((ok) => setTimeout(ok)); });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([r.dados], { type: 'application/octet-stream' }));
      a.download = nomeCurto(r.nome, '.s37');
      a.textContent = '⬇ ' + a.download + ' (' + (r.dados.length / 1048576).toFixed(1) + ' MB)';
      $('pensfpronto').appendChild(a);
      a.click();
      fez(T(`Pronto: ${a.download}. Copie para o pendrive.`, `Done: ${a.download}. Copy it to the flash drive.`));
    } catch (err) {
      fez(T('Não consegui converter este timbre: ', "Couldn't convert this sound: ") + (err && err.message || err));
    }
    fazendo = false; $('pensfaz').disabled = false;
  }

  /* o que acabou de aparecer precisa estar na tela, sem a pessoa ter de procurar */
  function mostra(e) {
    const r = e.getBoundingClientRect();
    if (r.top < 90 || r.bottom > innerHeight - 220) scrollBy({ top: r.top - innerHeight * 0.3, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  }
  function inicio() {
    document.querySelectorAll('button[data-arq]').forEach((b) => { b.onclick = () => $(b.dataset.arq).click(); });
    document.addEventListener('click', (ev) => {
      const l = ev.target.closest && ev.target.closest('a[data-abre]'); if (!l) return;
      ev.preventDefault(); const d = $(l.dataset.abre); d.open = true;
      if (d.getClientRects().length) return d.scrollIntoView({ block: 'start' });
      location.hash = '#pendrive'; setTimeout(() => d.scrollIntoView({ block: 'start' }), 80);      /* o link veio de outra aba */
    });
    const i = $('f_pen');
    if (i) i.addEventListener('change', escolheu);
    pmInicio();
    if ($('f_pensf2')) { $('f_pensf2').addEventListener('change', abriu); $('pensfbusca').addEventListener('input', lista); $('pensfaz').addEventListener('click', faz); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inicio); else inicio();
})();
