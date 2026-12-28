/* Stage 37: converte músicas (MP3, WAV, M4A...) para o WAV que o pendrive toca: 44100 Hz, 16 bits, estéreo.
 * Tudo no navegador (decodeAudioData + OfflineAudioContext): nenhum arquivo sai do computador. O Chrome abre MP3, WAV,
 * M4A/AAC, FLAC, OGG, Opus, WebM e o audio de video MP4; AIFF (o do Mac) e lido aqui mesmo (aiff); WMA nao abre. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const en = () => !!(window.STAGE37_IDIOMA && window.STAGE37_IDIOMA.get() === 'en');
  const T = (pt, ing) => (en() ? ing : pt);

  function wav(buf) {                                  /* AudioBuffer (44100 Hz) -> WAV PCM 16 bits estéreo */
    const n = buf.length, ch = 2, l = buf.getChannelData(0), r = buf.numberOfChannels > 1 ? buf.getChannelData(1) : l;
    const dv = new DataView(new ArrayBuffer(44 + n * ch * 2));
    const str = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); dv.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true);
    dv.setUint32(24, 44100, true); dv.setUint32(28, 44100 * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true);
    str(36, 'data'); dv.setUint32(40, n * ch * 2, true);
    let o = 44;
    for (let i = 0; i < n; i++) {
      for (const c of [l, r]) {
        const v = Math.max(-1, Math.min(1, c[i]));
        dv.setInt16(o, v < 0 ? v * 32768 : v * 32767, true);
        o += 2;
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

  async function converte(f) {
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
    return wav(await off.startRendering());
  }

  function nomeWav(nome) {                             /* "Minha música.mp3" -> "Minha música.wav" */
    return nome.replace(/\.[^.]+$/, '') + '.wav';
  }

  async function escolheu(e) {
    const fs = [...e.target.files];
    const txt = $('pentxt'), lista = $('penlista');
    lista.innerHTML = '';
    let ok = 0;
    for (let i = 0; i < fs.length; i++) {
      const f = fs[i];
      txt.textContent = T(`Convertendo ${i + 1} de ${fs.length}: ${f.name}…`, `Converting ${i + 1} of ${fs.length}: ${f.name}…`);
      try {
        const b = await converte(f);
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = nomeWav(f.name);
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
    txt.textContent = ok
      ? T(`Pronto: ${ok} ${ok > 1 ? 'arquivos convertidos' : 'arquivo convertido'}. Copie para o pendrive. Se o navegador perguntar, permita baixar vários arquivos; os links ficam aqui embaixo.`,
          `Done: ${ok} ${ok > 1 ? 'files' : 'file'} converted. Copy to the flash drive. If the browser asks, allow multiple downloads; the links stay below.`)
      : T('Nenhum arquivo convertido.', 'No file converted.');
    e.target.value = '';
  }

  /* ---- timbre que toca do pendrive: um SF2 vira .s37 (pendrive_som.js) ---- */
  let sf = null, fazendo = false;
  const diz = (s) => { $('pensftxt').textContent = s; };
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
      diz(T(`${sf.presets.length} timbres em ${f.name}.`, `${sf.presets.length} sounds in ${f.name}.`));
    } catch (err) {
      diz(T(`Não consegui ler ${f.name}: não é um SoundFont .sf2, está danificado ou é grande demais para este aparelho.`, `Couldn't read ${f.name}: it isn't an .sf2 SoundFont, it is damaged, or it is too large for this device.`));
    }
    e.target.value = '';
  }
  async function faz() {
    const v = $('pensflista').value;
    if (!sf || fazendo) return;
    if (v === '') { diz(T('Escolha um timbre da lista.', 'Choose a sound from the list.')); return; }
    fazendo = true; $('pensfaz').disabled = true;
    try {
      const r = await window.PendriveSom.sf2(sf, +v, {}, (x) => { diz(T(`Fazendo o arquivo: ${Math.round(x * 100)}%`, `Making the file: ${Math.round(x * 100)}%`)); return new Promise((ok) => setTimeout(ok)); });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([r.dados], { type: 'application/octet-stream' }));
      a.download = r.nome.trim() + '.s37';
      a.textContent = '⬇ ' + a.download + ' (' + (r.dados.length / 1048576).toFixed(1) + ' MB)';
      $('pensfpronto').appendChild(a);
      a.click();
      diz(T(`Pronto: ${a.download}. Copie para o pendrive.`, `Done: ${a.download}. Copy it to the flash drive.`));
    } catch (err) {
      diz(T('Não consegui converter este timbre: ', "Couldn't convert this sound: ") + (err && err.message || err));
    }
    fazendo = false; $('pensfaz').disabled = false;
  }

  function inicio() {
    const i = $('f_pen');
    if (i) i.addEventListener('change', escolheu);
    if ($('f_pensf2')) { $('f_pensf2').addEventListener('change', abriu); $('pensfbusca').addEventListener('input', lista); $('pensfaz').addEventListener('click', faz); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inicio); else inicio();
})();
