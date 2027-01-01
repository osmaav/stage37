// SPDX-License-Identifier: GPL-3.0-only
/* Stage 37: a busca do assistente. A pessoa escreve a duvida e o site procura nas respostas que ja existem: os passos do
 * guia.js e os quadros e tabelas da pagina. Nao e uma IA e nada sai do navegador. Procura no idioma que estiver na tela. */
(function () {
  'use strict';
  const limpa = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const PARA = new Set(('a o as os um uma uns umas de do da dos das no na nos nas em e ou que se ao aos pra para pro pros por pelo pela com sem mas mais muito ja la ai aqui ' +
    'eu vc voce me meu minha meus minhas seu sua seus ele ela eles isso isto esse essa este esta estou ta to tou ser sao era foi vai vou tem ter tenho ha faz faco fazer fazendo consigo consegue conseguir ' +
    'quero queria querer posso pode poder preciso precisa como onde quando qual quais quanto quantos porque pq oque oq q n nao sim oi ola bom dia boa tarde noite favor gente alguem sabe saber ajuda ajudar duvida ' +
    'velho mano cara po la dentro fora hoje ontem william obrigado achei ficou fica ficar ficando esta estava depois antes agora so tipo coisa jeito deu dar da stage 37 stage37 smk smk37 fm1 fm teclado aparelho ' +
    'the an of to in on at is it its i my you your do does did how what where when which why can cant could want need with for from and or not no dont doesnt isnt am are be this that there please help hi hello get make use using keyboard turn up down much').split(' '));
  /* palavras que querem dizer a mesma coisa: a primeira e a que vale */
  const IGUAIS = ['bluetooth bt blutufe blutuf blutu blutooth wireless', 'pendrive pendraive pendriver pen drive flash usbstick', 'instalar instalacao instala instalei instalando install installing installation',
    'atualizar atualizacao atualiza upgrade update updating', 'trocar trocam mudar muda mudam troca troco alterar substituir change swap replace', 'timbre timbres som sons sound sounds voz', 'salvar salva salvo guardar gravar guarda save store',
    'apagar tirar tiro tira remover excluir deletar remove delete erase', 'iphone ipad ios apple safari', 'android samsung motorola xiaomi', 'celular telefone smartphone phone tablet', 'computador pc notebook windows mac macbook laptop computer',
    'travar trava travou travado travando congelou congela freeze froze frozen stuck', 'parou para parar stop stopped', 'chiado ruido barulho estalo estalos estala estalando chiando picotando picota falhando noise crackle crackling hiss', 'semsom silencio muted silent silencioso',
    'volume altura alto loud louder diminuir aumentar abaixar quieter', 'pedal sustain footswitch', 'velocity sensibilidade dinamica sensitivity', 'layer camada camadas somar juntar misturar', 'memoria espaco tamanho memory space', 'caber cabe cabem coube couberam cabendo fit fits',
    'original fabrica factory', 'voltar volto restaurar desinstalar reverter uninstall restore revert', 'transpose transpor semitom tom tonalidade', 'cor cores luz led color colour light', 'musica musicas playback base bases backing song songs music mp3 wav',
    'aparece aparecer reconhece reconhecer acha achar encontra encontrar detecta detectar detect recognize find found', 'conectar conecta conectou conectando ligar liga ligado ligo connect connecting plug', 'arpejador arpejo arp arpeggiator', 'escala scale', 'testar teste testes test testing', 'equalizador equalizer eq grave medio agudo', 'risco seguro seguranca perigo safe risk', 'colocar coloco coloca colocando botar boto bota ponho poe put', 'usar uso usa usando', 'perder perco perde perdi lose', 'demora demorar tempo minutos long', 'baixar baixo baixa download downloads', 'falar falo contato suporte whatsapp zap telegram email contact support', 'bug defeito problema problemas issue', 'antiga antigas antigo antigos anterior anteriores velha older old previous', 'pdf manual apostila',
    'acorde acordes chord chords', 'pad pads', 'knob knobs nob nobs botao potenciometro', 'fader faders slider', 'reverb reverberacao', 'filtro cutoff brilho filter', 'orgao organ hammond', 'piano pianos', 'bateria drum drums drumpad drumpads batida',
    'preso presa presas prende prendendo prendeu hanging', 'gratis gratuito pagar preco custa custo pago free price cost', 'daw ableton reaper cubase logic fl', 'sf2 soundfont soundfonts', 'dx7 syx dx', 'oitava oitavas octave', 'canal canais channel channels'];
  const canon = {};
  IGUAIS.forEach((l) => { const p = l.split(' '); p.forEach((x) => { canon[x] = p[0]; }); });
  const raiz = (w) => (w.length > 4 ? w.replace(/(oes|aes)$/, 'ao').replace(/([aeiou])s$/, '$1') : w);
  const palavras = (s) => limpa(s).replace(/[’'´`]/g, ' ').replace(/pen[\s-]+drives?/g, 'pendrive').replace(/\bnao (liga|ligou|ligando|ta ligando|esta ligando|acende)( mais)?\s*$|\bnao (liga|ligou|acende) mais\b|tela( [a-z]+)? (preta|apagada|escura)|\b(wont|won t|doesnt|doesn t) (turn on|boot|power on)|\bbri(ck|c)(ou|ado|ed)?\b/g, ' naoliga ').replace(/(flash|usb|thumb) (drives?|sticks?)/g, 'pendrive').replace(/\b(sem|nao (sai|tem|toca|da|esta saindo|ta saindo)|cade|sumiu|perdeu|no|without)( nenhum| nada de| o| any)? (som|audio|sound)\b|\b(ficou|ta|esta|teclado|tudo) mudo\b|^mudo$|(som|audio) (nao sai|sumiu|parou)/g, ' semsom ').replace(/blue[\s-]+tooth/g, 'bluetooth').replace(/smk[\s-]*25/g, 'smk25').replace(/m[\s-]?v?[\s-]?flasher/g, 'mflasher').split(/[^a-z0-9]+/).filter(Boolean);
  const cada = (w) => canon[w] || canon[raiz(w)] || raiz(w);
  const chaves = (s) => palavras(s).filter((w) => !PARA.has(w)).map(cada);
  function erros(a, b, max) {   /* quantas letras trocadas entre as duas palavras (para de contar em max + 1) */
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let ant = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const lin = [i];
      for (let j = 1; j <= b.length; j++) lin[j] = Math.min(ant[j] + 1, lin[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      ant = lin;
    }
    return ant[b.length];
  }
  function parece(a, b) {
    if (a === b) return 1;
    if (/\d/.test(a) || /\d/.test(b)) return 0;
    const m = Math.min(a.length, b.length);
    if (m >= 4 && (a.startsWith(b) || b.startsWith(a))) return 0.8;
    return m >= 7 && a.slice(0, 6) === b.slice(0, 6) ? 0.65 : 0;
  }
  /* a palavra digitada errada vira a palavra conhecida mais proxima (blutoth -> bluetooth) */
  function conserta(w, vocab) {
    if (vocab.has(w) || w.length < 5 || /\d/.test(w)) return w;
    let melhor = w, d = w.length >= 8 ? 3 : 2;
    for (const x of [...Object.keys(canon), ...vocab]) if (x.length >= 5) { const e = erros(w, x, d - 1); if (e < d) { d = e; melhor = canon[x] || x; } }
    return melhor;
  }

  const txt = (e) => { const c = e.cloneNode(true); c.querySelectorAll('i, script, style, button, input, select').forEach((x) => { if (x.tagName !== 'I' || /^\d+$/.test(x.textContent.trim())) x.remove(); }); return c.textContent.replace(/\s+/g, ' ').trim(); };
  /* vale para este aparelho? (.sosmk e .sofm1 escondem o que e do outro) */
  const vale = (e) => { const fm = document.body.classList.contains('fm1'); return !e.closest(fm ? '.sosmk' : '.sofm1'); };
  const visivel = (e) => { const c = e.cloneNode(true), fm = document.body.classList.contains('fm1'); c.querySelectorAll(fm ? '.sosmk' : '.sofm1').forEach((x) => x.remove()); return txt(c); };
  /* numa frase comprida, estas palavras dizem sozinhas qual e o assunto */
  const SINAL = { espaco: ['caber'], presas: ['preso'], mudo: ['semsom'], naoliga: ['naoliga'], ms1: ['ms1'], chiado: ['chiado'], bt: ['bluetooth'], b3n: ['pendrive aparece', 'pendrive funciona'], iphone: ['iphone'], serve: ['smk25'], gratis: ['gratis'], risco: ['risco'], outroerro: ['instalar parou', 'instalar travar'], mkesem: ['bluetooth', 'pendrive'] };
  /* o que esta escrito na pagina: quadros, itens "Se algo der errado" e cada linha das tabelas */
  function daPagina() {
    const r = [];
    document.querySelectorAll('[data-aba]').forEach((sec) => {
      const aba = sec.dataset.aba;
      if (!/^(instalar|pendrive|manual|controlador|timbres|midisuite|versoes)$/.test(aba)) return;
      sec.querySelectorAll('.passo, details').forEach((q) => {
        if (!vale(q)) return;
        const h = q.querySelector('h3, summary'); if (!h) return;
        const tit = visivel(h.querySelector('.tit') || h), meu = (e) => e.closest('.passo, details') === q && vale(e);
        const ps = [...q.querySelectorAll('p, li')].filter((e) => meu(e) && !e.closest('table')).map(visivel).filter(Boolean);
        r.push({ t: tit, s: ps[0] || '', corpo: ps.join(' '), aba, el: q, peso: 0.95 });
        q.querySelectorAll('h4').forEach((h4) => {
          if (!meu(h4)) return;
          const c = []; let n = h4.nextElementSibling;
          while (n && n.tagName !== 'H4') { if (vale(n)) c.push(visivel(n)); n = n.nextElementSibling; }
          r.push({ t: visivel(h4), s: c.join(' '), corpo: c.join(' ') + ' ' + tit, aba, el: h4, peso: 1 });
        });
        q.querySelectorAll('tr').forEach((tr) => {
          if (!meu(tr) || tr.cells.length < 2) return;
          const a = visivel(tr.cells[0]), b = visivel(tr.cells[1]);
          r.push({ t: a, onde: tit, s: b, corpo: b + ' ' + tit, aba, el: tr, peso: 1 });
        });
      });
    });
    return r;
  }
  /* lista: as respostas do guia, { t, k (outras palavras que a pessoa usaria), vai (passo) }. Devolve ate 4, da melhor para a pior */
  function procura(pergunta, lista, semAba) {
    const docs = [...lista.map((d) => ({ ...d, s: '', corpo: d.k, peso: d.peso || 1.12, guia: 1 })), ...daPagina().filter((d) => !semAba || !semAba.test(d.aba + ' ' + (d.onde || d.t)))];
    const tr = window.STAGE37_IDIOMA;
    docs.forEach((d) => { const t = d.guia && tr && tr.get() === 'en' ? tr.tr(d.t) || d.t : d.t; d.T = new Set(chaves(t)); d.O = new Set(chaves(d.onde || '')); d.C = new Set(chaves(d.corpo)); d.frase = ' ' + palavras(t).map(cada).join(' ') + ' '; });
    const vocab = new Set(); docs.forEach((d) => { d.T.forEach((x) => vocab.add(x)); d.C.forEach((x) => vocab.add(x)); });
    const q = [...new Set(chaves(pergunta).map((w) => conserta(w, vocab)))].slice(0, 12);
    if (!q.length) return [];
    const nota = (w, S) => { let m = 0; for (const x of S) { const p = parece(w, x); if (p > m) { m = p; if (m === 1) break; } } return m; };
    const pares = q.slice(1).map((w, i) => ' ' + q[i] + ' ' + w + ' ').filter((p) => /\d/.test(p));   /* "knob 3", "pad 13" */
    const peso = q.map((w) => { let n = 0; docs.forEach((d) => { if (d.T.has(w) || d.C.has(w)) n++; }); return (Math.log(1 + docs.length / (1 + n)) + 0.3) * (/^\d+$/.test(w) ? 0.5 : 1); });
    const GERAL = new Set(['apagar', 'trocar', 'usar', 'colocar', 'escolher', 'botar', 'funciona', 'funcionar', 'tocar', 'mexer', 'ajustar']);   /* palavras que quase toda resposta tem */
    q.forEach((w, i) => { if (GERAL.has(w)) peso[i] *= 0.5; else if (!docs.some((d) => nota(w, d.T) || nota(w, d.C))) peso[i] *= 0.45; });
    const total = peso.reduce((a, b) => a + b, 0) * (q.length > 5 ? 0.6 : q.length > 4 ? 0.75 : 1);   /* quem escreve uma frase comprida poe palavras que nao ajudam */
    docs.forEach((d) => {
      let p = 0, achou = 0;
      q.forEach((w, i) => { const t = nota(w, d.T), c = d.guia ? nota(w, d.C) * 0.92 : nota(w, d.C) * 0.6, o = nota(w, d.O) * 0.75, m = Math.max(t, c, o); p += peso[i] * (m + (t && m ? 0.15 * t : 0)); if (m >= 0.4) achou += peso[i]; });
      const sinal = (q.length > 3 || q.includes('naoliga') || q.includes('semsom')) && SINAL[d.vai] && SINAL[d.vai].some((s) => s.split(' ').every((w) => q.includes(w)));
      d.cobre = sinal ? 1 : achou / total;
      d.pontos = p / total * d.peso + (pares.some((x) => d.frase.includes(x)) ? 0.5 : 0) - (d.T.size > 6 ? 0.03 : 0) + (sinal ? 0.5 : 0);
    });
    docs.sort((a, b) => b.pontos - a.pontos);
    const topo = docs[0].pontos, r = [], ja = new Set();
    for (const d of docs) {
      if (r.length === 4 || d.pontos < 0.42 || d.cobre < 0.5 || d.pontos < topo * 0.62) break;
      const id = d.vai || d.t + d.s; if (ja.has(id)) continue; ja.add(id);
      r.push(d);
    }
    return r;
  }
  window.GuiaBusca = { procura };
})();
