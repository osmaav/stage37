/* SPDX-License-Identifier: GPL-3.0-only */
/* Monta o banco de 8 timbres do firmware PALCO e converte timbres de fora (DX7 .syx, SF2, audio).
 * Roda no navegador (window.Banco) e no node (require). O formato esta em app/dsp/palco.h. */
(function (root) {
  'use strict';
  const T = { PIANO: 0, FM: 1, RHODES: 2, STRINGS: 3, ORGAN: 4, SAMPLE: 5, SYNTH: 6 };
  const FX = { NONE: 0, CHORUS: 1, TREMOLO: 2, LESLIE: 3, WIDTH: 4, AMBI: 5, SHIMMER: 6 };
  const TIPO = ['Piano calculado', 'FM (DX7)', 'Piano elétrico', 'Cordas', 'Órgão', 'Amostra', 'Sintetizador'];
  /* medido na compilacao de 17/12 (sim/compila.py --medir): o firmware tem 605 KB; o motor basico ocupa 182 KB.
   * O Rhodes e o orgao com Leslie sao pecas opcionais do firmware: so entram (e so gastam) se algum pad usar. */
  const BANK_MAX = 408 * 1024;                 /* o que sobra para os timbres no firmware mais enxuto (fw/basico.bin) */
  const MOTOR = { 2: 150 * 1024, 4: 65 * 1024 };

  const f32 = (...a) => new Uint8Array(new Float32Array(a).buffer);
  function organ(bars, perc, click = 1, drive = 1) {
    const b = new Uint8Array(20), v = new DataView(b.buffer);
    [...bars].forEach((c, i) => { b[i] = +c; });
    b[9] = perc;
    v.setFloat32(12, click, true);
    v.setFloat32(16, drive, true);
    return b;
  }
  /* uma voz de DX7 a partir de uma descricao: ops[0] = operador 1 */
  function fmVoice(p) {
    const b = new Uint8Array(156);
    for (let k = 0; k < 6; k++) {
      const o = Object.assign({ r: [99, 99, 99, 99], l: [99, 99, 99, 0], bp: 39, ld: 0, rd: 0, lc: 0, rc: 0, rs: 0, ams: 0, kvs: 0, ol: 0,
        fixed: 0, c: 1, f: 0, d: 0 }, p.ops[5 - k] || {});
      b.set([...o.r, ...o.l, o.bp, o.ld, o.rd, o.lc, o.rc, o.rs, o.ams, o.kvs, o.ol, o.fixed, o.c, o.f, o.d + 7], 21 * k);
    }
    b.set([99, 99, 99, 99, 50, 50, 50, 50, (p.alg || 1) - 1, p.fb || 0, 1, p.lfs ?? 35, p.lfd || 0, p.pmd || 0, p.amd || 0, 1,
      p.lfw ?? 4, p.pms ?? 3, p.trn ?? 24], 126);
    const nm = (p.name || '').padEnd(10).slice(0, 10);
    for (let i = 0; i < 10; i++) b[145 + i] = nm.charCodeAt(i) & 127;
    return b;
  }
  /* banco de 32 vozes (4104 bytes) ou voz unica (163 bytes) do DX7 */
  function syxParse(buf) {
    const d = new Uint8Array(buf), out = [];
    for (let i = 0; i + 6 < d.length; i++) {
      if (d[i] !== 0xF0 || d[i + 1] !== 0x43) continue;
      if (d[i + 3] === 9 && i + 6 + 4096 <= d.length) {
        for (let n = 0; n < 32; n++) {
          const s = d.subarray(i + 6 + n * 128, i + 6 + n * 128 + 128), b = new Uint8Array(156);
          for (let k = 0; k < 6; k++) {
            const o = s.subarray(k * 17, k * 17 + 17), q = b.subarray(k * 21, k * 21 + 21);
            q.set(o.subarray(0, 11));
            q[11] = o[11] & 3; q[12] = o[11] >> 2 & 3; q[13] = o[12] & 7; q[20] = o[12] >> 3 & 15;
            q[14] = o[13] & 3; q[15] = o[13] >> 2 & 7; q[16] = o[14]; q[17] = o[15] & 1; q[18] = o[15] >> 1 & 31; q[19] = o[16];
          }
          b.set(s.subarray(102, 110), 126);
          b[134] = s[110] & 31; b[135] = s[111] & 7; b[136] = s[111] >> 3 & 1;
          b.set(s.subarray(112, 116), 137);
          b[141] = s[116] & 1; b[142] = s[116] >> 1 & 7; b[143] = s[116] >> 4 & 7; b[144] = s[117];
          b.set(s.subarray(118, 128), 145);
          out.push(b);
        }
        i += 6 + 4096;
      } else if (d[i + 3] === 0 && i + 6 + 155 <= d.length) {
        const b = new Uint8Array(156);
        b.set(d.subarray(i + 6, i + 6 + 155));
        out.push(b);
        i += 6 + 155;
      }
    }
    return out.map((b) => {
      let nm = '';
      for (let i = 0; i < 10; i++) nm += String.fromCharCode(b[145 + i] >= 32 && b[145 + i] < 127 ? b[145 + i] : 32);
      return { name: limpa(nm.trim() || 'DX7'), sub: 'DX7: ' + nm.trim(), type: T.FM, icon: 1, fx: FX.CHORUS, data: b, cat: 'Seus timbres' };
    });
  }
  /* nome para a tela do teclado: maiusculas sem acento, ate 11 letras */
  function limpa(s) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9 .+\-#&]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 11) || 'TIMBRE';
  }

  /* ---------------------------------------------------------------- ADPCM IMA de 4 bits */
  const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118,
    130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411,
    1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487,
    12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
  const IDXT = [-1, -1, -1, -1, 2, 4, 6, 8];
  function adpcm(x) {                /* Float32 em +-1 -> nibbles, o primeiro no nibble baixo */
    const out = new Uint8Array((x.length + 1) >> 1);
    let p = 0, ix = 0;
    for (let k = 0; k < x.length; k++) {
      const st = STEP[ix], s = Math.max(-32768, Math.min(32767, Math.round(x[k] * 32767)));
      let d = s - p, c = 0, df = st >> 3;
      if (d < 0) { c = 8; d = -d; }
      if (d >= st) { c |= 4; d -= st; }
      if (d >= st >> 1) { c |= 2; d -= st >> 1; }
      if (d >= st >> 2) c |= 1;
      if (c & 4) df += st;
      if (c & 2) df += st >> 1;
      if (c & 1) df += st >> 2;
      p = Math.max(-32768, Math.min(32767, p + (c & 8 ? -df : df)));
      ix = Math.max(0, Math.min(88, ix + IDXT[c & 7]));
      out[k >> 1] |= c << ((k & 1) * 4);
    }
    return out;
  }

  /* formatos limpos: 1 = 16 bits; 2 = 8 bits com escala por bloco de 32 amostras (1 byte de escala + 32 de som) */
  function pcm16(x) {
    const out = new Uint8Array(x.length * 2), v = new DataView(out.buffer);
    for (let k = 0; k < x.length; k++) v.setInt16(k * 2, Math.max(-32768, Math.min(32767, Math.round(x[k] * 32767))), true);
    return out;
  }
  function bloco8(x) {
    const nb = Math.ceil(x.length / 32), out = new Uint8Array(nb * 33);
    for (let b = 0; b < nb; b++) {
      let pk = 0;
      for (let i = b * 32; i < Math.min(x.length, b * 32 + 32); i++) pk = Math.max(pk, Math.abs(Math.round(x[i] * 32767)));
      let sh = 0;
      while (sh < 8 && Math.round(pk / (1 << sh)) > 127) sh++;
      out[b * 33] = sh;
      let err = 0;                   /* o erro de arredondamento vai para a amostra seguinte: o chiado sobe para os agudos, onde se ouve menos */
      for (let i = 0; i < 32; i++) {
        const k = b * 32 + i, s = k < x.length ? x[k] * 32767 : 0, w = s - err * 0.5;
        const q = Math.max(-127, Math.min(127, Math.round(w / (1 << sh))));
        err = q * (1 << sh) - w;
        out[b * 33 + 1 + i] = q & 255;
      }
    }
    return out;
  }
  function passaBaixa(x, sr, fc) {   /* o filtro que o SoundFont manda por no som (2 polos), ja aplicado na gravacao */
    const k = Math.tan(Math.PI * Math.min(fc, sr * 0.45) / sr), q = Math.SQRT1_2, nrm = 1 / (1 + k / q + k * k);
    const a0 = k * k * nrm, a1 = 2 * a0, b1 = 2 * (k * k - 1) * nrm, b2 = (1 - k / q + k * k) * nrm;
    let z1 = 0, z2 = 0;
    for (let i = 0; i < x.length; i++) { const y = a0 * x[i] + z1; z1 = a1 * x[i] - b1 * y + z2; z2 = a0 * x[i] - b2 * y; x[i] = y; }
  }
  /* ---------------------------------------------------------------- audio -> zona de amostra */
  function resample(x, ratio, n) {   /* sinc com janela; ratio = saida/entrada */
    const out = new Float32Array(n), fc = Math.min(1, ratio) * 0.92, A = 14, W = Math.ceil(A / Math.min(1, ratio));
    for (let j = 0; j < n; j++) {
      const t = j / ratio, i0 = Math.floor(t);
      let s = 0;
      for (let i = i0 - W + 1; i <= i0 + W; i++) {
        if (i < 0 || i >= x.length) continue;
        const u = (t - i) * fc, w = (t - i) / W;
        s += x[i] * (u === 0 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u)) * (0.5 + 0.5 * Math.cos(Math.PI * w)) * fc;
      }
      out[j] = s;
    }
    return out;
  }
  function envelope(x, sr) {         /* RMS em quadros de 10 ms */
    const h = Math.max(8, Math.round(sr * 0.01)), n = Math.floor(x.length / h), e = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      let s = 0;
      for (let i = k * h; i < k * h + h; i++) s += x[i] * x[i];
      e[k] = Math.sqrt(s / h);
    }
    return { e, h };
  }
  function decayOf(x, sr) {          /* onde esta o pico e quanto cai por segundo (nepers), pelos primeiros 4 s */
    const { e, h } = envelope(x.subarray(0, Math.min(x.length, sr * 4)), sr);
    let pk = 0;
    for (let k = 1; k < e.length; k++) if (e[k] > e[pk]) pk = k;
    const a = pk + 5;
    let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let k = a; k < e.length; k++) {
      if (e[k] < e[pk] * 0.003) break;
      const t = k * h / sr, y = Math.log(e[k] + 1e-9);
      n++; sx += t; sy += y; sxx += t * t; sxy += t * y;
    }
    const d = n > 8 ? -(n * sxy - sx * sy) / (n * sxx - sx * sx) : 0;
    return { t0: a * h / sr, d: Math.max(0, d) };
  }
  /* src: {pcm Float32 mono, sr, root, cents, loopStart, loopEnd (ou -1)}; bytes: o tamanho que a zona pode ter */
  function makeZone(src, bytes, fmt = 0) {
    const nmax = Math.max(1200, fmt === 1 ? bytes >> 1 : fmt === 2 ? Math.floor(bytes * 32 / 33) : bytes * 2), f0 = 440 * Math.pow(2, (src.root - 69) / 12);
    let ratio = Math.min(1, (fmt ? 32000 : 22050) / src.sr), pcm = src.pcm, loop = -1, n, decay = 0, hold = 0, kind = 'sustentado';
    const hasLoop = src.loopEnd > src.loopStart + 4 && src.loopEnd <= pcm.length;
    if (fmt && (hasLoop ? src.loopEnd : pcm.length) * ratio > nmax && (hasLoop ? src.loopEnd : pcm.length) * 22050 / src.sr <= nmax * 1.02)
      ratio = Math.min(ratio, nmax / (hasLoop ? src.loopEnd : pcm.length) * 0.999);   /* cabe inteiro se baixar um pouco a taxa */
    const dc = decayOf(pcm, src.sr);
    if (hasLoop && src.loopEnd * ratio <= nmax) {
      const L = src.loopEnd - src.loopStart, L2 = Math.max(2, Math.round(L * ratio));
      ratio = L2 / L;                /* o loop fica com um numero inteiro de amostras: nao desafina */
      n = Math.round(src.loopEnd * ratio);
      loop = n - L2;
      pcm = resample(pcm.subarray(0, Math.min(pcm.length, src.loopEnd + 64)), ratio, n);
    } else {
      n = Math.min(nmax, Math.floor(pcm.length * ratio));
      pcm = resample(pcm.subarray(0, Math.min(pcm.length, Math.ceil(n / ratio) + 64)), ratio, n);
      const sr2 = src.sr * ratio, P = sr2 / (f0 * Math.pow(2, -(src.cents || 0) / 1200));
      const cai = dc.d > 0.35 && !hasLoop;
      if (n > 6 * P + 400 && (hasLoop || cai || pcm.length < src.pcm.length * ratio - 2)) {
        if (cai) {                   /* som que morre (piano, violao): nivela o trecho e o teclado refaz a queda */
          kind = 'decai';
          const w = Math.max(Math.round(2 * P), Math.round(sr2 * 0.03)), i0 = Math.min(n - 1, Math.round(dc.t0 * sr2));
          const env = new Float32Array(n);
          let acc = 0;
          for (let i = 0; i < n; i++) {
            acc += pcm[i] * pcm[i] - (i >= w ? pcm[i - w] * pcm[i - w] : 0);
            env[i] = Math.sqrt(Math.max(acc, 0) / Math.min(i + 1, w));
          }
          const ref = env[Math.min(n - 1, i0 + w)] || 1e-6;
          for (let i = i0 + w; i < n; i++) pcm[i] *= Math.min(31, ref / Math.max(env[i], 1e-7));
          decay = dc.d;
          hold = (i0 + w) / sr2;
        }
        let m = Math.max(1, Math.floor(Math.min(n * 0.4, sr2 * 0.6) / P));
        const L = Math.round(m * P), X = Math.min(L >> 1, Math.round(sr2 * 0.04));
        if (L + X < n) {
          loop = n - L;
          for (let i = 0; i < X; i++) {        /* emenda: o fim do loop vira o que vem antes do comeco */
            const t = (i + 1) / X, a = Math.cos(t * Math.PI / 2), b = Math.sin(t * Math.PI / 2);
            pcm[n - X + i] = pcm[n - X + i] * a + pcm[n - L - X + i] * b;
          }
        }
      }
      if (loop < 0) {                /* toca uma vez: some no fim para nao estalar */
        const X = Math.min(n, 400);
        for (let i = 0; i < X; i++) pcm[n - X + i] *= 1 - (i + 1) / X;
        kind = 'toca uma vez';
      }
    }
    let pk = 1e-6;
    for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(pcm[i]));
    for (let i = 0; i < n; i++) pcm[i] *= 0.92 / pk;
    return { root: src.root, fmt, data: fmt === 1 ? pcm16(pcm) : fmt === 2 ? bloco8(pcm) : adpcm(pcm), len: n, loop, rate: src.sr * ratio * Math.pow(2, (src.cents || 0) / 1200),
      gain: pk / 0.92 * (src.gain || 1), decay, hold, kind };
  }
  function sampleBlob(zones, env) {
    if (zones.some((z) => z.hi === undefined)) zones.sort((a, b) => a.root - b.root);
    const ZS = zones.some((z) => z.x) ? 48 : 32;       /* 48: com faixa de teclas, vibrato e filtro (camadas) */
    let off = 32 + zones.length * ZS, gmax = 1e-9;
    zones.forEach((z) => { gmax = Math.max(gmax, z.gain); });
    const onde = new Map();        /* camadas que usam a mesma gravacao apontam para os mesmos bytes */
    const size = off + [...new Set(zones.map((z) => z.data))].reduce((s, d) => s + ((d.length + 3) & ~3), 0), b = new Uint8Array(size), v = new DataView(b.buffer);
    v.setUint32(0, zones.length, true);
    v.setUint32(24, ZS === 48 ? 48 : 0, true);
    v.setFloat32(4, env.attack, true); v.setFloat32(8, env.release, true); v.setFloat32(12, env.velsens, true); v.setFloat32(16, env.damp, true); v.setFloat32(20, env.floor || 0, true);
    zones.forEach((z, i) => {
      const o = 32 + i * ZS;
      if (ZS === 48) {
        const x = z.x || { vib: [0, 0, 0], fc: 0, fenv: 0, fatk: 0, fdec: 0, fsus: 100, q: 0 };
        b[o + 32] = z.lo || 0; b[o + 33] = x.vib[0]; b[o + 34] = x.vib[1]; b[o + 35] = x.vib[2];
        v.setUint16(o + 36, x.fc, true); v.setInt16(o + 38, x.fenv, true);
        b[o + 40] = x.fatk; b[o + 41] = x.fdec; b[o + 42] = x.fsus; b[o + 43] = x.q;
      }
      b[o] = z.root;
      b[o + 2] = z.fmt || 0;
      b[o + 1] = i + 1 >= zones.length ? 127 : z.hi !== undefined ? z.hi : Math.floor((z.root + zones[i + 1].root) / 2);
      const ja = onde.get(z.data);
      if (ja === undefined) onde.set(z.data, off);
      v.setUint32(o + 4, ja === undefined ? off : ja, true); v.setUint32(o + 8, z.len, true); v.setUint32(o + 12, z.loop < 0 ? 0xFFFFFFFF : z.loop, true);
      v.setFloat32(o + 16, z.rate, true); v.setFloat32(o + 20, z.gain / gmax, true); v.setFloat32(o + 24, z.decay, true); v.setFloat32(o + 28, z.hold, true);
      if (ja === undefined) { b.set(z.data, off); off += (z.data.length + 3) & ~3; }
    });
    return b;
  }
  function pitchOf(x, sr) {          /* a nota de um audio solto, por autocorrelacao */
    const a = Math.min(x.length - 4096, Math.round(sr * 0.15)), N = 4096;
    if (a < 0) return { root: 60, cents: 0 };
    let best = 0, bl = 0, e0 = 0;
    for (let i = 0; i < N; i++) e0 += x[a + i] * x[a + i];
    for (let lag = Math.floor(sr / 2000); lag < Math.min(N / 2, sr / 30); lag++) {
      let s = 0;
      for (let i = 0; i < N - lag; i++) s += x[a + i] * x[a + i + lag];
      s /= (N - lag) / N;
      if (s > best * 1.06) { best = s; bl = lag; }
    }
    if (!bl || best < e0 * 0.3) return { root: 60, cents: 0 };
    const nt = 69 + 12 * Math.log2(sr / bl / 440), r = Math.round(nt);
    return { root: Math.max(12, Math.min(108, r)), cents: 0 };
  }
  function audioToTimbre(pcm, sr, name, kb, rootNote) {
    const pt = rootNote ? { root: rootNote } : pitchOf(pcm, sr);
    const z = makeZone({ pcm: Float32Array.from(pcm), sr, root: pt.root, cents: 0, loopStart: 0, loopEnd: -1 }, kb * 1024 - 64);
    const cai = z.kind === 'decai';
    return { name: limpa(name), sub: 'Áudio: ' + z.kind, type: T.SAMPLE, icon: 5, fx: FX.NONE, cat: 'Seus timbres',
      data: sampleBlob([z], { attack: 0.002, release: cai ? 0.25 : 0.35, velsens: 0.7, damp: cai ? 0.6 : 0 }), info: [z] };
  }

  /* ---------------------------------------------------------------- SF2 */
  function sf2Parse(buf) {
    const d = new DataView(buf), u8 = new Uint8Array(buf), str = (o, n) => { let s = ''; for (let i = 0; i < n && u8[o + i]; i++) s += String.fromCharCode(u8[o + i]); return s; };
    if (str(0, 4) !== 'RIFF' || str(8, 4) !== 'sfbk') throw new Error('não é um arquivo SF2');
    const ch = {};
    (function walk(o, end) {
      while (o + 8 <= end) {
        const id = str(o, 4), n = d.getUint32(o + 4, true);
        if (id === 'LIST') walk(o + 12, o + 8 + n); else ch[id] = { o: o + 8, n };
        o += 8 + n + (n & 1);
      }
    })(12, buf.byteLength);
    for (const k of ['phdr', 'pbag', 'pgen', 'inst', 'ibag', 'igen', 'shdr', 'smpl']) if (!ch[k]) throw new Error('SF2 incompleto: falta ' + k);
    const rec = (c, sz, fn) => { const a = []; for (let o = c.o; o + sz <= c.o + c.n; o += sz) a.push(fn(o)); return a; };
    const gens = (c) => rec(c, 4, (o) => ({ op: d.getUint16(o, true), v: d.getInt16(o + 2, true), lo: u8[o + 2], hi: u8[o + 3] }));
    const bags = (c) => rec(c, 4, (o) => d.getUint16(o, true));
    const sf = {
      phdr: rec(ch.phdr, 38, (o) => ({ name: str(o, 20), preset: d.getUint16(o + 20, true), bank: d.getUint16(o + 22, true), bag: d.getUint16(o + 24, true) })),
      pbag: bags(ch.pbag), pgen: gens(ch.pgen),
      inst: rec(ch.inst, 22, (o) => ({ name: str(o, 20), bag: d.getUint16(o + 20, true) })),
      ibag: bags(ch.ibag), igen: gens(ch.igen),
      shdr: rec(ch.shdr, 46, (o) => ({ name: str(o, 20), start: d.getUint32(o + 20, true), end: d.getUint32(o + 24, true), ls: d.getUint32(o + 28, true),
        le: d.getUint32(o + 32, true), sr: d.getUint32(o + 36, true), pitch: u8[o + 40], corr: d.getInt8(o + 41), type: d.getUint16(o + 44, true) })),
      smpl: new Int16Array(buf.slice(ch.smpl.o, ch.smpl.o + (ch.smpl.n & ~1))),
    };
    sf.presets = sf.phdr.slice(0, -1).map((p, i) => ({ i, name: p.name, bank: p.bank, preset: p.preset }))
      .sort((a, b) => a.bank - b.bank || a.preset - b.preset);
    return sf;
  }
  function sf2Zones(sf, pi) {        /* as zonas de um preset, ja com os valores somados */
    const zl = (bag, gen, hdr, i, last) => {
      const out = [];
      let glob = {};
      for (let b = hdr[i].bag; b < hdr[i + 1].bag; b++) {
        const g = {};
        for (let k = bag[b]; k < bag[b + 1]; k++) g[gen[k].op] = gen[k];
        if (g[last]) out.push(Object.assign({}, glob, g)); else if (b === hdr[i].bag) glob = g;
      }
      return out;
    };
    const zs = [], val = (g, op, def = 0) => (g[op] ? g[op].v : def);
    for (const pz of zl(sf.pbag, sf.pgen, sf.phdr, pi, 41)) {
      const ii = pz[41].v & 0xFFFF;
      if (ii >= sf.inst.length - 1) continue;
      for (const iz of zl(sf.ibag, sf.igen, sf.inst, ii, 53)) {
        const sh = sf.shdr[iz[53].v & 0xFFFF];
        if (!sh || sh.type & 0x8000 || sh.end <= sh.start) continue;
        const rng = (op) => [Math.max(iz[op] ? iz[op].lo : 0, pz[op] ? pz[op].lo : 0), Math.min(iz[op] ? iz[op].hi : 127, pz[op] ? pz[op].hi : 127)];
        const sum = (op, def = 0) => val(iz, op, def) + val(pz, op, 0);
        const st = sh.start + val(iz, 0) + 32768 * val(iz, 4), en = sh.end + val(iz, 1) + 32768 * val(iz, 12);
        zs.push({ key: rng(43), vel: rng(44), sh, start: st, end: en, ls: sh.ls + val(iz, 2) + 32768 * val(iz, 45) - st, le: sh.le + val(iz, 3) + 32768 * val(iz, 50) - st,
          root: iz[58] && iz[58].v >= 0 ? iz[58].v : sh.pitch > 127 ? 60 : sh.pitch, cents: sum(51) * 100 + sum(52) + sh.corr, mode: val(iz, 54) & 3,
          att: sum(48), fc: sum(8, 13500), q: sum(9), fenv: sum(11), matk: sum(26, -12000), mdec: sum(28, -12000), msus: sum(29),
          vib: sum(6) ? [sum(6), sum(24), sum(23, -12000)] : sum(5) ? [sum(5), sum(22), sum(21, -12000)] : null, attack: sum(34, -12000), release: sum(38, -12000), hold: sum(35, -12000), decay: sum(36, -12000), sus: sum(37), fixed: val(iz, 56, 100) === 0 });
      }
    }
    return zs;
  }
  function sf2Convert(sf, pi, kb, fmt = 0) {
    let zs = sf2Zones(sf, pi).filter((z) => z.key[0] <= z.key[1] && z.vel[0] <= z.vel[1] && !z.fixed);
    if (!zs.length) throw new Error('este timbre do SF2 não tem amostras que eu consiga usar');
    const vtop = zs.some((z) => z.vel[0] <= 100 && z.vel[1] >= 100) ? 100 : Math.max(...zs.map((z) => z.vel[1]));
    zs = zs.filter((z) => z.vel[0] <= vtop && z.vel[1] >= vtop);
    const todas = zs;
    const by = new Map();            /* uma zona por regiao do teclado: o canal esquerdo ou mono */
    for (const z of zs) {
      const k = z.key.join('-'), o = by.get(k);
      if (!o || (o.sh.type === 2 && z.sh.type !== 2)) by.set(k, z);
    }
    zs = [...by.values()].sort((a, b) => a.key[0] - b.key[0]);
    const budget = kb * 1024 - 64, lo = Math.max(28, zs[0].key[0]), hi = Math.min(100, zs[zs.length - 1].key[1]);
    let K = Math.max(1, Math.min(zs.length, 8, Math.round(budget / (fmt === 1 ? 40000 : fmt === 2 ? 22000 : 13000)), Math.ceil((hi - lo + 1) / 5))), pick, zones;
    for (let vez = 0; vez < 3; vez++) {
    pick = [];
    for (let k = 0; k < K; k++) {
      const tgt = lo + (hi - lo) * (k + 0.5) / K;
      let b = null;
      for (const z of zs) {
        const c = Math.max(z.key[0], Math.min(z.key[1], tgt)), dist = Math.abs(c - tgt) + Math.abs(z.root - tgt) * 0.01;
        if (!pick.includes(z) && (!b || dist < b.dist)) b = { z, dist };
      }
      if (b) pick.push(b.z);
    }
    pick.sort((a, b) => a.key[0] - b.key[0]);
    const his = pick.map((z, i) => (i + 1 < pick.length ? Math.max(z.key[0], Math.floor((z.key[1] + pick[i + 1].key[0]) / 2)) : 127));
    const par = (a, b) => a.sh !== b.sh && a.end - a.start === b.end - b.start && a.root === b.root;   /* esquerda e direita da mesma gravacao */
    const lista = [];                /* cada zona escolhida e, no formato limpo, a camada que toca junto com ela */
    pick.forEach((z, i) => {
      const lo = i ? his[i - 1] + 1 : 0, c = Math.max(z.key[0], Math.min(z.key[1], Math.round((Math.max(lo, 28) + Math.min(his[i], 100)) / 2)));
      lista.push({ z, lo, hi: his[i] });
      const cam = fmt ? todas.find((y) => y !== z && y.key[0] <= c && c <= y.key[1] && !par(y, z) && y.sh.type !== 2 && y.vel[1] - y.vel[0] >= 16 &&
        (y.sh !== z.sh || Math.abs(y.cents - z.cents) >= 2)) : null;       /* a mesma gravacao desafinada da corpo e nao gasta memoria */
      if (cam) lista.push({ z: cam, lo, hi: his[i], dup: cam.sh === z.sh ? lista.length - 1 : -1 });
    });
    const per = Math.floor(budget / lista.filter((q) => !(q.dup >= 0)).length) - 48;
    const feitas = [];
    zones = lista.map(({ z, lo: zlo, hi: zhi, dup }) => {
      if (dup >= 0) {
        const base = feitas[dup], zb = lista[dup].z, o = Object.assign({}, base, { rate: base.rate * Math.pow(2, (z.cents - zb.cents) / 1200),
          gain: base.gain * Math.pow(10, -(Math.min(z.att, 600) - Math.min(zb.att, 600)) * 0.4 / 200), dup: true });
        feitas.push(o);
        return o;
      }
      const n = z.end - z.start, pcm = new Float32Array(n);
      for (let i = 0; i < n; i++) pcm[i] = sf.smpl[z.start + i] / 32768;
      const lp = (z.mode & 1) && z.le > z.ls + 4;
      const vivo = fmt && z.fenv !== 0 && z.fc < 13400;      /* filtro com envelope: quem faz e o teclado, nota a nota */
      if (fmt && !vivo && z.fc < 13000) passaBaixa(pcm, z.sh.sr || 44100, 8.176 * Math.pow(2, z.fc / 1200));
      const o = makeZone({ pcm, sr: z.sh.sr || 44100, root: Math.max(0, Math.min(127, z.root)), cents: z.cents, loopStart: lp ? z.ls : 0, loopEnd: lp ? z.le : -1,
        gain: Math.pow(10, -Math.min(z.att, 600) * 0.4 / 200) }, per, fmt);
      o.hi = zhi;
      if (fmt) {
        const u8 = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));
        o.lo = zlo;
        o.x = { vib: z.vib ? [u8(Math.abs(z.vib[0]), 0, 100), u8(8.176 * Math.pow(2, z.vib[1] / 1200) * 10, 5, 255), u8(Math.pow(2, z.vib[2] / 1200) / 0.02, 0, 255)] : [0, 0, 0],
          fc: vivo ? u8(z.fc, 1500, 13500) : 0, fenv: vivo ? u8(z.fenv, -12000, 12000) : 0, fatk: u8((z.matk + 12000) / 100, 0, 255), fdec: u8((z.mdec + 12000) / 100, 0, 255),
          fsus: u8(100 - Math.max(0, Math.min(1000, z.msus)) / 10, 0, 100), q: u8(Math.max(0, z.q) / 10, 0, 30) };
      }
      if (o.kind !== 'decai' && z.sus > 60 && z.decay > -11000) {      /* o SF2 manda o som morrer: o teclado refaz a queda */
        const D = Math.pow(2, z.decay / 1200);
        o.decay = 11.5 / Math.max(D, 0.05);
        o.hold = Math.min(2, Math.pow(2, z.hold / 1200)) + 0.02;
        o.floor = Math.pow(10, -Math.min(z.sus, 1000) / 200);
        o.kind = 'decai';
      }
      feitas.push(o);
      return o;
    });
    const usado = zones.reduce((s, z) => s + (z.dup ? 0 : z.data.length), 0);
    if (usado > budget * 0.6 || K >= Math.min(zs.length, 12)) break;
    K = Math.min(zs.length, 12, K * 2);
    }
    const tc = (v, a, b) => Math.max(a, Math.min(b, Math.pow(2, v / 1200))), cai = zones.filter((z) => z.kind === 'decai').length * 2 > zones.length;
    const p = sf.phdr[pi];
    return { name: limpa(p.name), sub: ('SF2: ' + p.name).slice(0, 23), type: T.SAMPLE, icon: 5, fx: FX.NONE, cat: 'Seus timbres', info: zones,
      data: sampleBlob(zones, { attack: tc(pick[0].attack, 0.001, 2), release: cai ? tc(pick[0].release, 0.3, 4) / 9 : tc(pick[0].release, 0.3, 20) / 9, velsens: 0.7, damp: cai ? 0.6 : 0,
        floor: cai ? Math.max(0, ...zones.map((z) => z.floor || 0)) : 0 }) };
  }

  /* ---------------------------------------------------------------- o banco */
  function latin1(s, n) {
    const b = new Uint8Array(n);
    for (let i = 0; i < n - 1 && i < s.length; i++) { const c = s.charCodeAt(i); b[i] = c < 256 ? c : 63; }
    return b;
  }
  /* o mapa do modo controlador: 8 knobs e 4 faders (CC, canal 0..15) e 16 pads (modo 0 nota, 1 CC enquanto aperta, 2 CC liga/desliga) */
  const ctlPadrao = () => ({ knobs: [74, 71, 73, 72, 70, 75, 76, 77].map((cc) => ({ cc, ch: 0 })), faders: [7, 11, 91, 93].map((cc) => ({ cc, ch: 0 })),
    pads: Array.from({ length: 16 }, (_, i) => ({ mode: 0, num: 36 + (i < 8 ? i + 8 : i - 8), ch: 9, cor: 0, msb: -1, lsb: -1 })) });
  /* as cores dos pads, na mesma ordem do firmware (PK_CORES em app.c) */
  const CORES = [['Verde', '#2ee670'], ['Vermelho', '#ff3b30'], ['Laranja', '#ff8a1f'], ['Amarelo', '#ffd21f'], ['Azul', '#3d6bff'], ['Ciano', '#22d8ff'], ['Roxo', '#a04bff'], ['Rosa', '#ff4fb0'], ['Branco', '#eefff2']];
  function ctlBlob(c, slots) {
    const b = new Uint8Array(172).fill(255, 156);   /* "PKC3": palco.h diz o que e cada byte */
    b.set([0x50, 0x4B, 0x43, 0x33]);
    (slots || []).forEach((s, i) => { if (s && s.tone >= 0) b[156 + i * 2] = s.tone; if (s && s.rev >= 0) b[157 + i * 2] = s.rev; });   /* padrao de fabrica de cada timbre */
    c.knobs.forEach((k, i) => { b[4 + i * 2] = k.cc & 127; b[5 + i * 2] = k.ch & 15; });
    c.faders.forEach((k, i) => { b[20 + i * 2] = k.cc & 127; b[21 + i * 2] = k.ch & 15; });
    c.pads.forEach((p, i) => {
      b[28 + i * 4] = p.mode; b[29 + i * 4] = p.num & 127; b[30 + i * 4] = p.ch & 15; b[31 + i * 4] = p.cor | 0;
      b[92 + i * 4] = p.msb >= 0 ? p.msb & 127 : 255; b[93 + i * 4] = p.lsb >= 0 ? p.lsb & 127 : 255;
    });
    return b;
  }
  /* o idioma vai no campo version do cabecalho: bits 0..15 = formato (1), bits 16..31 = "PT" ou "EN".
   * O firmware usa isso para recusar um banco externo de outro idioma e manter o banco embutido. */
  const IDIOMA = { 'pt-BR': 0x5054, en: 0x454E };
  function buildBank(slots, ctl, cores, lang = 'pt-BR') {   /* slots: 8 timbres ou null; ctl: o mapa do controlador (so no arquivo que vai para o teclado) */
    if (!Object.prototype.hasOwnProperty.call(IDIOMA, lang)) throw new Error('idioma desconhecido: ' + lang);
    let off = 400;
    const offs = slots.map((s) => { if (!s) return 0; const o = off; off += (s.data.length + 3) & ~3; return o; });
    const b = new Uint8Array(off + (ctl ? 172 : 0)), v = new DataView(b.buffer);
    v.setUint32(0, 0x31424C50, true); v.setUint32(4, b.length, true); v.setUint32(8, 1 | (IDIOMA[lang] << 16), true);
    if (ctl) { v.setUint32(12, off, true); b.set(ctlBlob(ctl, slots), off); }
    for (let i = 0; i < 8; i++) {
      const o = 16 + i * 48, s = slots[i];
      if (!s) { b[o + 36] = 255; continue; }
      b.set(latin1(limpa(s.name), 12), o);
      b.set(latin1((s.sub || '').slice(0, 21), 24), o + 12);
      b[o + 36] = s.type; b[o + 37] = s.icon; b[o + 38] = s.fx; b[o + 39] = cores ? cores[i] | 0 : 0;
      v.setUint32(o + 40, offs[i], true); v.setUint32(o + 44, s.data.length, true);
      b.set(s.data, offs[i]);
    }
    return b;
  }
  const langOfBank = (b) => { const tag = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(8, true) >>> 16; return tag === IDIOMA.en ? 'en' : tag === IDIOMA['pt-BR'] ? 'pt-BR' : null; };
  const motorOf = (slots) => Object.keys(MOTOR).reduce((n, t) => n + (slots.some((s) => s && s.type === +t) ? MOTOR[t] : 0), 0);
  const sizeOf = (slots) => 400 + 172 + motorOf(slots) + slots.reduce((n, s) => n + (s ? (s.data.length + 3) & ~3 : 0), 0);

  /* ---------------------------------------------------------------- a biblioteca que ja vem */
  const env = (r1, r2, r3, r4, l1, l2, l3, l4) => ({ r: [r1, r2, r3, r4], l: [l1, l2, l3, l4] });
  const b64 = (t) => (typeof atob === 'function' ? Uint8Array.from(atob(t), (c) => c.charCodeAt(0)) : new Uint8Array(Buffer.from(t, 'base64')));
  function library(piano, fmini, leve) {
    const L = [];
    const add = (cat, name, sub, type, icon, fx, data) => L.push({ id: name, cat, name, sub, type, icon, fx, data });
    if (piano) add('Pianos', 'PIANO', 'Piano de cauda completo', T.PIANO, 0, FX.WIDTH, piano);
    if (leve) add('Pianos', 'PIANO LEVE', 'Mesmo piano, metade da memória', T.PIANO, 0, FX.WIDTH, leve);
    /* o piano eletrico do Frodhes: tipo (0 STAGE 77, 1 SUITCASE, 2 EARLY FELT, 3 BELL DYNO), BARK, BELL, TONE, martelo, sustentacao, abafador */
    const rh = (t, bark, bell, tone, ham, dec, rel) => new Uint8Array([t, bark, bell, tone, ham, dec, rel, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    add('Elétricos', 'RHODES', 'Stage 77, do Frodhes', T.RHODES, 2, FX.TREMOLO, rh(0, 64, 64, 64, 64, 64, 64));
    add('Elétricos', 'RHODES SINO', 'Dyno, sino bem na frente', T.RHODES, 2, FX.CHORUS, rh(3, 54, 104, 88, 72, 64, 64));
    add('Elétricos', 'RHODES MOLE', 'Abafado, para balada', T.RHODES, 2, FX.CHORUS, rh(0, 40, 50, 36, 36, 78, 64));
    add('Elétricos', 'RHODES FORTE', 'Rosna quando aperta', T.RHODES, 2, FX.TREMOLO, rh(0, 108, 70, 92, 96, 60, 64));
    add('Elétricos', 'DX PIANO', 'Elétrico FM anos 80', T.FM, 1, FX.CHORUS, fmVoice({ name: 'E.PIANO', alg: 5, fb: 4, ops: [
      Object.assign(env(96, 25, 25, 67, 99, 75, 0, 0), { ol: 99, kvs: 2, rs: 3, d: 3 }),
      Object.assign(env(95, 50, 35, 78, 99, 75, 0, 0), { ol: 50, kvs: 4, rs: 3, c: 14 }),
      Object.assign(env(95, 20, 20, 50, 99, 95, 0, 0), { ol: 99, kvs: 2, rs: 3 }),
      Object.assign(env(95, 29, 20, 50, 99, 95, 0, 0), { ol: 80, kvs: 3, rs: 3 }),
      Object.assign(env(95, 20, 20, 50, 99, 95, 0, 0), { ol: 99, kvs: 0, rs: 3, d: -7 }),
      Object.assign(env(95, 29, 20, 50, 99, 95, 0, 0), { ol: 72, kvs: 3, rs: 3, d: 7 })] }));
    /* variacoes do piano eletrico de FM: tn = nivel e razao do "tine" (o sino do ataque), m = nivel dos moduladores
     * do corpo (quanto rosna), dt = desafinacao entre os dois pares, dc = quanto o corpo sustenta, fb = realimentacao */
    const dxep = (name, o) => fmVoice({ name, alg: 5, fb: o.fb ?? 4, ops: [
      Object.assign(env(96, 25, 25, 67, 99, 75, 0, 0), { ol: 99, kvs: 2, rs: 3, d: 3 }),
      Object.assign(env(95, o.td ?? 50, 35, 78, 99, 75, 0, 0), { ol: o.tn, kvs: o.tk ?? 4, rs: 3, c: o.tc ?? 14 }),
      Object.assign(env(95, o.dc, o.dc, 50, 99, 95, 0, 0), { ol: 99, kvs: 2, rs: 3, d: o.dt >> 1 }),
      Object.assign(env(95, o.dc + 9, o.dc, 50, 99, 95, 0, 0), { ol: o.m, kvs: o.mk ?? 3, rs: 3, c: o.mc ?? 1 }),
      Object.assign(env(95, o.dc, o.dc, 50, 99, 95, 0, 0), { ol: 99, kvs: 0, rs: 3, d: -o.dt }),
      Object.assign(env(95, o.dc + 9, o.dc, 50, 99, 95, 0, 0), { ol: o.m - 8, kvs: o.mk ?? 3, rs: 3, d: o.dt, c: o.mc ?? 1 })] });
    add('Elétricos', 'DX FULLTINES', 'FM cheio, sino forte', T.FM, 1, FX.CHORUS, dxep('FULLTINES', { tn: 64, tc: 14, td: 42, m: 84, dt: 7, dc: 22 }));
    add('Elétricos', 'DX LEGEND', 'FM largo e vidrado', T.FM, 1, FX.CHORUS, dxep('LEGEND', { tn: 58, tc: 10, td: 34, tk: 2, m: 74, mk: 2, dt: 7, dc: 17, fb: 3 }));
    add('Elétricos', 'DX BALADA', 'FM macio, sustenta mais', T.FM, 1, FX.CHORUS, dxep('BALADA', { tn: 42, tc: 14, td: 46, m: 66, mk: 2, dt: 5, dc: 15, fb: 2 }));
    add('Elétricos', 'DX CRISTAL', 'FM de vidro, bem agudo', T.FM, 1, FX.CHORUS, dxep('CRISTAL', { tn: 62, tc: 21, td: 38, m: 62, dt: 6, dc: 19, fb: 1 }));
    /* sons de FM que nao sao teclado: menos de 1 KB cada (uma voz de DX7) */
    add('Diversos', 'MARIMBA', 'Marimba de FM', T.FM, 1, FX.NONE, fmVoice({ name: 'MARIMBA', alg: 5, fb: 0, ops: [
      Object.assign(env(99, 38, 27, 30, 99, 72, 0, 0), { ol: 99, kvs: 3, rs: 4 }),
      Object.assign(env(99, 58, 36, 40, 99, 34, 0, 0), { ol: 78, kvs: 5, rs: 4, c: 4 }),
      Object.assign(env(99, 48, 34, 38, 99, 45, 0, 0), { ol: 94, kvs: 4, rs: 5, c: 4 }),
      Object.assign(env(99, 78, 50, 60, 99, 0, 0, 0), { ol: 62, kvs: 6, rs: 4, c: 10 }),
      Object.assign(env(99, 36, 26, 30, 99, 66, 0, 0), { ol: 97, kvs: 2, rs: 3, d: 2 }),
      Object.assign(env(99, 70, 40, 60, 99, 20, 0, 0), { ol: 48, kvs: 3, rs: 3, c: 1 })] }));
    add('Diversos', 'FLAUTA', 'Flauta de FM', T.FM, 1, FX.NONE, fmVoice({ name: 'FLAUTA', alg: 5, fb: 5, lfs: 33, lfd: 45, pmd: 9, pms: 3, lfw: 4, ops: [
      Object.assign(env(56, 40, 30, 58, 99, 96, 94, 0), { ol: 99, kvs: 2, rs: 1 }),
      Object.assign(env(54, 45, 30, 58, 99, 90, 84, 0), { ol: 73, kvs: 3, rs: 1, c: 1 }),
      Object.assign(env(56, 40, 30, 58, 99, 92, 88, 0), { ol: 70, kvs: 3, rs: 1, c: 2 }),
      Object.assign(env(70, 50, 30, 58, 99, 70, 60, 0), { ol: 52, kvs: 2, rs: 1, c: 1 }),
      Object.assign(env(56, 40, 30, 58, 99, 96, 94, 0), { ol: 99, kvs: 2, rs: 1, c: 1, d: 1 }),
      Object.assign(env(90, 70, 40, 60, 99, 35, 0, 0), { ol: 66, kvs: 2, rs: 2, c: 7, f: 37 })] }));
    /* mais classicos de FM (desenhados aqui, nao copiados de cartucho). op(envelope, nivel, razao, extras): tres pares
     * portador <- modulador (algoritmo 5); P = som que morre sozinho, S = som que sustenta */
    const op = (e, ol, c, x) => Object.assign(e, { ol, c }, x || {});
    const P = (r2, r3, l2, r4) => env(99, r2, r3, r4 ?? 45, 99, l2, 0, 0);
    const S = (r1, l3, r4) => env(r1, 40, 30, r4 ?? 58, 99, 96, l3, 0);
    const fm3 = (name, sub, fx, g, ops) => add('Diversos', name, sub, T.FM, 1, fx, fmVoice(Object.assign({ name, alg: 5, ops }, g)));
    fm3('VIBRAFONE', 'Vibrafone de FM', FX.TREMOLO, { fb: 0 }, [
      op(P(30, 22, 80, 34), 99, 1, { kvs: 2, rs: 2 }), op(P(55, 35, 30), 62, 4, { kvs: 4, rs: 3 }),
      op(P(32, 22, 78, 34), 96, 1, { kvs: 2, rs: 2, d: 2 }), op(P(75, 45, 0), 54, 10, { kvs: 5, rs: 3 }),
      op(P(45, 30, 50, 40), 74, 4, { kvs: 3, rs: 3 }), op(P(70, 40, 0), 40, 1, { kvs: 3 })]);
    fm3('XILOFONE', 'Xilofone de FM, seco', FX.NONE, { fb: 0 }, [
      op(P(41, 31, 68, 36), 99, 1, { kvs: 3, rs: 4 }), op(P(62, 42, 24), 80, 3, { kvs: 5, rs: 4 }),
      op(P(58, 40, 30, 44), 92, 3, { kvs: 4, rs: 5 }), op(P(82, 50, 0), 66, 9, { kvs: 6, rs: 4 }),
      op(P(42, 31, 64, 36), 94, 1, { kvs: 2, rs: 4, d: 1 }), op(P(75, 45, 0), 50, 6, { kvs: 4 })]);
    fm3('CELESTA', 'Sininho macio', FX.NONE, { fb: 0 }, [
      op(P(36, 26, 76, 36), 99, 1, { kvs: 2, rs: 3 }), op(P(60, 38, 25), 58, 5, { kvs: 4, rs: 3 }),
      op(P(46, 30, 50, 40), 90, 4, { kvs: 3, rs: 4 }), op(P(78, 45, 0), 46, 7, { kvs: 4, rs: 3 }),
      op(P(38, 26, 70, 36), 92, 2, { kvs: 2, rs: 3, d: 1 }), op(P(70, 40, 0), 44, 1, { kvs: 3 })]);
    fm3('KALIMBA', 'Kalimba de FM', FX.NONE, { fb: 0 }, [
      op(P(42, 30, 66, 38), 99, 1, { kvs: 3, rs: 3 }), op(P(72, 46, 10), 74, 5, { kvs: 5, rs: 3, f: 30 }),
      op(P(44, 30, 62, 38), 96, 1, { kvs: 2, rs: 3, d: 1 }), op(P(84, 50, 0), 60, 11, { kvs: 5, rs: 3 }),
      op(P(60, 40, 20, 44), 70, 3, { kvs: 3, rs: 3 }), op(P(80, 45, 0), 40, 1, {})]);
    fm3('HARPA', 'Harpa de FM', FX.NONE, { fb: 0 }, [
      op(P(34, 24, 74, 36), 99, 1, { kvs: 3, rs: 3 }), op(P(58, 38, 30), 79, 1, { kvs: 5, rs: 3 }),
      op(P(36, 24, 70, 36), 96, 1, { kvs: 2, rs: 3, d: 1 }), op(P(66, 42, 16), 70, 3, { kvs: 5, rs: 3 }),
      op(P(50, 32, 40, 40), 78, 2, { kvs: 3, rs: 3 }), op(P(78, 45, 0), 50, 4, { kvs: 4 })]);
    fm3('CLAVINET', 'Clavinet funk', FX.NONE, { fb: 6 }, [
      op(P(44, 30, 70, 78), 99, 1, { kvs: 3, rs: 3 }), op(P(48, 32, 66, 78), 88, 3, { kvs: 4, rs: 3 }),
      op(P(46, 30, 66, 78), 94, 2, { kvs: 3, rs: 3 }), op(P(54, 34, 50, 78), 80, 6, { kvs: 5, rs: 3 }),
      op(P(44, 30, 70, 78), 96, 1, { kvs: 2, rs: 3, d: 2 }), op(P(50, 32, 60, 78), 84, 1, { kvs: 4 })]);
    fm3('CLARINETE', 'Clarinete de FM', FX.NONE, { fb: 2, lfs: 32, lfd: 50, pmd: 6 }, [
      op(S(58, 94), 99, 1, { kvs: 2, rs: 1 }), op(S(54, 84), 72, 2, { kvs: 3, rs: 1 }),
      op(S(58, 94), 96, 1, { kvs: 2, rs: 1, d: 1 }), op(S(54, 80), 66, 2, { kvs: 3, rs: 1 }),
      op(S(60, 90), 70, 3, { kvs: 2, rs: 1 }), op(S(60, 70), 50, 2, { kvs: 2 })]);
    fm3('OBOE', 'Oboé de FM, anasalado', FX.NONE, { fb: 3, lfs: 34, lfd: 45, pmd: 8 }, [
      op(S(60, 94), 99, 3, { kvs: 2, rs: 1 }), op(S(56, 86), 78, 1, { kvs: 3, rs: 1 }),
      op(S(60, 94), 99, 1, { kvs: 2, rs: 1 }), op(S(56, 84), 64, 1, { kvs: 3, rs: 1 }),
      op(S(60, 92), 94, 2, { kvs: 2, rs: 1, d: 1 }), op(S(58, 80), 68, 1, { kvs: 2 })]);
    fm3('BRASS', 'Metais de FM anos 80', FX.CHORUS, { fb: 6 }, [
      op(S(72, 92, 52), 94, 1, { kvs: 2, rs: 1 }), op(env(58, 36, 30, 52, 99, 86, 78, 0), 71, 1, { kvs: 4, rs: 1 }),
      op(S(72, 92, 52), 92, 1, { kvs: 2, rs: 1, d: 3 }), op(env(56, 36, 30, 52, 99, 84, 76, 0), 69, 1, { kvs: 4, rs: 1, d: -2 }),
      op(S(72, 92, 52), 92, 1, { kvs: 2, rs: 1, d: -3 }), op(env(60, 36, 30, 52, 99, 86, 78, 0), 67, 1, { kvs: 4 })]);
    add('Synth: pads', 'PAD', 'Pad de cordas', T.STRINGS, 3, FX.CHORUS, f32(1, 1, 1, 0));
    add('Synth: pads', 'PAD LOW', 'Pad lento, cutoff baixo', T.STRINGS, 3, FX.CHORUS, f32(0.22, 0.45, 1.5, -0.7));
    Object.assign(L[L.length - 1], { tone: 15, rev: 60 });   /* de fabrica: cutoff 15, reverb 60 */
    add('Strings', 'STRINGS', 'Cordas vivas', T.STRINGS, 3, FX.CHORUS, f32(3.0, 1.8, 0.8, 0.6));
    add('Órgãos', 'JAZZ B3', 'Jazz, com percussão', T.ORGAN, 4, FX.LESLIE, organ('888000000', 3));
    add('Órgãos', 'FULL ORGAN', 'Barras todas abertas', T.ORGAN, 4, FX.LESLIE, organ('888888888', 0));
    add('Órgãos', 'GOSPEL', 'Barras 888800008', T.ORGAN, 4, FX.LESLIE, organ('888800008', 0, 1, 1.25));
    add('Órgãos', 'BALADA', 'Macio, 008500000', T.ORGAN, 4, FX.LESLIE, organ('008500000', 0, 0.5, 0.8));
    add('Órgãos', 'ROCK', 'Saturado, 888600000', T.ORGAN, 4, FX.LESLIE, organ('888600000', 2, 1.2, 1.9));
    add('Órgãos', 'IGREJA', 'Barras 806606006', T.ORGAN, 4, FX.LESLIE, organ('806606006', 0, 0.3, 0.8));
    for (const f of fmini || [])               /* os 200 timbres de fabrica do FMini-1 (fmini.js) */
      if (!['Synth: teclas', 'Synth: plucks', 'Synth: efeitos'].includes(f.cat))   /* (teclas, plucks e efeitos do FMini-1 ficam de fora: ele nao quis) */
        add(f.cat, limpa(f.name), 'FMini-1' + (f.mono ? ', uma nota por vez' : ''), T.SYNTH, 1, f.coro ? FX.CHORUS : FX.NONE, b64(f.b64));
    return L;
  }
  const PADRAO = ['PIANO', 'DX PIANO', 'ENSEMBLE', 'PAD LOW', 'JAZZ B3', 'FULL ORGAN', 'FLAUTA', 'MINI LEAD'];

  const api = { T, FX, TIPO, BANK_MAX, IDIOMA, fmVoice, syxParse, limpa, adpcm, pcm16, bloco8, makeZone, sampleBlob, audioToTimbre, sf2Parse, sf2Zones, sf2Convert, buildBank, langOfBank, sizeOf, MOTOR, motorOf, ctlPadrao, CORES,
    library, PADRAO, organ, f32 };
  root.Banco = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
