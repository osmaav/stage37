/* SPDX-License-Identifier: GPL-3.0-only */
/* O motor do firmware PALCO no navegador: o mesmo codigo do teclado, compilado para WebAssembly. */
(function () {
  'use strict';
  const bytes = () => Uint8Array.from(atob(window.PALCO_WASM_B64), (c) => c.charCodeAt(0));
  const WORKLET = `
class Palco extends AudioWorkletProcessor {
  constructor(o) {
    super();
    this.x = new WebAssembly.Instance(new WebAssembly.Module(o.processorOptions.wasm), {}).exports;
    this.x.w_init();
    this.q = []; this.t = 0; this.n = 0;
    this.port.onmessage = (e) => this.msg(e.data);
  }
  run(m) {
    const x = this.x;
    switch (m[0]) {
      case 'on': x.w_on(m[1], m[2]); break;
      case 'off': x.w_off(m[1]); break;
      case 'part': x.w_part(m[1], m[2]); break;
      case 'oct': x.w_oct(m[1], m[2]); break;
      case 'level': x.w_level(m[1], m[2]); break;
      case 'tone': x.w_tone(m[1], m[2]); break;
      case 'fx': x.w_fx(m[1], m[2]); break;
      case 'reverb': x.w_reverb(m[1]); break;
      case 'release': x.w_release(m[1]); break;
      case 'reverb2': x.w_reverb2(m[1], m[2]); break;
      case 'leslie': x.w_leslie(m[1]); break;
      case 'eq': x.w_eq(m[1], m[2]); break;
      case 'mod': x.w_mod(m[1]); break;
      case 'bend': x.w_bend(m[1]); break;
      case 'sus': x.w_sus(m[1]); break;
      case 'alloff': x.w_alloff(); break;
      case 'pad': x.w_pad(m[1], m[2]); break;
      case 'padup': x.w_padup(m[1]); break;
      case 'padoff': x.w_padoff(m[1]); break;
    }
  }
  msg(d) {
    if (d.bank) {
      new Uint8Array(this.x.memory.buffer, this.x.w_bank(), d.bank.byteLength).set(new Uint8Array(d.bank));
      this.q = [];
      this.port.postMessage({ loaded: this.x.w_load() });
      for (const m of d.then || []) this.run(m);
    } else if (d.seq) {
      this.q = d.seq.map((e) => [this.t + e[0] * sampleRate / 1000, e.slice(1)]).sort((a, b) => a[0] - b[0]);
    } else this.run(d);
  }
  process(_, outs) {
    const o = outs[0], x = this.x;
    while (this.q.length && this.q[0][0] <= this.t) this.run(this.q.shift()[1]);
    x.w_render();
    o[0].set(new Float32Array(x.memory.buffer, x.w_out(0), 128));
    if (o[1]) o[1].set(new Float32Array(x.memory.buffer, x.w_out(1), 128));
    this.t += 128;
    if (++this.n % 24 === 0) this.port.postMessage({ meter: [x.w_meter(0), x.w_meter(1)], voices: x.w_voices() });
    return true;
  }
}
registerProcessor('palco', Palco);`;

  const Motor = {
    ctx: null, node: null, onmeter: null,
    async start() {
      if (this.ctx) { await this.ctx.resume(); return; }
      this.ctx = new AudioContext({ sampleRate: 44100, latencyHint: 'interactive' });
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
      await this.ctx.audioWorklet.addModule(url);
      this.node = new AudioWorkletNode(this.ctx, 'palco', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { wasm: bytes() } });
      this.node.port.onmessage = (e) => { if (e.data.meter && this.onmeter) this.onmeter(e.data); };
      this.node.connect(this.ctx.destination);
    },
    send(...m) { if (this.node) this.node.port.postMessage(m); },
    bank(buf, then) { if (this.node) this.node.port.postMessage({ bank: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), then }); },
    seq(ev) { if (this.node) this.node.port.postMessage({ seq: ev }); },
    /* sem placa de som: toca uma lista de eventos [ms, comando, a, b] e devolve o audio (para conferir e exportar) */
    offline(buf, ev, seconds) {
      const x = new WebAssembly.Instance(new WebAssembly.Module(bytes()), {}).exports, n = Math.ceil(seconds * 44100 / 128);
      const L = new Float32Array(n * 128), R = new Float32Array(n * 128);
      x.w_init();
      new Uint8Array(x.memory.buffer, x.w_bank(), buf.length).set(buf);
      if (x.w_load()) throw new Error('banco recusado pelo motor');
      const q = ev.slice().sort((a, b) => a[0] - b[0]);
      for (let b = 0, t = 0; b < n; b++, t += 128) {
        while (q.length && q[0][0] * 44.1 <= t) {
          const m = q.shift();
          ({ on: () => x.w_on(m[2], m[3]), off: () => x.w_off(m[2]), part: () => x.w_part(m[2], m[3]), level: () => x.w_level(m[2], m[3]), sus: () => x.w_sus(m[2]),
            reverb: () => x.w_reverb(m[2]), reverb2: () => x.w_reverb2(m[2], m[3]), release: () => x.w_release(m[2]), fx: () => x.w_fx(m[2], m[3]), tone: () => x.w_tone(m[2], m[3]), leslie: () => x.w_leslie(m[2]) })[m[1]]();
        }
        x.w_render();
        L.set(new Float32Array(x.memory.buffer, x.w_out(0), 128), t);
        R.set(new Float32Array(x.memory.buffer, x.w_out(1), 128), t);
      }
      return [L, R];
    },
  };
  window.Motor = Motor;
})();
