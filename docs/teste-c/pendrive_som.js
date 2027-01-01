/* SPDX-License-Identifier: GPL-3.0-only */
/* Stage 37: faz os timbres que tocam do pendrive (.s37). O formato esta em app/dsp/palco.h do firmware; o som vai no CSP1 da
 * fm1-base (MPL-2.0, https://github.com/charlesvestal/fm1-base, lib/cards/dd4enc.c): 4 bits por amostra, 896 amostras em cada
 * bloco de 512 bytes. O que tem muito agudo ou chiado (slap, cravo, metais) vai em 6 bits (640 por bloco) ou em 8 (480): em 4
 * bits o erro da conta vira um chiado que se ouve. Tudo no navegador (ou no Node): nenhum arquivo sai do computador. */
(function (root) {
  'use strict';
  const B = root.Banco || (typeof require !== 'undefined' ? require('./banco.js') : null);
  const FPS = 896, ZMAX = 36, STEP = new Int32Array(64);
  for (let k = 0; k < 64; k++) STEP[k] = [256, 304, 362, 431][k & 3] << (k >> 2);
  const c16 = (v) => (v > 32767 ? 32767 : v < -32768 ? -32768 : v);

  /* Int16Array -> blocos de 512 bytes (o mesmo resultado do dd4enc.c, byte a byte) */
  function csp1(x) {
    const nb = Math.ceil(x.length / FPS), out = new Uint8Array(nb * 512), v = new Int32Array(32), q = new Int8Array(32), bq = new Int8Array(32), PERTO = [0, -1, 1, -2, -3];
    let h0, h1, h2, t0 = 0, t1 = 0, t2 = 0;
    const uni = [];
    const tenta = (i0, pr, k, lim) => {
      const st = STEP[k], half = st >> 1;
      let s1 = h0, s2 = h1, s3 = h2, err = 0;
      for (let i = i0; i < 32; i++) {
        let p = pr === 0 ? s1 : pr === 1 ? 2 * s1 - s2 : 3 * (s1 - s2) + s3;
        p = p > 32767 ? 32767 : p < -32768 ? -32768 : p;
        const d = v[i] - p;
        let c = Math.floor(((d < 0 ? -d : d) * 256 + half) / st);
        if (d < 0) c = c > 8 ? -8 : -c; else if (c > 7) c = 7;
        let y = p + ((c * st) >> 8);
        y = y > 32767 ? 32767 : y < -32768 ? -32768 : y;
        let e = v[i] - y;
        e = e < -2047 ? -2047 : e > 2047 ? 2047 : e;
        err += e * e;
        if (err >= lim) return err;
        q[i] = c;
        s3 = s2; s2 = s1; s1 = y;
      }
      t0 = s1; t1 = s2; t2 = s3;
      return err;
    };
    for (let u = 0; u < nb * 7; u++) {
      const o = Math.floor(u / 7) * 512 + (u % 7) * 73, x0 = u * 128, em = (i) => (i < x.length ? x[i] : 0);
      for (let i = 0; i < 3; i++) { const s = em(x0 + i); out[o + 2 * i] = s & 255; out[o + 2 * i + 1] = (s >> 8) & 255; }
      h0 = em(x0 + 2); h1 = em(x0 + 1); h2 = em(x0);
      let eu = 0, tu = 0;
      for (let i = 0; i < 128; i++) tu += em(x0 + i) * em(x0 + i);
      for (let b = 0; b < 4; b++) {
        const i0 = b ? 0 : 3;
        let best = 4294967295, bk = 0, bp = 0, b0 = h0, b1 = h1, b2 = h2;
        for (let i = 0; i < 32; i++) { v[i] = em(x0 + b * 32 + i); bq[i] = 0; }
        for (let pr = 0; pr < 3; pr++) {
          let mx = 0, s1 = h0, s2 = h1, s3 = h2;
          for (let i = i0; i < 32; i++) {
            const d = v[i] - c16(pr === 0 ? s1 : pr === 1 ? 2 * s1 - s2 : 3 * (s1 - s2) + s3), a = d < 0 ? -d : d;
            if (a > mx) mx = a;
            s3 = s2; s2 = s1; s1 = v[i];
          }
          let k0 = 0;
          while (k0 < 63 && STEP[k0] * 15 < mx * 512) k0++;
          for (let t = 0; t < 5; t++) {
            const k = k0 + PERTO[t];
            if (k < 0 || k > 63) continue;
            const e = tenta(i0, pr, k, best);
            if (e < best) { best = e; bk = k; bp = pr; b0 = t0; b1 = t1; b2 = t2; for (let i = i0; i < 32; i++) bq[i] = q[i]; }
          }
        }
        out[o + 6 + b] = bk | bp << 6;
        eu += best;
        for (let i = i0; i < 32; i++) {
          const n = b ? 29 + 32 * (b - 1) + i : i - 3;
          out[o + 10 + (n >> 1)] |= n & 1 ? bq[i] & 15 : (bq[i] & 15) << 4;
        }
        h0 = b0; h1 = b1; h2 = b2;
      }
      if (tu > 128 * 900) uni.push(10 * Math.log10(tu / Math.max(1, eu)));
    }
    /* o som acima do erro, em dB: o trecho que fica pior que tres quartos dos outros */
    uni.sort((a, b) => a - b);
    csp1.snr = uni.length ? uni[uni.length >> 2] : 99;
    return out;
  }

  /* o mesmo em 8 ou 6 bits: 15 ou 20 grupos de 32 amostras por bloco, cada um com 1 byte (passo e previsao: 0 nenhuma, 1 a ultima, 2 a
   * reta, 3 a curva) e 32 codigos; cada bloco comeca do zero */
  const PORB = { 4: 896, 6: 640, 8: 480 }, FMT = { 4: 3, 8: 4, 6: 5 };
  function fino(x, bits) {
    const FB = PORB[bits], NG = FB / 32, TG = 1 + 4 * bits, QM = 1 << (bits - 1), nb = Math.ceil(x.length / FB), out = new Uint8Array(nb * 512), y = new Int32Array(32), q = new Int32Array(32), my = new Int32Array(32), mq = new Int32Array(32);
    for (let u = 0; u < nb; u++) {
      let s1 = 0, s2 = 0, s3 = 0;
      for (let b = 0; b < NG; b++) {
        const j = u * FB + b * 32, em = (i) => (j + i < x.length ? x[j + i] : 0), pv = (pr, a, c, d) => c16(pr === 0 ? 0 : pr === 1 ? a : pr === 2 ? 2 * a - c : 3 * (a - c) + d);
        let melhor = Infinity, hd = 0;
        for (let pr = 0; pr < 4; pr++) {
          let a = s1, c = s2, d = s3, mx = 0, k0 = 0;
          for (let i = 0; i < 32; i++) { const v = em(i); mx = Math.max(mx, Math.abs(v - pv(pr, a, c, d))); d = c; c = a; a = v; }
          while (k0 < 63 && STEP[k0] * (QM - 2) < mx * 256) k0++;
          for (let k = k0; k < Math.min(64, k0 + 2); k++) {
            let e = 0;
            a = s1; c = s2; d = s3;
            for (let i = 0; i < 32; i++) {
              const v = em(i), p = pv(pr, a, c, d);
              const n = Math.max(-QM, Math.min(QM - 1, Math.round((v - p) * 256 / STEP[k]))), r = c16(p + ((n * STEP[k]) >> 8));
              e += (v - r) * (v - r); q[i] = n; y[i] = r; d = c; c = a; a = r;
            }
            if (e < melhor) { melhor = e; hd = k | pr << 6; my.set(y); mq.set(q); }
          }
        }
        const o = u * 512 + b * TG;
        out[o] = hd;
        if (bits === 8) for (let i = 0; i < 32; i++) out[o + 1 + i] = mq[i];
        else for (let i = 0; i < 8; i++) {   /* 4 codigos de 6 bits em 3 bytes */
          const c = mq[i * 4] & 63 | (mq[i * 4 + 1] & 63) << 6 | (mq[i * 4 + 2] & 63) << 12 | (mq[i * 4 + 3] & 63) << 18;
          out[o + 1 + i * 3] = c; out[o + 2 + i * 3] = c >> 8; out[o + 3 + i * 3] = c >> 16;
        }
        s1 = my[31]; s2 = my[30]; s3 = my[29];
      }
    }
    return out;
  }

  /* muda a taxa (r = saida / entrada), com o filtro numa tabela: as gravacoes sao longas */
  function reamostra(x, r, n) {
    const fc = Math.min(1, r) * 0.95, W = Math.ceil(16 / Math.min(1, r)), F = 2048, T = new Float32Array((F + 1) * 2 * W), out = new Float32Array(n);
    for (let f = 0; f <= F; f++) {
      let s = 0;
      for (let i = 0; i < 2 * W; i++) {
        const d = f / F - (i - W + 1), u = d * fc, w = d / W;
        s += T[f * 2 * W + i] = Math.abs(w) >= 1 ? 0 : (Math.abs(u) < 1e-9 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u)) * (0.5 + 0.5 * Math.cos(Math.PI * w));
      }
      for (let i = 0; i < 2 * W; i++) T[f * 2 * W + i] /= s;
    }
    for (let j = 0; j < n; j++) {
      const t = j / r, i0 = Math.floor(t), f = Math.round((t - i0) * F) * 2 * W, a = i0 - W + 1;
      let s = 0;
      for (let i = 0; i < 2 * W; i++) { const k = a + i; if (k >= 0 && k < x.length) s += x[k] * T[f + i]; }
      out[j] = s;
    }
    return out;
  }
  const energia = (x) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return s / Math.max(1, x.length); };

  /* uma gravacao pronta: { pcm Float32, sr, root, cents, ls, le (loop; le <= ls: sem), gain, seg (o maximo, em segundos) } */
  function gravacao(s) {
    if (!s.bits) { const g = gravacao({ ...s, bits: 4 }); return g.snr >= (s.duas ? 37 : 42) ? g : gravacao({ ...s, bits: g.snr >= (s.duas ? 22 : 30) ? 6 : 8 }); }   /* (duas camadas leem o dobro: 6 bits ja dao 34 dB) */
    const FPS = PORB[s.bits], MIN = Math.ceil(7168 / FPS);
    let pcm = s.pcm, sr = s.sr, ls = s.ls || 0, le = s.le || 0;
    const semi = Math.round((s.cents || 0) / 100), root = Math.max(0, Math.min(127, s.root - semi)), cents = (s.cents || 0) - (s.root - root) * 100;   /* a afinacao em semitons vai para a nota */
    const loop = ls >= 0 && le > ls + 4 && le <= pcm.length;
    if (loop) pcm = pcm.subarray(0, le);
    /* 32 kHz (ate 15 kHz de som) gasta um quarto menos do pendrive do que 44100; 22050 quando nao ha nada em cima */
    if (!loop) pcm = pcm.subarray(0, Math.min(pcm.length, Math.floor((s.seg || 15) * sr)));
    /* o loop vai repetido (7168 amostras ou mais: o teclado nao fica relendo o mesmo pedaco) e ocupa blocos inteiros, do comeco ao fim: um
     * bloco usado pela metade gasta uma leitura do pendrive por quase nada de som. A taxa muda um pouco para a conta fechar. */
    const muda = (alvo) => {
      if (!loop) return { r: alvo / sr, x: reamostra(pcm, alvo / sr, Math.floor(pcm.length * alvo / sr)) };
      const L = le - ls;
      let vezes = Math.max(1, Math.ceil(FPS * MIN / (L * alvo / sr))), bl = Math.max(1, Math.round(L * vezes * alvo / sr / FPS)), dif = 0.15;
      for (const b of [4, 2, 1]) {           /* um loop curto em 1, 2 ou 4 blocos fica na memoria do teclado: para de ler o pendrive (pent.c) */
        const v = Math.round(b * FPS / (L * alvo / sr)), d = v ? Math.abs(b * FPS / (L * v) / (alvo / sr) - 1) : 1;
        if (d < dif) { dif = d; vezes = v; bl = b; }
      }
      const r = bl * FPS / (L * vezes);
      const a = Math.ceil((ls * r + 17) / FPS) * FPS, n = a + bl * FPS, cru = new Float32Array(Math.ceil((n + 20) / r) + 20);
      cru.set(pcm.subarray(0, le));
      for (let i = le; i < cru.length; i++) cru[i] = pcm[ls + (i - ls) % L];
      return { r, x: reamostra(cru, r, n), ls: a, le: n };
    };
    /* toca: quantos semitons acima da nota original esta a tecla mais grave que a usa. Muito acima, a taxa alta so gasta leitura */
    const teto = 44100 / Math.pow(2, Math.max(0, (s.toca || 0) + semi) / 12), en = energia(pcm);
    let m = null;
    if (sr > 23000 || sr > teto * 1.05) {
      m = muda(Math.min(22050, teto));
      if (teto > 22050 && 1 - energia(m.x) / Math.max(1e-12, en) > 1e-6) {
        const y = reamostra(pcm, 22050 / sr, Math.floor(pcm.length * 22050 / sr));   /* sem as repeticoes do loop, que mudam a conta */
        m = 1 - energia(y) / Math.max(1e-12, en) > 1e-6 ? (sr > 33000 ? muda(32000) : null) : m;
      }
    }
    if (!m && loop) m = muda(sr);
    if (m) { pcm = m.x; sr *= m.r; ls = m.ls; le = m.le; }
    let len, lp = 0xFFFFFFFF, x;
    if (loop) {
      len = le; lp = ls; x = pcm;
    } else {
      let pk = 0;
      len = pcm.length;
      for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(pcm[i]));
      let fim = len;
      while (fim > 1000 && Math.abs(pcm[fim - 1]) < pk * 0.0005) fim--;   /* o silencio do fim */
      const X = Math.min(fim >> 1, Math.round(sr * (s.pcm.length > (s.seg || 15) * s.sr && fim === len ? 0.6 : 0.02)));
      len = fim;
      x = Float32Array.from(pcm.subarray(0, len));
      for (let i = 0; i < X; i++) x[len - 1 - i] *= i / X;
    }
    let pk = 1e-6;
    for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(x[i]));
    const w = new Int16Array(len), g = 0.92 / pk * 32767;
    for (let i = 0; i < len; i++) w[i] = Math.round(x[i] * g);
    const n6 = Math.min(len, Math.round(sr * 0.6)), rms = Math.sqrt(energia(x.subarray(0, n6)) * (loop ? 1 : n6 / (sr * 0.6))) * 0.92 / pk;   /* o volume do comeco */
    const som = s.bits > 4 ? fino(w, s.bits) : csp1(w);
    return { bits: s.bits, snr: s.bits > 4 ? 99 : csp1.snr, root, len, loop: lp, rate: sr * Math.pow(2, cents / 1200), gain: pk / 0.92 * (s.gain === undefined ? 1 : s.gain), rms, som };
  }

  /* zonas: [{ g (gravacao), lo, hi, vlo, vhi, decay, hold, x (vibrato e filtro, como no banco.js) }] -> o arquivo */
  function arquivo(nome, sub, zonas, o) {
    const nz = zonas.length, bt = 1, tab = Math.ceil((32 + nz * 48) / 512), gmax = Math.max(1e-9, ...zonas.map((z) => z.g.gain));
    /* a gravacao vai no volume maximo; ganho: quanto falta para um toque medio soar como os timbres do banco */
    const p60 = Math.min(...zonas.map((z) => Math.abs((z.lo + z.hi) / 2 - 60) + (z.vhi < 100 || z.vlo > 100 ? 999 : 0)));
    const forte = Math.sqrt(zonas.filter((z) => Math.abs((z.lo + z.hi) / 2 - 60) + (z.vhi < 100 || z.vlo > 100 ? 999 : 0) === p60).reduce((a, z) => a + (z.g.rms * z.g.gain / gmax) ** 2, 0));
    const ganho = o.ganho || Math.max(1, Math.min(4, 0.41 / Math.max(forte, 1e-3)));
    let total = bt + tab;
    const onde = new Map();
    for (const z of zonas) if (!onde.has(z.g)) { onde.set(z.g, total); total += z.g.som.length / 512; }
    const b = new Uint8Array(total * 512), v = new DataView(b.buffer), txt = (p, s, n) => { for (let i = 0; i < Math.min(s.length, n - 1); i++) b[p + i] = s.charCodeAt(i) & 255; };
    txt(0, 'S37P', 5); b[4] = zonas.some((z) => z.g.bits > 4) ? 2 : 1;   /* 2: tem gravacao de 6 ou 8 bits */
    v.setUint16(5, nz, true); b[7] = o.camadas || 1; v.setUint32(8, bt, true); v.setUint32(12, total, true);
    txt(16, B.limpa(nome), 12); txt(28, sub, 24);
    b[52] = B.T.SAMPLE; b[53] = o.icon === undefined ? 5 : o.icon; b[54] = 0; b[55] = o.cor || 0;
    const t = bt * 512;
    v.setUint32(t, nz, true); v.setFloat32(t + 4, o.attack, true); v.setFloat32(t + 8, o.release, true); v.setFloat32(t + 12, o.velsens, true);
    v.setFloat32(t + 16, 0, true); v.setFloat32(t + 20, o.floor || 0, true); v.setUint32(t + 24, 48, true);
    zonas.forEach((z, i) => {
      const p = t + 32 + i * 48, x = z.x || { vib: [0, 0, 0], fc: 0, fenv: 0, fatk: 0, fdec: 0, fsus: 100, q: 0 };
      b[p] = z.g.root; b[p + 1] = z.hi; b[p + 2] = FMT[z.g.bits];
      v.setUint32(p + 4, onde.get(z.g), true); v.setUint32(p + 8, z.g.len, true); v.setUint32(p + 12, z.g.loop, true);
      v.setFloat32(p + 16, z.g.rate, true); v.setFloat32(p + 20, z.g.gain / gmax * ganho, true); v.setFloat32(p + 24, z.decay || 0, true); v.setFloat32(p + 28, z.hold || 0, true);
      b[p + 32] = z.lo; b[p + 33] = x.vib[0]; b[p + 34] = x.vib[1]; b[p + 35] = x.vib[2];
      v.setUint16(p + 36, x.fc, true); v.setInt16(p + 38, x.fenv, true); b[p + 40] = x.fatk; b[p + 41] = x.fdec; b[p + 42] = x.fsus; b[p + 43] = x.q;
      b[p + 44] = z.vlo; b[p + 45] = z.vhi;
    });
    for (const [g, p] of onde) b.set(g.som, p * 512);
    return b;
  }

  /* quais gravacoes usar: de cada forca, ate K, bem espalhadas. zs: { key, vel, root, ... } -> [{ z, lo, hi, vlo, vhi }] */
  function escolhe(zs, zmax, camMax) {
    const em = (z, k, v) => z.key[0] <= k && k <= z.key[1] && z.vel[0] <= v && v <= z.vel[1];
    const lo = Math.max(21, Math.min(...zs.map((z) => z.key[0]))), hi = Math.min(108, Math.max(...zs.map((z) => z.key[1])));
    const meio = Math.round((lo + hi) / 2), forcas = [...new Set(zs.filter((z) => z.key[0] <= meio && meio <= z.key[1]).map((z) => z.vel.join()))].map((s) => s.split(',').map(Number)).sort((a, b) => a[0] - b[0]);
    /* camadas de forca que nao se sobrepoem; ate 2 (3 so se o timbre tem poucas notas) */
    let faixas = [];
    for (const f of forcas) if (!faixas.length || f[0] > faixas[faixas.length - 1][1]) faixas.push(f.slice());
    if (!faixas.length) faixas = [[0, 127]];
    const teclas = new Set(zs.map((z) => z.key.join())).size, nf = Math.min(faixas.length, teclas * 3 <= zmax ? 3 : 2);
    if (faixas.length > nf) faixas = nf === 1 ? [faixas[faixas.length - 1]] : Array.from({ length: nf }, (_, i) => faixas[Math.round((i + (nf === 2 ? 0.7 : 0.5)) * (faixas.length - 1) / (nf - (nf === 2 ? 0.3 : 0)))] || faixas[faixas.length - 1]);
    faixas = faixas.filter((f, i) => i === 0 || f[0] !== faixas[i - 1][0]);
    const out = [];
    let cam = 1;
    faixas.forEach((f, fi) => {
      const vm = Math.round((f[0] + f[1]) / 2), vlo = fi ? faixas[fi - 1][1] + 1 : 0, vhi = fi + 1 < faixas.length ? f[1] : 127, vaga = Math.floor(zmax / faixas.length);
      /* trechos de teclas com as mesmas gravacoes (as camadas do SF2 podem dividir o teclado em lugares diferentes) */
      const tr = [];
      for (let k = lo; k <= hi; k++) {
        const zz = zs.filter((z) => em(z, k, vm)).slice(0, camMax), u = tr[tr.length - 1];
        if (!zz.length) continue;
        if (u && u.hi === k - 1 && u.zz.length === zz.length && u.zz.every((z, i) => z === zz[i])) u.hi = k; else tr.push({ lo: k, hi: k, zz });
      }
      if (!tr.length) return;
      const duas = tr.filter((t) => t.zz.length > 1).length, cabe = tr.reduce((a, t) => a + t.zz.length, 0) <= vaga, com2 = cabe || duas * 2 > tr.length;
      const K = cabe ? tr.length : Math.max(1, Math.min(tr.length, Math.floor(vaga / (com2 ? 2 : 1)))), pick = [];
      for (let k = 0; k < K; k++) {
        const alvo = lo + (hi - lo) * (k + 0.5) / K;
        let b = null;
        for (const t of tr) {
          const dist = Math.abs(Math.max(t.lo, Math.min(t.hi, alvo)) - alvo) + Math.abs(t.zz[0].root - alvo) * 0.01;
          if (!pick.includes(t) && (!b || dist < b.dist)) b = { t, dist };
        }
        pick.push(b.t);
      }
      pick.sort((a, b) => a.lo - b.lo);
      let de = 0;
      pick.forEach((t, i) => {
        const ate = i + 1 < pick.length ? Math.floor((t.hi + pick[i + 1].lo) / 2) : 127;
        const h = i + 1 < pick.length && pick[i + 1].lo === t.hi + 1 ? t.hi : ate;
        for (const z of com2 ? t.zz : t.zz.slice(0, 1)) out.push({ z, lo: de, hi: h, vlo, vhi });
        if (com2 && t.zz.length > 1) cam = 2;
        de = h + 1;
      });
    });
    /* uma gravacao tocada mais de uma oitava acima ganha uma copia de taxa menor para essas teclas: ler do pendrive na taxa cheia nao da tempo */
    for (let i = 0; i < out.length && out.length < zmax; i++) {
      const a = out[i], oit = Math.max(0, Math.floor((a.lo - a.z.root) / 12)), corte = a.z.root + (oit + 1) * 12;
      if (corte > a.lo && corte <= Math.min(a.hi, 108)) { out.splice(i + 1, 0, { ...a, lo: corte }); a.hi = corte - 1; }
    }
    return { zonas: out, camadas: cam };
  }

  async function sf2(sf, pi, o, anda) {
    o = o || {};
    const todas = B.sf2Zones(sf, pi).filter((z) => z.key[0] <= z.key[1] && z.vel[0] <= z.vel[1] && !z.fixed);
    let zs = todas;
    if (!zs.length) throw new Error('este timbre do SF2 não tem amostras que eu consiga usar');
    /* estereo: fica um lado so (o som sai igual dos dois), com o volume dos dois: sf2Cuida */
    zs = zs.filter((z) => z.sh.type !== 2 || !zs.some((y) => y !== z && y.sh.type === 4 && y.key.join() === z.key.join() && y.vel.join() === z.vel.join()));
    const e = escolhe(zs, o.zmax || ZMAX, 2), feitas = new Map(), zonas = [], u8 = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));
    let piso = 0;
    for (let i = 0; i < e.zonas.length; i++) {
      const { z: crua, lo, hi, vlo, vhi } = e.zonas[i], z = B.sf2Cuida(sf, crua, todas), lp = (z.mode & 1) && z.le > z.ls + 4, vivo = z.fenv !== 0 && z.fc < 13400, toca = Math.max(0, Math.floor((lo - z.root) / 12)) * 12, ch = [z.start, z.end, z.root, z.cents, z.fc, z.att, toca].join();
      let g = feitas.get(ch);
      if (!g) {
        const n = z.end - z.start, sr = z.sh.sr || 44100, antes = lp && z.ls < 0 && z.start + z.ls >= 0;   /* antes: o loop comeca antes da gravacao: toca ate o fim dele e so entao entra nele */
        const L = z.le - z.ls, pcm = new Float32Array(antes ? z.le + L : n), ls = antes ? z.le : z.ls, le = antes ? z.le + L : z.le;
        for (let k = 0; k < pcm.length; k++) pcm[k] = sf.smpl[z.start + (antes && k >= z.le ? k - L : k)] / 32768;
        if (!vivo && z.fc < 13000) B.passaBaixa(pcm, sr, 8.176 * Math.pow(2, z.fc / 1200));
        g = gravacao({ pcm, sr, root: Math.max(0, Math.min(127, z.root)), cents: z.cents, ls: lp ? ls : 0, le: lp ? le : 0, seg: o.seg, toca, duas: e.camadas > 1, gain: Math.pow(10, -Math.min(z.att, 600) * 0.4 / 200) * (z.g || 1) });
        feitas.set(ch, g);
      }
      const r = { g, lo, hi, vlo, vhi, x: { vib: z.vib ? [u8(Math.abs(z.vib[0]), 0, 100), u8(8.176 * Math.pow(2, z.vib[1] / 1200) * 10, 5, 255), u8(Math.pow(2, z.vib[2] / 1200) / 0.02, 0, 255)] : [0, 0, 0],
        fc: vivo ? u8(z.fc, 1500, 13500) : 0, fenv: vivo ? u8(z.fenv, -12000, 12000) : 0, fatk: u8((z.matk + 12000) / 100, 0, 255), fdec: u8((z.mdec + 12000) / 100, 0, 255),
        fsus: u8(100 - Math.max(0, Math.min(1000, z.msus)) / 10, 0, 100), q: u8(Math.max(0, z.q) / 10, 0, 30) } };
      if (z.sus > 60 && z.decay > -11000) {   /* o SF2 manda o som morrer: o teclado faz a queda */
        r.decay = 11.5 / Math.max(Math.pow(2, z.decay / 1200), 0.05);
        r.hold = Math.min(2, Math.pow(2, z.hold / 1200)) + 0.02;
        piso = Math.max(piso, Math.pow(10, -Math.min(z.sus, 1000) / 200));
      }
      zonas.push(r);
      if (anda) await anda((i + 1) / e.zonas.length);
    }
    const tc = (v, a, b) => Math.max(a, Math.min(b, Math.pow(2, v / 1200))), z0 = e.zonas[0].z, nome = o.nome || sf.phdr[pi].name;
    return { nome: B.limpa(nome), zonas: zonas.length, camadas: e.camadas,
      dados: arquivo(nome, ('SF2: ' + sf.phdr[pi].name).slice(0, 23), zonas, { camadas: e.camadas, attack: tc(z0.attack, 0.001, 2), release: tc(z0.release, 0.3, 20) / 9, velsens: 0.7, floor: piso }) };
  }
  const api = { csp1, fino, reamostra, gravacao, arquivo, escolhe, sf2, ZMAX };
  root.PendriveSom = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
