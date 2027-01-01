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
  const BANK_MAX = 289200;                     /* o que sobra para os timbres no firmware mais enxuto (fw/elite/basico.bin da v160, com Bluetooth, pendrive, segundo teclado, timbres e vinhetas do pendrive: 291.712 B) */
  const BANK_MAX_MKE = 378 * 1024;             /* o mesmo no MKE-P37, que nao tem Bluetooth nem pendrive (fw/mke/basico.bin: 387.200 B) */
  const BANK_MAX_FM1 = 296400;             /* o mesmo no FM-1, com Bluetooth, pendrive e timbres do pendrive (fw/fm1/basico.bin da 1.4.0: sobram 297.644 B) */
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
  /* os 128 timbres de FM de fabrica (fm_fabrica.js), em grupos: os 96 primeiros sao 8 de cada tipo, intercalados */
  function fmFabrica(b) {
    const G4 = [['Pianos', 'Órgãos', 'Solos de synth', 'Pads'], ['Guitarras', 'Guitarras com distorção', 'Baixos', 'Baixos de synth'], ['Metais', 'Sopros', 'Cordas', 'Vozes']];
    const FXG = { Pianos: FX.CHORUS, 'Órgãos': FX.CHORUS, Pads: FX.CHORUS, Cordas: FX.CHORUS, Vozes: FX.CHORUS };
    const L = [];
    for (let n = 0; n < 4; n++) {
      const x = new Uint8Array(4104);
      x.set([0xF0, 0x43, 0, 9, 32, 0]); x.set(b.subarray(n * 4096, n * 4096 + 4096), 6); x[4103] = 0xF7;
      syxParse(x.buffer).forEach((t, i) => {
        const g = n < 3 ? G4[n][i & 3] : 'Percussão e efeitos', nm = t.name.replace(/^([A-Z ]*[A-Z])(\d)$/, '$1 $2'), c = 'FM ' + nm;
        const k = n < 3 ? G4.slice(0, n).flat().length + (i & 3) : 12;
        L.push(Object.assign(t, { id: 'FMF ' + (n * 32 + i + 1), cat: 'FM de fábrica', grupo: g, ordem: k * 100 + i, name: (n < 3 || nm === 'KALIMBA') && c.length <= 11 ? c : nm, sub: 'FM de fábrica', fx: FXG[g] ?? FX.NONE }));
      });
    }
    return L.sort((p, q) => p.ordem - q.ordem);
  }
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
  /* ---- a nota que morre (piano, violao, harpa): a mesma regra do pendrive ----
   * No pendrive a gravacao toca inteira. Aqui, se ela cabe, tambem: sem loop nenhum. Se nao cabe, fica o comeco de verdade e o resto
   * segue a queda da gravacao inteira: o que se repete e o som do fim do trecho, com cada parcial parado (sem o vai e vem das cordas). */
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let b = n >> 1;
      for (; j & b; b >>= 1) j ^= b;
      j ^= b;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let l = 2; l <= n; l <<= 1) {
      const c = new Float64Array(l >> 1), s = new Float64Array(l >> 1);
      for (let k = 0; k < l >> 1; k++) { c[k] = Math.cos(2 * Math.PI * k / l); s[k] = -Math.sin(2 * Math.PI * k / l); }
      for (let i = 0; i < n; i += l) for (let k = 0; k < l >> 1; k++) {
        const a = i + k, b = a + (l >> 1), x = re[b] * c[k] - im[b] * s[k], y = re[b] * s[k] + im[b] * c[k];
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
      }
    }
  }
  /* a curva de volume da gravacao (dB, a cada 50 ms, media de 200 ms), ate o loop do SF2 */
  function curva(x, sr, fim) {
    const h = Math.round(sr * 0.05), n = Math.floor(Math.min(fim, x.length, sr * 12) / h), p = new Float64Array(n), e = new Float64Array(n);
    for (let k = 0; k < n; k++) { let s = 0; for (let i = k * h; i < k * h + h; i++) s += x[i] * x[i]; p[k] = s / h; }
    for (let k = 0; k < n; k++) { let s = 0, c = 0; for (let j = Math.max(0, k - 1); j <= Math.min(n - 1, k + 2); j++) { s += p[j]; c++; } e[k] = 10 * Math.log10(s / c + 1e-12); }
    return e;
  }
  function reta(e, a, b) {           /* quanto cai, em dB por segundo, do quadro a ao b */
    let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let k = a; k < b; k++) { const t = k * 0.05; n++; sx += t; sy += e[k]; sxx += t * t; sxy += t * e[k]; }
    return n > 3 ? -(n * sxy - sx * sy) / (n * sxx - sx * sx) : 0;
  }
  /* a nota morre? (e onde esta o pico). Com loop no SF2, so se ele comeca quando o som ja caiu bem */
  function morre(e, temLoop) {
    let pk = 0;
    for (let k = 1; k < Math.min(e.length, 30); k++) if (e[k] > e[pk]) pk = k;
    let b = e.length;
    while (b > pk + 5 && e[b - 1] < e[pk] - 50) b--;
    const m = pk + Math.max(5, Math.round((b - pk) * 0.7));
    if (b - pk < 6) return { pk, q: 0, cai: !temLoop && e[e.length - 1] < e[pk] - 20 };
    const q = e[pk] - e[Math.min(b, e.length) - 1], r = reta(e, pk + 2, Math.min(b, m));
    return { pk, q, cai: r > 1.2 && q > (temLoop ? 12 : 5) };
  }
  /* nada que se ouca acima de 10 kHz: 22050 Hz bastam, e cabe mais tempo de som (a mesma escolha do pendrive) */
  function semAgudo(x, sr) {
    const u = x.subarray(0, Math.min(x.length, Math.round(sr * 0.6))), r = 22050 / sr, n = Math.floor(u.length * r), y = resample(u, r, n);
    let a = 0, b = 0;
    for (let i = 0; i < u.length; i++) a += u[i] * u[i];
    for (let i = 0; i < n; i++) b += y[i] * y[i];
    return 1 - (b / n) / Math.max(1e-15, a / u.length) < 1e-4;
  }
  /* escreve em x[n-L..n) o som parado do trecho [a, b), e emenda. Devolve onde o loop comeca, ou -1 */
  function parado(x, n, L0, sr, f0, vol) {
    const N = 1 << Math.max(11, Math.min(15, Math.floor(Math.log2(Math.max(sr * 0.19, 6 * sr / f0))))), a0 = n - L0;
    if (a0 < N * 0.6 || L0 < 3 * sr / f0) return -1;
    const M = N >> 1, P = new Float64Array(M), pas = Math.max(1, Math.floor(N / 4)), ini = Math.max(0, n - Math.max(N, Math.round((n - sr * 0.08) * 0.6)));
    let vez = 0, reU, imU, oU = 0, reA, imA, oA = 0;
    for (let o = ini; o + N <= n || !vez; o += pas) {     /* a media do volume de cada parcial no fim do trecho; a fase, da ultima janela */
      const re = new Float64Array(N), im = new Float64Array(N);
      for (let i = 0; i < N; i++) re[i] = (o + i < n ? x[o + i] : 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
      fft(re, im);
      for (let k = 0; k < M; k++) P[k] += re[k] * re[k] + im[k] * im[k];
      vez++; reA = reU; imA = imU; oA = oU; reU = re; imU = im; oU = o;
      if (o + N > n) break;
    }
    let mx = 0;
    for (let k = 1; k < M; k++) { P[k] = Math.sqrt(P[k] / vez); mx = Math.max(mx, P[k]); }
    const larg = Math.max(2, Math.floor(f0 * 0.4 * N / sr)), T = [];
    for (let k = Math.max(2, Math.floor(f0 * 0.6 * N / sr)); k < M - 2; k++) {
      if (P[k] < mx * 1e-4) continue;
      let topo = true;
      for (let j = Math.max(1, k - larg); j <= Math.min(M - 1, k + larg) && topo; j++) if (P[j] > P[k] || (P[j] === P[k] && j < k)) topo = false;
      if (!topo) continue;
      const u = Math.log(P[k - 1] + 1e-12), v = Math.log(P[k]), w = Math.log(P[k + 1] + 1e-12), d = Math.max(-0.5, Math.min(0.5, 0.5 * (u - w) / (u - 2 * v + w || 1)));
      let s = 0;
      for (let j = Math.max(1, k - 3); j <= Math.min(M - 1, k + 3); j++) s += P[j] * P[j];      /* a energia toda do parcial, mesmo espalhada pelo batimento */
      let f = (k + d) * sr / N;
      if (vez > 1) {                 /* a frequencia exata: quanto a fase andou entre as duas ultimas janelas */
        const dt = (oU - oA) / sr, an = Math.atan2(imU[k], reU[k]) - Math.atan2(imA[k], reA[k]), sob = an / (2 * Math.PI) - f * dt, c = (sob - Math.round(sob)) / dt;
        if (Math.abs(c) < 0.4 * sr / N) f += c;
      }
      T.push({ f, a: Math.sqrt(s / 1.5) * 4 / N, fase: Math.atan2(imU[k], reU[k]) - Math.PI * d });
    }
    if (!T.length) return -1;
    /* o loop tem um numero inteiro de voltas da nota: a afinacao fica a da gravacao */
    let base = null;
    for (const p of T) { const h = Math.round(p.f / f0); if (h >= 1 && h <= 4 && Math.abs(p.f / h / f0 - 1) < 0.03 && (!base || p.a > base.a * (h > base.h ? 4 : 1))) base = { a: p.a, h, f: p.f / h }; }
    const f1 = base ? base.f : f0, voltas = Math.max(2, Math.floor(L0 * f1 / sr)), L = Math.round(voltas * sr / f1), a = n - L, X = Math.min(Math.round(sr * 0.12), L, a - 1);
    if (a < 64 || L < 32) return -1;
    const y = new Float64Array(L), c = oU + N / 2 - a;
    for (const p of T) {
      const g = Math.max(1, Math.round(p.f * L / sr));
      if (g * 2 >= L) continue;
      const w = 2 * Math.PI * g / L, cw = 2 * Math.cos(w), f = p.fase;
      /* a fase da janela e a do seu comeco (oU); leva ate o meio com a frequencia medida e dai em diante com a do loop */
      const meio = f + 2 * Math.PI * p.f * (N / 2) / sr;
      let y1 = p.a * Math.cos(meio + w * (-1 - c)), y2 = p.a * Math.cos(meio + w * (-2 - c));
      for (let i = 0; i < L; i++) { const v = cw * y1 - y2; y[i] += v; y2 = y1; y1 = v; }
    }
    /* mesmo volume do trecho que substitui */
    let ea = 0, eb = 0;
    const de = Math.max(0, n - Math.round(sr * 0.25));
    for (let i = de; i < n; i++) ea += x[i] * x[i];
    for (let i = 0; i < L; i++) eb += y[i] * y[i];
    const perto = Math.sqrt(ea / (n - de)), g = Math.max(perto * 0.4, Math.min(perto * 2.5, vol)) / Math.sqrt(Math.max(1e-15, eb / L));
    for (let i = 0; i < X; i++) { const t = 0.5 - 0.5 * Math.cos(Math.PI * (i + 1) / X), k = a - X + i; x[k] = x[k] * (1 - t) + y[(i - X + L * 2) % L] * g * t; }
    for (let i = 0; i < L; i++) x[a + i] = y[i] * g;
    return a;
  }
  /* src: {pcm Float32 mono, sr, root, cents, loopStart, loopEnd (ou -1)}; bytes: o tamanho que a zona pode ter */
  function makeZone(src, bytes, fmt = 0) {
    const nmax = Math.max(1200, fmt === 1 ? bytes >> 1 : fmt === 2 ? Math.floor(bytes * 32 / 33) : bytes * 2), f0 = 440 * Math.pow(2, (src.root - 69) / 12);
    let ratio = Math.min(1, (fmt ? 32000 : 22050) / src.sr), pcm = src.pcm, loop = -1, n, decay = 0, hold = 0, kind = 'sustentado';
    const hasLoop = src.loopEnd > src.loopStart + 4 && src.loopEnd <= pcm.length;
    if (fmt && (hasLoop ? src.loopEnd : pcm.length) * ratio > nmax && (hasLoop ? src.loopEnd : pcm.length) * 22050 / src.sr <= nmax * 1.02)
      ratio = Math.min(ratio, nmax / (hasLoop ? src.loopEnd : pcm.length) * 0.999);   /* cabe inteiro se baixar um pouco a taxa */
    const dc = decayOf(pcm, src.sr), cv = curva(src.pcm, src.sr, hasLoop ? src.loopStart : src.pcm.length), mo = morre(cv, hasLoop);
    if (hasLoop && src.loopStart < src.sr * 2 && mo.q < 20) mo.cai = false;      /* loop cedo e ainda forte: o SF2 quer que sustente ali */
    if (mo.cai && fmt && !hasLoop) {   /* o silencio do fim nao gasta memoria (como no pendrive) */
      let pm = 0, f = pcm.length;
      for (let i = 0; i < f; i++) pm = Math.max(pm, Math.abs(pcm[i]));
      while (f > 2000 && Math.abs(pcm[f - 1]) < pm * 0.001) f--;
      if (f < pcm.length) src = Object.assign({}, src, { pcm: pcm = pcm.subarray(0, f) });
    }
    if (mo.cai && fmt && ratio * src.sr > 22050 && pcm.length * ratio > nmax && semAgudo(pcm, src.sr)) ratio = 22050 / src.sr;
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
      const cai = mo.cai, inteira = !hasLoop && n >= Math.floor(src.pcm.length * ratio) - 2;
      if (n > 6 * P + 400 && !(cai && inteira) && (hasLoop || cai || pcm.length < src.pcm.length * ratio - 2)) {
        if (cai) {                   /* som que morre (piano, violao): nivela o trecho e o teclado refaz a queda */
          kind = 'decai';
          /* a queda dali para a frente, medida na gravacao inteira: do fim do trecho guardado ate 3 s depois, ou ate sumir */
          const q = Math.min(cv.length - 7, Math.max(mo.pk + 2, Math.round(n / sr2 / 0.05) - 4));
          let z = q + 6;
          while (z < cv.length && z < q + 60 && cv[z] > cv[mo.pk] - 50) z++;
          /* a reta que melhor segue o volume da gravacao dali em diante: o quanto cai e onde esta agora */
          let m = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
          const T = n / sr2, q0 = Math.max(mo.pk + 2, q - 4);
          for (let k = q0; k < z; k++) { const t = (k + 0.5) * 0.05 - T, p = 1 / (1 + Math.abs(t)); m += p; sx += p * t; sy += p * cv[k]; sxx += p * t * t; sxy += p * t * cv[k]; }
          const inc = m * sxx - sx * sx > 1e-9 ? (m * sxy - sx * sy) / (m * sxx - sx * sx) : -6, nivel = (sy - inc * sx) / m;
          decay = Math.max(0.02, Math.min(12, -inc / 8.686));
          hold = (mo.pk * 0.05) + 0.03;
          const i0 = Math.round(hold * sr2);
          for (let i = i0; i < n; i++) pcm[i] *= Math.min(40, Math.exp(decay * (i - i0) / sr2));   /* o teclado desfaz: o comeco fica como foi gravado */
          loop = parado(pcm, n, Math.round(Math.min(n * 0.35, sr2 * 0.45)), sr2, sr2 / P, Math.pow(10, nivel / 20) * Math.min(40, Math.exp(decay * (n - i0) / sr2)));
        }
        if (loop < 0) {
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
      v.setFloat32(o + 16, z.rate, true); v.setFloat32(o + 20, z.gain / gmax * (env.ganho || 1), true); v.setFloat32(o + 24, z.decay, true); v.setFloat32(o + 28, z.hold, true);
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

  /* o fim do som ao soltar a tecla (release), escolhido no conversor: tau em segundos, so encurta; 0 = o do arquivo */
  function comRelease(t, tau) {
    if (!(tau > 0) || t.type !== T.SAMPLE) return t;
    const d = t.data.slice(), v = new DataView(d.buffer);
    v.setFloat32(8, Math.min(v.getFloat32(8, true), tau), true);
    return Object.assign({}, t, { data: d });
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
        le: d.getUint32(o + 32, true), sr: d.getUint32(o + 36, true), pitch: u8[o + 40], corr: d.getInt8(o + 41), link: d.getUint16(o + 42, true), type: d.getUint16(o + 44, true) })),
      smpl: new Int16Array(buf.slice(ch.smpl.o, ch.smpl.o + (ch.smpl.n & ~1))),
    };
    if (sf.shdr.some((h) => h.type & 16)) throw new Error('este arquivo é um SF3, que vem comprimido. Abra no programa Polyphone e salve como .sf2');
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
  /* arruma a gravacao de uma zona antes de converter -> uma copia da zona, com g (ganho). Os dois cuidados sao os que o editor
   * Polyphone (Davy Triponney, GPL-3.0; Trim e Balance adjustment) oferece a mao:
   * - tira o silencio e o ruido do comeco, que virariam atraso na tecla: ate 50 dB abaixo do pico, ou 13 dB acima do ruido;
   * - no estereo so um lado e usado: ele vai com o volume dos dois juntos. Um lado quase mudo da lugar ao outro.
   * todas: as zonas do timbre, onde esta o outro lado. sf.semCuidado: converte como esta no arquivo */
  function sf2Cuida(sf, z, todas) {
    if (sf.semCuidado) return z;
    const forca = (y) => {                   /* a energia dos primeiros 1,5 s, com o volume da zona */
      const b = Math.min(y.end, sf.smpl.length, y.start + Math.round((y.sh.sr || 44100) * 1.5));
      let s = 0;
      for (let i = y.start; i < b; i++) s += sf.smpl[i] * sf.smpl[i];
      return s / Math.max(1, b - y.start) * Math.pow(10, -Math.min(y.att, 600) * 0.4 / 100);
    };
    /* o outro lado: o que o arquivo liga a este; sem a ligacao, so se nao houver duvida (duas camadas estereo podem estar na mesma tecla) */
    const lado = z.sh.type === 4 || z.sh.type === 2 ? todas.filter((y) => y !== z && y.sh.type === 6 - z.sh.type && y.key.join() === z.key.join() && y.vel.join() === z.vel.join()) : [];
    const outro = lado.find((y) => y.sh === sf.shdr[z.sh.link]) || (lado.length === 1 && lado[0].root === z.root ? lado[0] : null);
    let g = 1;
    if (outro) {
      const a = forca(z), b = forca(outro);
      if (b > a * 16) { z = outro; g = Math.sqrt((a + b) / 2 / b); } else if (a > 0) g = Math.sqrt((a + b) / 2 / a);
    }
    const x = sf.smpl, sr = z.sh.sr || 44100, fim = Math.min(z.end, x.length), lp = (z.mode & 1) && z.le > z.ls + 4, max = Math.min(fim, z.start + Math.round(sr * 0.5));
    let pk = 0, i = z.start;
    for (let k = z.start; k < fim; k++) { const v = Math.abs(x[k]); if (v > pk) pk = v; }
    while (i < max && Math.abs(x[i]) < pk * 0.01) i++;
    if (i - z.start > sr * 0.05) {           /* o ruido de antes da nota: a mediana de trechos de 10 ms */
      const e = [], w = Math.round(sr * 0.01);
      for (let k = z.start; k + w <= i - 2 * w; k += w) { let s = 0; for (let j = k; j < k + w; j++) s += x[j] * x[j]; e.push(Math.sqrt(s / w)); }
      e.sort((a, b) => a - b);
      pk = Math.max(pk, (e[e.length >> 1] || 0) * 4.46 / 0.00316);
    }
    for (i = z.start; i < max && Math.abs(x[i]) < pk * 0.00316;) i++;
    if (i >= max) i = z.start;               /* mais de meio segundo: deve ser de proposito */
    for (let k = i; k > z.start && k > i - sr * 0.01; k--) if (!x[k] || (x[k] < 0) !== (x[k - 1] < 0)) { i = k; break; }
    let c = i - z.start;
    if (c < sr * 0.001 || (lp && c > z.ls)) c = 0;
    return Object.assign({}, z, { start: z.start + c, ls: z.ls - c, le: z.le - c, g });
  }
  /* am: quantas gravacoes usar no teclado todo (0: a conta de sempre). Com uma so, a nota longa de cordas e pads guarda mais tempo de
   * som e, se couber, o loop do proprio SF2: some o "zum zum" do loop curto refeito (dica de um usuario, 29/12) */
  function sf2Convert(sf, pi, kb, fmt = 0, am = 0) {
    let zs = sf2Zones(sf, pi).filter((z) => z.key[0] <= z.key[1] && z.vel[0] <= z.vel[1] && !z.fixed);
    if (!zs.length) throw new Error('este timbre do SF2 não tem amostras que eu consiga usar');
    const vtop = zs.some((z) => z.vel[0] <= 100 && z.vel[1] >= 100) ? 100 : Math.max(...zs.map((z) => z.vel[1]));
    zs = zs.filter((z) => z.vel[0] <= vtop && z.vel[1] >= vtop);
    const todas = zs;
    zs = zs.filter((z) => !zs.some((y) => y.att <= z.att - 150 && z.attack > -2000 && y.attack < -5000 && y.key[0] <= (z.key[0] + z.key[1]) / 2 && y.key[1] >= (z.key[0] + z.key[1]) / 2));   /* a ressonancia que entra devagar nao e a camada principal */
    const by = new Map();            /* uma zona por regiao do teclado: o canal esquerdo ou mono */
    for (const z of zs) {
      const k = z.key.join('-'), o = by.get(k);
      if (!o || (o.sh.type === 2 && z.sh.type !== 2) || (z.sh.type !== 2 && z.att < o.att - 100)) by.set(k, z);    /* a camada principal e a mais forte */
    }
    zs = [...by.values()].sort((a, b) => a.key[0] - b.key[0]);
    const budget = kb * 1024 - 64, lo = Math.max(28, zs[0].key[0]), hi = Math.min(100, zs[zs.length - 1].key[1]);
    let K = Math.max(1, Math.min(zs.length, 8, Math.round(budget / (fmt === 1 ? 40000 : fmt === 2 ? 22000 : 13000)), Math.ceil((hi - lo + 1) / 5))), pick, zones;
    if (am) K = Math.min(am, zs.length);
    for (let vez = 0; vez < (am ? 1 : 3); vez++) {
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
        (y.sh !== z.sh || Math.abs(y.cents - z.cents) >= 2) &&
        !(y.att >= z.att + 150 && y.attack > -2000 && z.attack < -5000 && y.sus > 60)) : null;   /* (ressonancia fraca que entra devagar e morre: o teclado tem uma entrada so. Um pad, que sustenta, fica) */
            /* a mesma gravacao desafinada da corpo e nao gasta memoria */
      if (cam) lista.push({ z: cam, lo, hi: his[i], dup: cam.sh === z.sh ? lista.length - 1 : -1 });
    });
    /* a nota que cabe inteira em menos do que a sua parte deixa o resto para as outras */
    const quer = lista.map(({ z, dup }) => dup >= 0 ? 0 : ((z.mode & 1) && z.le > z.ls + 4 ? z.le : z.end - z.start) / (z.sh.sr || 44100) * (fmt === 1 ? 64000 : fmt === 2 ? 33000 : 11025) + 200);
    let teto = 0, resto = budget - 84 * lista.length;
    for (const q of quer.filter((q) => q > 0).sort((a, b) => a - b).map((q, i, l) => [q, l.length - i])) { teto = resto / q[1]; if (q[0] < teto) resto -= q[0]; else break; }
    const feitas = [], cuidou = [];
    zones = lista.map(({ z: crua, lo: zlo, hi: zhi, dup }) => {
      const z = dup >= 0 ? crua : sf2Cuida(sf, crua, todas);
      cuidou.push(z.g || 1);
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
        gain: Math.pow(10, -Math.min(z.att, 600) * 0.4 / 200) * (z.g || 1) }, Math.floor(Math.min(quer[feitas.length], teto)), fmt);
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
    zones.forEach((o, i) => { o.g = cuidou[lista[i].dup >= 0 ? lista[i].dup : i]; });
    const igual = budget / zones.filter((z) => !z.dup).length, usado = zones.reduce((s, z) => s + (z.dup ? 0 : Math.min(igual, z.data.length)), 0);
    if (usado > budget * 0.6 || K >= Math.min(zs.length, 12)) break;
    K = Math.min(zs.length, 12, K * 2);
    }
    const tc = (v, a, b) => Math.max(a, Math.min(b, Math.pow(2, v / 1200))), cai = zones.filter((z) => z.kind === 'decai').length * 2 > zones.length;
    /* o volume vai pela regiao mais forte: se o cuidado com o estereo levantou uma so, o timbre todo ficaria mais baixo do que era */
    const media = zones.reduce((s, z) => s + Math.log(z.g), 0) / zones.length;
    const ganho = Math.max(1, Math.min(2, Math.max(...zones.map((z) => z.gain)) / Math.max(...zones.map((z) => z.gain / z.g)) * Math.exp(-media)));
    const p = sf.phdr[pi];
    return { name: limpa(p.name), sub: ('SF2: ' + p.name).slice(0, 23), type: T.SAMPLE, icon: 5, fx: FX.NONE, cat: 'Seus timbres', info: zones,
      data: sampleBlob(zones, { ganho, attack: tc(pick[0].attack, 0.001, 2), release: cai ? tc(pick[0].release, 0.3, 4) / 9 : tc(pick[0].release, 0.3, 20) / 9, velsens: 0.7, damp: cai ? 0.6 : 0,
        floor: cai ? Math.max(0, ...zones.map((z) => z.floor || 0)) : 0 }) };
  }

  /* ---------------------------------------------------------------- samples dos pads (pkb_spad em palco.h) */
  /* os tipos de som que se usa nos pads. taxa e fmt: so o que o som precisa (grave puro cabe em pouco, e em 8 bits, que chia menos); modo: 0 ate o fim, 1 enquanto
   * segura, 2 ate o fim ou ate bater de novo, 3 repete; rev e rt: quanto reverb e qual (0 a sala do teclado, 1 o gigante) */
  const T_SPAD = 64, SPAD0 = 12, NSPAD = 4;    /* os lugares: pads 13 a 16 (o firmware aceita em qualquer pad do banco 2) */
  const NSAMP = 8;                             /* cada um desses pads leva dois: o de cima (0 a 3) e o de baixo (4 a 7), que vai junto dele (padJunta) */
  const padFw = (i) => (i < NSPAD ? SPAD0 : SPAD0 + 8 - NSPAD) + i;     /* o numero do sample i no firmware: 12 a 15 em cima, 20 a 23 embaixo */
  const SPAD = [
    ['SUB', { fmt: 2, taxa: 3000, modo: 0, vol: 90, rev: 15, rt: 0, cor: 6 }], ['808', { fmt: 2, taxa: 6000, modo: 0, vol: 85, rev: 20, rt: 0, cor: 1 }],
    ['LOWS', { fmt: 2, taxa: 5000, modo: 2, vol: 80, rev: 40, rt: 1, cor: 4 }], ['BOOMY', { taxa: 11025, modo: 0, vol: 85, rev: 55, rt: 1, cor: 2 }],
    ['IMPACT', { taxa: 16000, modo: 0, vol: 85, rev: 60, rt: 1, cor: 1 }], ['RISE', { taxa: 16000, modo: 2, vol: 75, rev: 45, rt: 1, cor: 5 }],
    ['REVERSE', { taxa: 16000, modo: 2, vol: 75, rev: 45, rt: 1, cor: 5 }], ['CLAP', { taxa: 22050, modo: 0, vol: 80, rev: 60, rt: 1, cor: 3 }],
    ['SPANKA', { taxa: 22050, modo: 0, vol: 80, rev: 55, rt: 1, cor: 7 }], ['STACK', { taxa: 22050, modo: 0, vol: 80, rev: 55, rt: 1, cor: 8 }],
    ['MEIA LUA', { taxa: 32000, modo: 0, vol: 65, rev: 35, rt: 1, cor: 3 }], ['CLAVE', { taxa: 22050, modo: 0, vol: 65, rev: 40, rt: 1, cor: 2 }], ['CHIMBAL', { taxa: 32000, modo: 0, vol: 60, rev: 20, rt: 1, cor: 8 }],
    ['CHIMBAL AB', { taxa: 24000, modo: 0, vol: 58, rev: 12, rt: 1, cor: 3, forca: 70 }], ['BUMBO', { taxa: 16000, modo: 0, vol: 92, rev: 0, rt: 1, cor: 1, forca: 60 }],
    ['CAIXA', { taxa: 22050, modo: 0, vol: 82, rev: 25, rt: 1, cor: 2, forca: 70 }]];
  const SPAD_CAB = 24;
  /* o: { nome, tipo, modo, vol, rev, rt, forca, taxa, ini, fim (em segundos), fmt } -> o sample pronto para o pad */
  function padSample(pcm, sr, o) {
    const a = Math.max(0, Math.round((o.ini || 0) * sr)), b = Math.min(pcm.length, o.fim > 0 ? Math.round(o.fim * sr) : pcm.length);
    let x = Float32Array.from(pcm.subarray(a, Math.max(a + 64, b)));
    const taxa = Math.min(sr, o.taxa || 22050), n = Math.max(16, Math.floor(x.length * taxa / sr) - 1);
    x = taxa === sr ? x : resample(x, taxa / sr, n);
    let m = 0, pk = 0;
    for (const v of x) m += v / x.length;
    if (o.modo === 3) {                        /* repete: o fim entra por baixo do comeco, sem estalo na volta */
      const c = Math.min(Math.round(taxa * 0.04), x.length >> 2), y = x.slice(0, x.length - c);
      for (let i = 0; i < c; i++) { const w = i / c; y[i] = x[i] * Math.sqrt(w) + x[x.length - c + i] * Math.sqrt(1 - w); }
      x = y;
    } else {
      const f0 = a > 0 ? Math.min(x.length >> 2, Math.round(taxa * 0.002)) : 0, resto = b < pcm.length - sr * 0.01;
      const f1 = Math.min(x.length >> 1, Math.round(taxa * (resto ? 0.08 : 0.01)));
      for (let i = 0; i < x.length; i++) x[i] -= m;
      for (let i = 0; i < f0; i++) x[i] *= i / f0;
      for (let i = 0; i < f1; i++) x[x.length - 1 - i] *= i / f1;   /* cortado no meio: some em 80 ms, e o reverb segue */
    }
    for (const v of x) pk = Math.max(pk, Math.abs(v));
    if (!(pk > 1e-5)) throw new Error('este pedaço não tem som');
    for (let i = 0; i < x.length; i++) x[i] *= 0.95 / pk;
    const fmt = o.fmt || 0, som = fmt === 1 ? pcm16(x) : fmt === 2 ? bloco8(x) : adpcm(x);
    const d = new Uint8Array(SPAD_CAB + som.length), v = new DataView(d.buffer);
    d[1] = fmt; v.setUint32(8, fmt === 2 ? Math.min(x.length, som.length / 33 * 32) : x.length, true); v.setFloat32(12, taxa, true); v.setFloat32(16, 0.8, true);
    d.set(som, SPAD_CAB);
    return padAjusta({ id: o.nome, name: limpa(o.nome), sub: 'Sample', cat: 'Samples', type: T_SPAD, icon: 5, fx: FX.NONE, data: d }, o);
  }
  /* so os ajustes do cabecalho, sem mexer no som: devolve outro objeto (o motor da pagina percebe que mudou) */
  function padAjusta(t, o) {
    const d = new Uint8Array(t.data), p = (i, v, a, b) => { if (v !== undefined) d[i] = Math.max(a, Math.min(b, v | 0)); };
    p(0, o.modo, 0, 3); p(2, o.vol, 0, 100); p(3, o.rev, 0, 100); p(4, o.rt, 0, 1); p(5, o.forca, 0, 100); p(6, o.cor, 0, 15);
    return Object.assign({}, t, { data: d }, o.nome ? { name: limpa(o.nome), id: limpa(o.nome) } : {});
  }
  function padLe(t) {
    const d = t.data, v = new DataView(d.buffer, d.byteOffset);
    return { modo: d[0], fmt: d[1], vol: d[2], rev: d[3], rt: d[4], forca: d[5], cor: d[6], len: v.getUint32(8, true), taxa: v.getFloat32(12, true) };
  }
  /* o de cima e o de baixo de uma coluna viram um lugar so do banco (pkb_spad.baixo, em palco.h). So o de baixo: o de cima vai com
   * len 0. O nome do de baixo segue no lugar da descricao; a cor dele, no byte 6 do proprio cabecalho */
  function padJunta(a, b) {
    if (!b) return a;
    const cima = a ? a.data : new Uint8Array(SPAD_CAB), n = (cima.length + 3) & ~3, d = new Uint8Array(n + b.data.length);
    d.set(cima); d.set(b.data, n);
    let h = 2166136261;
    for (const x of b.data) h = Math.imul(h ^ x, 16777619);
    d[7] = 1 + (h >>> 8) % 255;
    new DataView(d.buffer).setUint32(20, n, true);
    return Object.assign({}, a || b, { sub: b.name, data: d });
  }
  /* de volta a ondas, para desenhar e cortar de novo quando o arquivo original ja nao esta na pagina */
  function padPcm(t) {
    const c = padLe(t), d = t.data.subarray(SPAD_CAB), x = new Float32Array(c.len);
    let p = 0, ix = 0;
    for (let i = 0; i < c.len; i++) {
      if (c.fmt === 1) x[i] = ((d[i * 2] | d[i * 2 + 1] << 8) << 16 >> 16) / 32768;
      else if (c.fmt === 2) { const b = (i >> 5) * 33; x[i] = (d[b + 1 + (i & 31)] << 24 >> 24) * (1 << d[b]) / 32768; }
      else {
        const k = d[i >> 1] >> ((i & 1) * 4) & 15, st = STEP[ix];
        const df = (st >> 3) + (k & 4 ? st : 0) + (k & 2 ? st >> 1 : 0) + (k & 1 ? st >> 2 : 0);
        p = Math.max(-32768, Math.min(32767, p + (k & 8 ? -df : df))); ix = Math.max(0, Math.min(88, ix + IDXT[k & 7]));
        x[i] = p / 32768;
      }
    }
    return { pcm: x, sr: c.taxa };
  }
  /* um sample que veio de um arquivo: o cabecalho bate com o tamanho? (o firmware confere a mesma coisa) */
  function padOk(d) {
    if (d.length <= SPAD_CAB) return false;
    const c = padLe({ data: d }), n = d.length - SPAD_CAB;
    return c.fmt <= 2 && c.modo <= 3 && c.len >= 8 && c.len <= (c.fmt === 1 ? n >> 1 : c.fmt === 2 ? Math.floor(n / 33) * 32 : n * 2) && c.taxa > 100 && c.taxa < 96000;
  }

  /* ---------------------------------------------------------------- o banco */
  function latin1(s, n) {
    const b = new Uint8Array(n);
    for (let i = 0; i < n - 1 && i < s.length; i++) { const c = s.charCodeAt(i); b[i] = c < 256 ? c : 63; }
    return b;
  }
  /* o mapa do modo controlador, em 2 bancos: 16 knobs e 8 faders (CC, canal 0..15, min, max) e 32 pads (modo 0 Note,
   * 1 Momentary, 2 Toggle, 3 Program, 4 Custom; v1/v2: solto/apertado ou desligado/ligado; hex: a mensagem do Custom);
   * ped: o pedal (-1 o do teclado, 0 automatico, 1 normal, 2 invertido). Os padroes sao os do firmware (app.c) */
  const KP = [74, 71, 73, 72, 70, 75, 76, 77, 102, 103, 104, 105, 106, 107, 108, 109], FP = [7, 11, 91, 93, 110, 111, 112, 113];
  const padPadrao = (i) => { const b = i >> 4, j = i & 15; return { mode: 0, num: (b ? 52 : 36) + (j < 8 ? j + 8 : j - 8), ch: 9, cor: b ? 4 : 0, msb: -1, lsb: -1, v1: 0, v2: 127, hex: '' }; };
  const ctlPadrao = () => ({ knobs: KP.map((cc) => ({ cc, ch: 0, lo: 0, hi: 127 })), faders: FP.map((cc) => ({ cc, ch: 0, lo: 0, hi: 127 })),
    pads: Array.from({ length: 32 }, (_, i) => padPadrao(i)), ped: -1, toque: -1, rodas: { pch: -1, mch: -1, mcc: 1 }, exp: { cc: 11, ch: -1, lo: 0, hi: 127 } });   /* exp: o pedal de expressao (ped 3) */   /* toque: -1 o do teclado, 0 leve, 1 normal, 2 pesado, 3 fixo */   /* rodas: canal -1 = o das teclas */
  /* a mensagem do Custom: pares hexadecimais ("F0 7F 7F 06 02 F7"), ate 16 bytes; null se nao der para ler */
  function hexBytes(s) {
    const t = String(s || '').replace(/0x/gi, '').replace(/[^0-9a-f]/gi, ' ').trim();
    if (!t) return [];
    const p = t.split(/\s+/).flatMap((x) => (x.length > 2 && x.length % 2 === 0 ? x.match(/../g) : [x]));
    if (p.some((x) => x.length > 2) || p.length > 16) return null;
    return p.map((x) => parseInt(x, 16));
  }
  const CTL_N = 900;
  /* as cores dos pads, na mesma ordem do firmware (PK_CORES em app.c) */
  const CORES = [['Verde', '#2ee670'], ['Vermelho', '#ff3b30'], ['Laranja', '#ff8a1f'], ['Amarelo', '#ffd21f'], ['Azul', '#3d6bff'], ['Ciano', '#22d8ff'], ['Roxo', '#a04bff'], ['Rosa', '#ff4fb0'], ['Branco', '#eefff2']];
  function ctlBlob(c, slots) {
    const b = new Uint8Array(CTL_N);                /* "PKC4": palco.h diz o que e cada byte */
    b.fill(255, 156, 172);
    b.set([0x50, 0x4B, 0x43, 0x34]);
    (slots || []).slice(0, 8).forEach((s, i) => { if (s && s.tone >= 0) b[156 + i * 2] = s.tone; if (s && s.rev >= 0) b[157 + i * 2] = s.rev; });   /* padrao de fabrica de cada timbre */
    c.knobs.forEach((k, i) => {
      const s = i >> 3, j = (i & 7) * 2;
      b[(s ? 196 : 4) + j] = k.cc & 127; b[(s ? 197 : 5) + j] = k.ch & 15; b[(s ? 212 : 172) + j] = k.lo & 127; b[(s ? 213 : 173) + j] = k.hi & 127;
    });
    c.faders.forEach((k, i) => {
      const s = i >> 2, j = (i & 3) * 2;
      b[(s ? 228 : 20) + j] = k.cc & 127; b[(s ? 229 : 21) + j] = k.ch & 15; b[(s ? 236 : 188) + j] = k.lo & 127; b[(s ? 237 : 189) + j] = k.hi & 127;
    });
    c.pads.forEach((p, i) => {
      const s = i >> 4, j = (i & 15) * 4, a = (s ? 244 : 28) + j, x = (s ? 308 : 92) + j;
      b[a] = p.mode; b[a + 1] = p.num & 127; b[a + 2] = p.ch & 15; b[a + 3] = p.cor | 0;
      if (p.mode === 3) { b[x] = p.msb >= 0 ? p.msb & 127 : 255; b[x + 1] = p.lsb >= 0 ? p.lsb & 127 : 255; }
      else { b[x] = p.v1 & 127; b[x + 1] = p.v2 & 127; }
      if (p.mode === 4) { const h = hexBytes(p.hex) || []; b[x + 2] = h.length; b.set(h, 372 + i * 16); }
    });
    b[884] = c.ped >= 0 && c.ped <= 3 ? c.ped : 255;
    const ex = c.exp || { cc: 11, ch: -1, lo: 0, hi: 127 };
    b[889] = ex.cc & 127; b[890] = ex.ch >= 0 && ex.ch <= 15 ? ex.ch : 255; b[891] = ex.lo & 127; b[892] = ex.hi & 127;
    const r = c.rodas || {};
    b[885] = r.pch >= 0 && r.pch <= 15 ? r.pch : 255; b[886] = r.mch >= 0 && r.mch <= 15 ? r.mch : 255; b[887] = r.mcc >= 0 && r.mcc <= 127 ? r.mcc : 1;
    b[888] = c.toque >= 0 && c.toque <= 3 ? c.toque : 255;
    return b;
  }
  /* com timbre no banco 2 dos pads (9 a 16) o cabecalho tem 16 lugares e a versao 2; sem nenhum, o arquivo e o de sempre, com 8 */
  const doisBancos = (slots) => slots.slice(8).some(Boolean);
  const cabec = (slots) => 16 + (doisBancos(slots) ? 16 : 8) * 48;
  /* os presets do controlador: um mapa so ou uma lista de ate 8 ({ nome, ctl }). O primeiro diz quantos sao (byte 893) e os nomes vem no fim */
  const MAX_CTL = 8;
  const listaCtl = (c) => (Array.isArray(c) ? c.slice(0, MAX_CTL) : c ? [{ nome: '', ctl: c }] : []);
  const ctlTam = (n) => (n > 1 ? n * (CTL_N + 12) : CTL_N);
  function ctlJunta(L, slots) {
    const b = new Uint8Array(ctlTam(L.length));
    L.forEach((p, i) => { b.set(ctlBlob(p.ctl, slots), i * CTL_N); if (L.length > 1) b.set(latin1(limpa(p.nome || 'PRESET ' + (i + 1)), 12), L.length * CTL_N + i * 12); });
    if (L.length > 1) b[893] = L.length;
    return b;
  }
  function buildBank(slots, ctl, cores) {   /* slots: 8 ou 16 timbres ou null; ctl: o mapa do controlador, ou a lista deles (so no arquivo que vai para o teclado) */
    const mapas = listaCtl(ctl);
    const nsl = doisBancos(slots) ? 16 : 8;
    slots = slots.slice(0, nsl);
    let off = cabec(slots);
    const offs = slots.map((s) => { if (!s) return 0; const o = off; off += (s.data.length + 3) & ~3; return o; });
    const b = new Uint8Array(off + (mapas.length ? ctlTam(mapas.length) : 0)), v = new DataView(b.buffer);
    v.setUint32(0, 0x31424C50, true); v.setUint32(4, b.length, true); v.setUint32(8, nsl / 8, true);
    if (mapas.length) { v.setUint32(12, off, true); b.set(ctlJunta(mapas, slots), off); }
    for (let i = 0; i < nsl; i++) {
      const o = 16 + i * 48, s = slots[i];
      if (!s) { b[o + 36] = 255; continue; }
      b.set(latin1(limpa(s.name), 12), o);
      b.set(latin1((s.sub || '').slice(0, 21), 24), o + 12);
      if (i >= 8) { b[o + 34] = s.tone >= 0 ? s.tone + 1 : 0; b[o + 35] = s.rev >= 0 ? s.rev + 1 : 0; }   /* o padrao de fabrica: no banco 1 vai no mapa */
      b[o + 36] = s.type; b[o + 37] = s.icon; b[o + 38] = s.fx; b[o + 39] = cores ? cores[i] | 0 : 0;
      v.setUint32(o + 40, offs[i], true); v.setUint32(o + 44, s.data.length, true);
      b.set(s.data, offs[i]);
    }
    return b;
  }
  const motorOf = (slots) => Object.keys(MOTOR).reduce((n, t) => n + (slots.some((s) => s && s.type === +t) ? MOTOR[t] : 0), 0);
  const sizeOf = (slots, nctl = 1) => cabec(slots) + ctlTam(nctl) + motorOf(slots) + slots.reduce((n, s) => n + (s ? (s.data.length + 3) & ~3 : 0), 0);

  /* ---------------------------------------------------------------- a biblioteca que ja vem */
  const env = (r1, r2, r3, r4, l1, l2, l3, l4) => ({ r: [r1, r2, r3, r4], l: [l1, l2, l3, l4] });
  const b64 = (t) => (typeof atob === 'function' ? Uint8Array.from(atob(t), (c) => c.charCodeAt(0)) : new Uint8Array(Buffer.from(t, 'base64')));
  /* nestes pads o som ja e liso e abrir o filtro quase nao muda nada: a roda continua no vibrato */
  const RODA_VIB = ['GLASS HARP', 'ANGELS', 'SINGING BOW', 'GLOW PAD', 'STAR DUST', 'CHOIR SOFT', 'MOTHER'];
  function library(piano, fmini, compacto) {
    const L = [];
    const add = (cat, name, sub, type, icon, fx, data) => L.push({ id: name, cat, name, sub, type, icon, fx, data });
    if (piano) add('Pianos', 'PIANO', 'Piano de cauda', T.PIANO, 0, FX.WIDTH, piano);
    if (compacto) add('Pianos', 'PNO COMPACT', 'Piano, meia memória', T.PIANO, 0, FX.WIDTH, compacto);
    /* o piano eletrico do Frodhes: tipo (0 STAGE 77, 1 SUITCASE, 2 EARLY FELT, 3 BELL DYNO), BARK, BELL, TONE, martelo, sustentacao, abafador */
    const rh = (t, bark, bell, tone, ham, dec, rel) => new Uint8Array([t, bark, bell, tone, ham, dec, rel, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    add('Elétricos', 'RHODES', 'Stage 77, do Frodhes', T.RHODES, 2, FX.TREMOLO, rh(0, 64, 64, 64, 64, 64, 64));
    add('Elétricos', 'RHODES SINO', 'Dyno, sino na frente', T.RHODES, 2, FX.CHORUS, rh(3, 54, 104, 88, 72, 64, 64));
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
    add('Elétricos', 'DX BALADA', 'FM macio e longo', T.FM, 1, FX.CHORUS, dxep('BALADA', { tn: 42, tc: 14, td: 46, m: 66, mk: 2, dt: 5, dc: 15, fb: 2 }));
    add('Elétricos', 'DX CRISTAL', 'FM de vidro, agudo', T.FM, 1, FX.CHORUS, dxep('CRISTAL', { tn: 62, tc: 21, td: 38, m: 62, dt: 6, dc: 19, fb: 1 }));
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
    add('Synth: pads', 'PAD LOW', 'Pad lento e escuro', T.STRINGS, 3, FX.CHORUS, f32(0.22, 0.45, 1.5, -0.7));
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
      {
        const d = b64(f.b64);
        if (f.cat === 'Synth: pads' && !RODA_VIB.includes(limpa(f.name))) d[13] |= 8;   /* a roda de modulacao abre o filtro (fmini.c, FT_MWF) */
        add(f.cat, limpa(f.name), 'FMini-1' + (f.mono ? ', monofônico' : ''), T.SYNTH, 1, f.coro ? FX.CHORUS : FX.NONE, d);
      }
    return L;
  }
  /* o banco de fabrica, montado pelo William (beta 9): 8 no banco 1 e 4 no banco 2; os pads 13 a 16 levam os drum pads (samples_padrao.js) */
  const PADRAO_SMK = ['PNO COMPACT', 'DX PIANO', 'PAD LOW', 'CRISTAL', 'GOSPEL', 'FULL ORGAN', 'MINI BASS', 'MINI LEAD', 'DX FULLTINES', 'PULSAR', 'BRASS SWELL', 'FLAUTA'];
  const PADRAO = PADRAO_SMK;   /* no MKE-P37 tambem */

  const api = { MAX_CTL, T_SPAD, SPAD0, NSPAD, NSAMP, padFw, padJunta, SPAD, padSample, padAjusta, padLe, padPcm, padOk, T, FX, TIPO, fmFabrica, BANK_MAX, BANK_MAX_MKE, BANK_MAX_FM1, fmVoice, syxParse, limpa, adpcm, pcm16, bloco8, makeZone, sampleBlob, audioToTimbre, comRelease, resample, passaBaixa, sf2Parse, sf2Zones, sf2Cuida, sf2Convert, buildBank, sizeOf, MOTOR, motorOf, ctlPadrao, CORES, hexBytes,
    library, PADRAO, PADRAO_SMK, organ, f32 };
  root.Banco = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
