// SPDX-License-Identifier: GPL-3.0-only
/* Stage 37: o assistente do site. O boneco do William pergunta o que a pessoa quer fazer (instalar pela
 * primeira vez, atualizar, trocar timbres, configurar o controlador, pendrive, resolver um problema) e mostra onde clicar.
 * Nao instala nada sozinho: quem clica e a pessoa, nos mesmos botoes da pagina. Ele so aponta, escuta o que o app.js
 * avisa (evento 'stage37') e escolhe o proximo passo. Textos em portugues; o ingles vem do idioma.js (en_extra.py). */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  /* o boneco do William (imagens fora da licenca aberta, veja CREDITOS.md). O rosto muda com o passo: animado, em duvida
   * quando algo deu errado, comemorando quando deu certo */
  const DUVIDA = /^(nada|semmidi|estranho|presa|antigofm|antigo|arquivoruim|parou|erro|outroerro|navegador|cheio|outro|volta|b1n|b1m|b3n|naoachei|mudo|chiado|naoliga)$/, FESTA = /^(pronto|v016ok|v016|t3|bfim)$/;
  const foto = (r) => `assistente-${r}.webp?v=1`;
  const rosto = (n) => `<img class="gface" src="${foto(DUVIDA.test(n) ? 'duvida' : FESTA.test(n) ? 'festa' : 'oi')}" width="256" height="282" alt="">`;
  const BONECO = rosto('oi');
  const css = document.createElement('style');
  css.textContent = `
  .gchama { display:flex; gap:18px; align-items:center; background:var(--carta); border:1.5px solid var(--verde); border-radius:16px; padding:16px 20px; margin:26px 0; max-width:860px; }
  .gface { height:auto; } .gchama .gface { width:96px; flex:none; margin:-8px 0; }
  .gchama b { display:block; color:var(--branco); font-size:19px; line-height:1.3; }
  .gchama p { margin:4px 0 0; font-size:15.5px; }
  .gchama button { margin-left:auto; flex:none; }
  #gluz { position:fixed; z-index:50; border-radius:14px; box-shadow:0 0 0 9999px rgba(0,0,0,.72); border:3px solid var(--verde); pointer-events:none; }
  #gluz::after { content:''; position:absolute; inset:-3px; border-radius:14px; border:3px solid var(--verde); animation:gpulsa 1.4s ease-out infinite; }
  #gluz.nada { border:0; } #gluz.nada::after { display:none; }
  #gbalao { position:fixed; z-index:55; width:min(484px, calc(100vw - 24px)); background:#17211c; border:1.5px solid var(--verde); border-radius:16px; padding:16px 18px; box-shadow:0 14px 50px rgba(0,0,0,.7); }
  #gbalao .gcab { display:flex; gap:14px; align-items:flex-start; }
  #gbalao .gcab .gface { width:88px; flex:none; margin-top:-4px; animation:gpula 1.8s ease-in-out infinite; }
  #gbalao .gtxt { flex:1; min-width:0; }
  #gbalao h4 { margin:0 26px 4px 0; font-size:18px; line-height:1.3; color:var(--branco); }
  #gbalao p { margin:0 0 8px; font-size:15.5px; line-height:1.5; color:var(--texto); }
  #gbalao p.gobs { font-size:14px; color:var(--fraco); }
  #gbalao p.galerta { color:var(--alerta); }
  #gbalao .gbts { display:flex; gap:8px; flex-wrap:wrap; margin-top:10px; }
  #gbalao .gbts.lista { flex-direction:column; } #gbalao .gbts.lista button { width:100%; text-align:left; padding:11px 14px; }
  .gchama.mini { padding:8px 14px; margin:14px 0 22px; gap:12px; max-width:560px; border-color:var(--linha); } .gchama.mini .gface { width:56px; margin:-4px 0; } .gchama.mini b { font-size:16px; font-weight:600; }
  #gbalao .gx { position:absolute; right:10px; top:8px; background:none; border:0; color:var(--fraco); font-size:22px; line-height:1; padding:6px 8px; }
  #gbalao .gponta { position:absolute; width:16px; height:16px; background:#17211c; border:1.5px solid var(--verde); transform:rotate(45deg); }
  #gbalao .gponta.cima { top:-9px; border-right:0; border-bottom:0; } #gbalao .gponta.baixo { bottom:-9px; border-left:0; border-top:0; }
  .gbusca { display:flex; gap:8px; margin:10px 0 4px; } .gbusca input { flex:1; min-width:0; font:inherit; font-size:16px; background:var(--fundo); color:var(--branco); border:1px solid var(--linha); border-radius:10px; padding:10px 12px; }
  .gbusca input:focus { outline:2px solid var(--verde); outline-offset:0; } .gbusca input::placeholder { color:var(--fraco); } .gchama.tem { flex-wrap:wrap; } .gchama.tem > div { flex:1; } .gchama .gbusca { flex:1 1 100%; margin:2px 0 0 114px; max-width:460px; } .gchama .gbusca button { margin:0; width:auto; } .gbusca svg { display:none; width:20px; height:20px; }
  #gbalao .gbts button b { display:block; color:var(--branco); font-weight:600; } #gbalao .gbts button small { display:block; margin-top:3px; font-size:14px; line-height:1.4; color:var(--texto); font-weight:400; }
  #gdica { display:flex; gap:12px; align-items:center; background:#17211c; border:1.5px solid var(--verde); border-radius:12px; padding:10px 14px; margin:0 0 12px; color:var(--branco); font-size:15px; }
  #gdica .gface { width:60px; flex:none; }
  @keyframes gpulsa { from { transform:scale(1); opacity:.9; } to { transform:scale(1.08, 1.25); opacity:0; } }
  @keyframes gpula { 50% { transform:translateY(-4px); } }
  @media (max-width:640px) { .gchama { flex-wrap:wrap; } .gchama .gface { width:74px; } .gchama > div { flex:1; min-width:180px; } .gchama button { margin-left:0; width:100%; } #gbalao { padding:12px 14px; } #gbalao .gcab .gface { width:64px; } #gbalao h4 { font-size:16.5px; } #gbalao p { font-size:14.5px; } .gchama .gbusca { margin:0; max-width:none; } .gchama.tem > .forte { order:2; } .gbusca button span { display:none; } .gbusca svg { display:block; } .gbusca button { flex:none; padding:0 14px; } }
  @media (prefers-reduced-motion:reduce) { #gbalao .gcab .gface, #gluz::after { animation:none; } }`;
  document.head.append(css);

  let passo = '', plano = 'novo', aba = '', luz = null, balao = null, alvo = null, quadro = 0, modelo = '', oficial = false;
  const liga = () => vai(navigator.requestMIDIAccess ? 'cabo' : 'navegador');
  const fm = () => window.Palco.modelo() === 'fm1';     /* o FM-1 e um modulo de som: sem controlador, e sai do V15 ou do V16 */
  const falta = () => !$('espaco').hidden && $('espaco').classList.contains('falta');   /* os timbres montados passam do espaco */
  const limpo = (e) => { const t = e ? e.textContent.trim() : ''; return t; };

  const tem = () => window.Palco.modelo() !== 'mke';     /* o MKE-P37 nao tem Bluetooth nem pendrive */
  const corta = (s, n) => { if (s.length <= n) return s; const c = s.slice(0, n), i = c.lastIndexOf('. '); return i > n * 0.4 ? c.slice(0, i + 1) : c.slice(0, c.lastIndexOf(' ')) + '…'; };
  let achados = [], lugar = null, pergunta = '';
  /* as respostas prontas: o titulo, o passo e outras palavras que a pessoa usaria (portugues e ingles) */
  const RESPOSTAS = () => { const F = fm(), P = tem(), so = (c, ...x) => (c ? [x] : []); return [
    ['Instalar pela primeira vez', 'novo', 'instalar colocar botar por baixar download firmware primeira vez comecar passo tutorial first time start', 'novo'],
    ['Atualizar o firmware', 'atu', 'atualizar versao nova beta 10 ultima perder configuracao ajustes salvo meus timbres new version latest', 'atu'],
    ['Trocar os timbres', 't1', 'trocar timbre pad tecla escolher colocar outro biblioteca montar ouvir library choose', 'tim'],
    ['Trazer um timbre meu', 't5', 'importar trazer converter sf2 dx7 syx sample wav proprio meu import own', 'tim'],
    ['Quanto cada timbre ocupa', 'espaco', 'caber cabe memoria espaco kb bytes limite cheio passou grande pesado falta ocupa gasta configuracao 1 2 full big too'],
    ['O site não acha o teclado', 'cabo', 'site aparece acha conectar cabo usb computador reconhece midi permitir dispositivos nenhum detected chrome'],
    ['No iPhone ou iPad, use outro aplicativo', 'iphone', 'iphone ipad celular instalar atualizar app aplicativo midiweb'],
    ['Dá para fazer pelo Android', 'android', 'android celular tablet instalar atualizar chrome phone'],
    ['A instalação parou no meio', 'outroerro', 'instalar parou travar travou meio erro falhou desligou funcionou terminou navegador chrome congelou failed error halfway middle'],
    ['E se der errado?', 'risco', 'risco perigo perigoso estragar queimar brickar brick garantia seguro medo perder safe risk warranty break backup'],
    ['Voltar ao firmware original', 'volta', 'voltar original fabrica desinstalar remover tirar apagar mvave v016 firmware'],
    [F ? 'Seu FM-1 precisa do V16 antes' : 'Seu teclado precisa do V016 antes', F ? 'antigofm' : 'antigo', 'v016 v16 v015 v15 v013 versao original antiga mupgrade upgrade programa old'],
    ...so(P, F ? 'Ligar o Bluetooth' : 'O que você quer ligar pelo Bluetooth?', 'bt', 'bluetooth conectar celular tablet computador sem fio aparece app ipad'),
    ...so(P && !F, 'Adaptador MS1', 'ms1', 'ms1 adaptador bluetooth mvave dongle adapter'),
    ...so(P, 'Tocar músicas do pendrive', 'p1', 'musica pendrive tocar colocar mp3 wav playback base vs multitrack converter play'),
    ...so(P, 'Marcar estrofe e refrão numa música', 'p5', 'marcar parte partes estrofe refrao ponte secao pular avancar trecho cue marker section verse chorus repetir'),
    ...so(P, 'Mudar o tom de uma música do pendrive', 'p6', 'tom transpor transposer subir descer semitom musica pad continuo tonalidade key transpose pitch loop'),
    ...so(P, 'Pausar a música do pendrive', 'p4', 'pausar pausa parar continuar avancar voltar musica pause stop resume'),
    ...so(P, 'Timbres do pendrive', 'b3', 'timbre pendrive s37 sf2 piano steinway grande colocar carregar load'),
    ...so(P, 'O teclado pede FAT32 mesmo depois de formatar', 'bfmt', 'fat32 fat formatar formatei formatado formatacao sem pendrive gpt mbr guid particao tabela exfat ntfs 32gb 64gb reconhece format partition'),
    ...so(P, 'O pendrive não aparece', 'b3n', 'pendrive aparece reconhece le lendo fat32 formatar cabo otg y adaptador lista vazia hub conectar read show'),
    ...so(P && !F, 'Ligar outro teclado no SMK-37', 'b1', 'outro segundo dois teclado teclados controladora controlador externo ligar conectar usb synido tocar host another second external two keyboards'),
    ...so(!P, 'Bluetooth e pendrive no MKE-P37', 'mkesem', 'bluetooth pendrive musica tocar timbre outro teclado ms1 sf2 usb', '', 1.7),
    ...so(P && !F, 'Pôr uma vinheta do pendrive num pad', 'b5', 'vinheta audio longo wav pendrive pad sample abertura fundo oracao playback efeito trilha guardar colocar bater jingle intro long'),
    ...so(P && !F, 'Usar os drum pads', 'b4', 'bateria pad percussao sample samples banco 2 bumbo caixa clap ritmo worship kick snare'),
    ...so(!F, 'Configurar o controlador MIDI', 'c0', 'controlador midi modo cc mapa preset daw programar configurar controller mode mapping vst', 'ctl'),
    ...so(!F, 'Trazer o mapa do Midi Suite', 'c5', 'midi suite midisuite smk37 arquivo preset importar exportar mapa import', 'ctl'),
    ['Não sai som', 'mudo', 'semsom som volume zerado audio nada'],
    ['O som estala ou falha', 'chiado', 'chiado estala falha falhando corta cortando trava engasga polifonia notas pesado distorcido processador glitch polyphony drops'],
    ['Ficou uma nota presa', 'presas', 'nota preso tocando direto sozinha parar panico panic note stuck'],
    ['Em quais aparelhos funciona', 'serve', 'funciona compativel serve modelo pro elite mke p37 fm1 smk25 outro marca work compatible models supported'],
    ['O Stage 37 é de graça?', 'gratis', 'gratis gratuito comprar licenca doar donate buy codigo fonte aberto source github', '', 1.5],
    ['Contar um problema para o William', 'conta', 'contato falar suporte bug relatar problema defeito sugestao ideia formulario feedback contact report support'],
    ['Volume e reverb', 'volumes', 'volume geral timbre layer piano alto baixo master reverb fader mistura' + (F ? '' : ' bateria pad')],
    ['Transpose (mudar o tom do teclado)', 'tom', 'transpose transposer transpor tom semitom alto baixo mudar tonalidade afinacao afinar subir key'],
    ...so(P && !F, 'Testar as novidades da beta 10', 'b0', 'testar teste beta 10 novidades'),
    ['Dois timbres juntos', 'layer', 'layer dois sons timbres juntos piano strings pad segundo tocar combinar together two', '', 1.25],
    ['Mudar o canal MIDI', 'canal', 'canal midi channel receber teclas pads'],
    ...so(!F, 'Ajustar o pedal', 'pedal', 'pedal sustain expressao invertido contrario ajustar expression inverted reversed'),
    ['Sensibilidade das teclas', 'toque', 'velocity sensibilidade tecla dinamica forca toque pesado leve dura curva curve touch'],
    ...so(!F, 'Mudar a cor do pad', 'cores', 'cor pad led'),
    [F ? 'Tirar um timbre da tecla' : 'Tirar um timbre do pad', 'tirar', 'apagar timbre pad tecla esvaziar limpar vazio clear empty', 'tim'],
    ['Salvar a configuração do site', 'guarda', 'salvar configuracao montagem set show arquivo stage37 site abrir setup file'],
    ['Quanto tempo demora para instalar', 'tempo', 'demora instalar atualizar minutos'],
    ['O teclado não liga', 'naoliga', 'naoliga'],
    ...so(P, 'Baixar timbres gratuitos', 'sf2', 'baixar timbre gratis sf2 soundfont mais novos onde drive freepats'),
    ['Baixar uma versão antiga', 'velhas', 'versao antiga anterior baixar 1 0 1 1 1 2 2 estavel stable'],
    ...so(!F, 'Baixar o manual em PDF', 'pdf', 'manual pdf baixar imprimir ler instrucoes download print'),
  ].map(([t, v, k, pl, peso]) => ({ t, vai: v, k, plano: pl, peso })); };
  function procura(q) {
    pergunta = q.trim().slice(0, 200); if (!pergunta) return;
    achados = window.GuiaBusca.procura(pergunta, RESPOSTAS(), fm() ? /^(midisuite|controlador) / : tem() ? null : /^pendrive|Bluetooth|Pendrive|Flash drive/);
    vai(achados.length ? 'achei' : 'naoachei');
  }
  function campo() {
    const f = document.createElement('form'); f.className = 'gbusca'; f.setAttribute('role', 'search');
    const i = document.createElement('input'); i.type = 'text'; i.enterKeyHint = 'search'; i.maxLength = 200; i.autocomplete = 'off'; i.placeholder = 'Escreva a sua dúvida'; i.setAttribute('aria-label', 'Escreva a sua dúvida');
    const b = document.createElement('button'); b.type = 'submit'; b.title = 'Procurar'; b.innerHTML = '<span>Procurar</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>';
    f.append(i, b); f.onsubmit = (e) => { e.preventDefault(); if (i.value.trim()) { i.blur(); procura(i.value); } else i.focus(); };
    return f;
  }

  /* cada passo: onde apontar (alvo), o que dizer (t, p, obs, alerta) e os botoes [texto, o que faz, forte] */
  const PASSOS = {
    oi: () => ({ t: 'Oi! Eu te ajudo.', p: ['É a sua primeira vez, ou o seu teclado já tem o Stage 37?'], busca: 1,
      bts: [['É a minha primeira vez', () => { plano = 'novo'; vai('novo'); }, 1], ['Já instalei', () => vai('menu'), 1]] }),
    novo: () => ({ t: 'Vamos instalar', p: ['Vou mostrar onde clicar, um passo de cada vez. Você precisa do teclado, de um cabo USB e de alguns minutos.'],
      bts: [['Vamos lá', liga, 1], ['Voltar', () => vai('oi')]] }),
    menu: () => ({ t: 'O que você quer fazer?', p: [], lista: 1, busca: 1,
      bts: [...(fm() ? [] : [['Testar as novidades da beta 10', () => vai('b0')]]), ['Atualizar o firmware', () => { plano = 'atu'; vai('atu'); }], ['Trocar os timbres', () => { plano = 'tim'; vai('t1'); }], ...(fm() ? [] : [['Configurar o controlador MIDI', () => { plano = 'ctl'; vai('c0'); }]]),
        ['Tocar músicas do pendrive', () => vai('p1')], ...(fm() ? [['Timbres do pendrive', () => vai('b3')]] : []), ['Resolver um problema', () => vai('erro')], ['Voltar', () => vai('oi')]] }),
    /* testar a beta: os quatro testes, um passo de cada vez, e no fim o formulario */
    b0: () => ({ t: 'O que você quer testar?', p: ['Quando o teclado liga, a tela precisa mostrar 1.3.0 BETA 10.'], lista: 1,
      bts: [['Ainda não instalei a beta 10', () => vai('binst')], ['Outro teclado ligado no SMK-37', () => vai('b1')], ['Filtros e efeitos, no botão FX', () => vai('b2')], ['Timbres do pendrive', () => vai('b3')], ['Drum pads, no banco 2', () => vai('b4')], ['Vinheta do pendrive num pad', () => vai('b5')],
        ['Já testei, quero contar', () => vai('bconta')], ['Voltar', () => vai('oi')]] }),
    binst: () => ({ t: 'Veja os seus timbres antes', p: ['A beta instala os timbres que estão na aba Timbres. Se você montou os seus neste mesmo navegador, eles já estão lá.', 'Montou em outro aparelho? Abra lá o seu arquivo .stage37. Se não couber tudo, o site mostra o que trocar.'],
      bts: [['Pode instalar', () => { plano = 'novo'; liga(); }, 1], ['Abrir o meu arquivo', () => { plano = 'atu'; vai('atuarq'); }], ['Voltar', () => vai('b0')]] }),
    b1: () => ({ t: 'Como você vai ligar o outro teclado?', p: ['Você toca nele, e o som sai do SMK-37.'], bts: [['Pelo cabo USB', () => vai('b1u'), 1], ['Pelo Bluetooth', () => vai('b1b'), 1], ['Voltar', () => vai('b0')]] }),
    b1u: () => ({ t: 'Separe o que vai usar', p: ['Você vai precisar de um adaptador OTG com entrada de energia, ou de um hub USB com energia, mais um carregador de celular de 5 volts e o cabo USB do outro teclado.', 'O outro teclado tem USB-C e energia própria? Pode tentar antes só com um cabo USB-C direto entre os dois.'], bts: [['Tenho o adaptador', () => vai('b1u2'), 1], ['Vou de cabo USB-C direto', () => vai('b1u3')], ['Voltar', () => vai('b1')]] }),
    b1u2: () => ({ t: 'Ligue nesta ordem', p: ['1. O adaptador entra na USB-C do SMK-37, que fica atrás.', '2. O carregador vai na entrada de energia do adaptador, e na tomada.', '3. O cabo do outro teclado entra na USB maior do adaptador. Se ele usa fonte, ligue também.'], bts: [['Já liguei', () => vai('b1u3'), 1], ['Voltar', () => vai('b1u')]] }),
    b1u3: () => ({ aba: 'pendrive', alvo: '#segusb', t: 'Agora aperte SEQ', p: ['A tela precisa mostrar TECLADO USB LIGADO. Toque no outro teclado: o som sai do SMK-37, então o fone ou a caixa fica nele.'], bts: [['Está tocando', () => vai('b1s'), 1], ['Não apareceu', () => vai('b1n')]] }),
    b1b: () => ({ aba: 'pendrive', alvo: '#segbt', t: 'Dê um toque em BT', p: ['Ligue antes o Bluetooth do outro teclado. O som do SMK-37 some por 1 segundo, é normal.', 'Escolha o teclado na lista com as setas e aperte SEQ PLAY.'], bts: [['Está tocando', () => vai('b1s'), 1], ['Não apareceu', () => vai('b1m')]] }),
    b1n: () => ({ t: 'Vamos ver o cabo', p: ['Veja se o carregador está mesmo na tomada e se o outro teclado está ligado.', 'Troque o cabo USB: alguns só carregam e não passam dados.'], bts: [['Agora está tocando', () => vai('b1s'), 1], ['Continua sem ligar, quero contar', () => vai('bconta')]] }),
    b1m: () => ({ t: 'Vamos procurar de novo', p: ['O outro teclado precisa ter Bluetooth MIDI e não pode estar conectado no celular.', 'Feche a tela com BT, abra outra vez e espere uns 10 segundos.'], bts: [['Agora está tocando', () => vai('b1s'), 1], ['Continua sem aparecer, quero contar', () => vai('bconta')]] }),
    b1s: () => ({ aba: 'pendrive', alvo: '#segsep', t: 'Agora, um som em cada teclado', p: ['Um pad de cima muda o som do SMK-37. Um pad de baixo muda o som do outro teclado.', 'Toque nos dois ao mesmo tempo e escute se estala, atrasa ou prende nota.'], bts: [['Testei', () => vai('bfim'), 1]] }),
    b2: () => ({ aba: 'manual', alvo: '#mfx', t: 'Escolha o MINI LEAD e aperte FX', p: ['Ele vem no pad 8. A tela se divide em quatro partes, uma para cada knob de 1 a 4.', 'Segure uma nota e gire os knobs 1 e 2: são o cutoff e a ressonância.'], bts: [['Funcionou', () => vai('b2b'), 1], ['Deu problema, quero contar', () => vai('bconta')]] }),
    b2b: () => ({ aba: 'manual', alvo: '#mfx', t: 'Agora troque de página', p: ['As setas passam pelo LFO, pelos efeitos e pelo equalizador. Na página dos efeitos, escolha o SHIMMER e escute.', 'Repita com um piano e um órgão: cada um mostra os seus controles.'], bts: [['Testei', () => vai('bfim'), 1]] }),
    b3: () => ({ aba: 'pendrive', alvo: '#penpiano', t: 'Primeiro, baixe este piano', p: ['Clique aqui e copie o arquivo para um pendrive em FAT32, solto, fora de pastas.', 'Quer dois timbres? Neste mesmo tópico, mais acima, dá para fazer outro de um arquivo SoundFont.'], bts: [['Já copiei', () => vai('b3b'), 1], ['Voltar', () => vai(fm() ? 'menu' : 'b0')]] }),
    b3b: () => ({ aba: 'pendrive', alvo: '#pen3', t: 'Ligue o pendrive nesta ordem', p: [fm() ? '1. O adaptador entra na porta USB do FM-1.' : '1. O adaptador entra na USB-C do SMK-37, que fica atrás.', '2. O carregador vai na entrada de energia do adaptador e fica na tomada o tempo todo.', '3. O pendrive entra na USB maior do adaptador. Um cabo OTG em Y também serve.'], bts: [[fm() ? 'Liguei' : 'Liguei, já apertei SEQ', () => vai('b3c'), 1], ['A lista não apareceu', () => vai('b3n')]] }),
    b3n: () => ({ t: 'Vamos ver o pendrive', p: ['Veja se o carregador está na tomada, se o pendrive está em FAT32 e se o arquivo não ficou dentro de uma pasta.', 'Cabo ou hub de USB-C para USB-C não funciona com pendrive.'], bts: [['Agora apareceu', () => vai('b3c'), 1], ['O teclado mostra PENDRIVE SEM FAT32', () => vai('bfmt')], ['Continua sem aparecer, quero contar o que houve', () => vai('bconta')]] }),
    bfmt: () => ({ aba: 'pendrive', alvo: '#penfmt1', t: 'Refaça o pendrive em MBR', p: ['O teclado lê FAT32 com a tabela de partição MBR. Se a tabela for GPT, ele pede FAT32 mesmo depois de formatar.', 'Este tópico mostra como ver e como refazer, no Windows e no Mac. Refazer apaga o que está no pendrive.'], bts: [['Agora leu', fecha, 1], ['Continua igual, quero contar o que houve', () => vai('bconta')]] }),
    b3c: () => fm() ? ({ aba: 'pendrive', alvo: '#pensomfm', t: 'Ponha o timbre numa tecla', p: ['Toque na tecla branca que vai receber o timbre. Depois segure a segunda tecla preta por 1 segundo: a lista aparece na tela.', 'Escolha no SELECT e aperte SAVE. O outro teclado, pelo Bluetooth ou pelo MIDI IN, já toca com ele. GLO sai da tela.'], bts: [['Testei', () => vai('bfimfm'), 1], ['A lista não apareceu', () => vai('b3n')]] }) : ({ aba: 'pendrive', alvo: '#pensomtec', t: 'Ponha o timbre num pad', p: ['Toque no pad, escolha o timbre com as setas e aperte SEQ PLAY. Ele já toca.', 'Tem outro timbre? Repita em outro pad. Feche a tela com SEQ e troque de pad: cada um abre o seu.', 'Escute se tem ruído e veja quanto tempo ele leva para abrir.'], bts: [['Testei', () => vai('bfim'), 1]] }),
    b4: () => ({ t: 'Aperte KNOB BANK e FADER BANK juntos', p: ['A tela mostra BANCO 2. Nos quatro últimos pads, os de cima tocam SUB, RISE, CLAP e CLAVE, e os de baixo tocam bumbo, caixa, chimbal fechado e chimbal aberto.', 'Bata de novo no mesmo pad: a bateria recomeça e o RISE corta. As teclas continuam no timbre em que estavam: toque junto.'], bts: [['Tocou', () => vai('b4b'), 1], ['Não tocou, quero contar', () => vai('bconta')], ['Voltar', () => vai('b0')]] }),
    b4b: () => ({ t: 'Mude o volume e o reverb do pad', p: ['Segure o pad e gire o knob 1 para o volume, e o knob 2 para o reverb.', 'Os dois botões juntos de novo voltam para o banco 1.'], bts: [['Testei', () => vai('bfim'), 1]] }),
    b5: () => ({ aba: 'pendrive', alvo: '#penvintab', t: 'Guarde a vinheta num pad', p: ['Com o pendrive ligado, aperte SEQ e escolha o áudio com as setas.', 'Aperte KNOB BANK e FADER BANK juntos e segure um pad de 13 a 16 por 1 segundo. Depois bata nele para tocar.'], bts: [['Tocou', () => vai('bfim'), 1], ['A lista não apareceu', () => vai('b3n')], ['Deu problema, quero contar', () => vai('bconta')]] }),
    bfim: () => ({ t: 'Boa! E como foi?', p: ['Conte mesmo se deu tudo certo. Saber o que funciona ajuda tanto quanto saber o que quebrou.'], bts: [['Contar agora', () => vai('bconta'), 1], ['Testar outra coisa', () => vai('b0')]] }),
    bfimfm: () => ({ t: 'Boa! E como foi?', p: ['Conte mesmo se deu tudo certo. Saber o que funciona ajuda tanto quanto saber o que quebrou.'], bts: [['Contar agora', () => vai('bconta'), 1], ['Fazer outra coisa', () => vai('menu')]] }),
    bconta: () => ({ aba: 'feedback', alvo: '#fbabre', t: 'Escreva aqui', p: ['Veja se o aparelho está certo e se a versão é a 1.3.0 beta 10. Depois abra o formulário por este botão.', 'Diga o que você testou, qual cabo ou teclado usou e o que aconteceu.'], bts: [...(fm() ? [] : [['Testar outra coisa', () => vai('b0')]]), ['Terminei', fecha, 1]] }),
    /* atualizar */
    atu: () => ({ t: 'Onde você montou os seus timbres?', p: ['Atualizar é enviar de novo: vai o firmware novo, junto com os timbres que estão no site. O site não consegue ler os timbres de dentro do teclado.'], lista: 1,
      bts: [['Aqui, neste mesmo navegador', liga], ['Tenho o arquivo .stage37', () => vai('atuarq')], ['Uso os que vieram com ele', liga], ['Quero escolher de novo', () => { plano = 'tim'; vai('t1'); }], ['Voltar', () => vai('menu')]] }),
    atuarq: () => ({ aba: fm() ? 'timbres' : 'inicio', alvo: fm() ? '#cfgabrir' : '#atuabre', t: 'Abra o seu arquivo', p: ['Clique aqui e escolha o arquivo que você salvou. O nome termina em .stage37.'] }),
    stage: () => ({ aba: 'instalar', alvo: '#instalar', t: 'Seu teclado já tem o Stage 37. Clique aqui', p: ['A versão nova entra por cima, com os timbres que estão montados no site.', fm() ? 'O que você salvou no FM-1 continua lá.' : 'O que você salvou no teclado, segurando o pad, continua lá.'] }),
    /* trocar timbres */
    t1: () => ({ aba: 'timbres', alvo: fm() ? '#fmteclas' : '#dpads', t: fm() ? 'Clique na tecla que você quer mudar' : 'Clique no pad que você quer mudar', p: [fm() ? 'No FM-1, cada tecla branca guarda um timbre. A 13 em diante vem livre.' : 'Use os pads de cima: cada um guarda um timbre.'], bts: [['Enviar para o teclado', () => vai(falta() ? 'cheio' : 't4')], ['Voltar', () => vai('menu')]] }),
    t2: () => ({ aba: 'timbres', alvo: '#lib', t: 'Agora escolha o timbre', p: ['Clique em uma categoria e no nome de um timbre para ouvir nas teclas. Gostou? Clique em ' + (fm() ? '“Pôr na tecla”.' : '“Pôr no pad”.')],
      bts: [[fm() ? 'Escolher outra tecla' : 'Escolher outro pad', () => vai('t1')], ['Trazer um timbre meu', () => vai('t5')]] }),
    t3: () => ({ t: fm() ? 'O timbre está na tecla!' : 'O timbre está no pad!', p: ['Quer trocar mais algum?'], bts: [['Trocar outro', () => vai('t1')], ['Enviar para o teclado', () => vai('t4'), 1]] }),
    cheio: () => ({ aba: 'timbres', alvo: '#espaco', t: 'Os timbres não couberam', p: ['Use o botão deste quadro, se ele aparecer, ou troque por um timbre menor.', fm() ? 'O PIANO é o que mais ocupa. Para tirar um timbre, clique na tecla dele e em “Tirar desta tecla”.' : 'O PIANO é o que mais ocupa. Para tirar um timbre, clique no × do pad.'], bts: [['Trocar outro', () => vai('t1')], ['Já resolvi', () => vai(falta() ? 'cheio' : 't3'), 1]] }),
    t4: () => ({ aba: 'timbres', alvo: '.passo .enviar', t: 'Ligue o teclado no USB e clique aqui', p: ['Feche outros programas que usem o teclado.', 'Se o Chrome perguntar dos dispositivos MIDI, clique em Permitir.'] }),
    t5: () => ({ aba: 'timbres', alvo: '.imp', t: 'Traga o seu timbre', p: ['Pode ser do DX7 (.syx), um SoundFont (.sf2) ou uma nota gravada. O timbre aparece na biblioteca, em “Seus timbres”.'], bts: [['Já está na biblioteca', () => vai('t2'), 1], ['Voltar', () => vai('t2')]] }),
    /* controlador */
    c0: () => ({ t: 'Você já tem tudo configurado no Midi Suite?', p: ['Se tiver, dá para trazer pronto. Se não, a gente monta aqui.'], bts: [['Sim, quero trazer', () => vai('c5'), 1], ['Não, vou montar aqui', () => vai('c1'), 1], ['Voltar', () => vai('menu')]] }),
    c1: () => ({ aba: 'controlador', alvo: '#smk', t: 'Clique no que você quer mudar', p: ['Pode ser um pad, um knob, um fader ou uma das rodas.'] }),
    c2: () => ({ aba: 'controlador', alvo: '#ctl_ed', t: 'Diga o que ele manda', p: ['Escolha o canal e o número. No pad, escolha também o tipo e a cor.'], bts: [['Mudar outro', () => vai('c1')], ['Enviar para o teclado', () => vai('c3'), 1]] }),
    c3: () => ({ aba: 'controlador', alvo: '#ctlpanel .enviar', t: 'Ligue o teclado no USB e clique aqui', p: ['O mapa vai junto com os timbres que estão no site.'], obs: 'Quer guardar este mapa? Antes, dê um nome e clique em Salvar mapa, logo acima.' }),
    c5: () => ({ aba: 'midisuite', alvo: '#mssolta', t: 'Escolha o arquivo do Midi Suite', p: ['É o preset que você exportou de lá. O nome termina em .smk37.'], bts: [['Não tenho o arquivo', () => vai('c1')]] }),
    c6: () => ({ aba: 'midisuite', alvo: '#msusa', t: 'Leia o que mudou e clique aqui', p: ['O seu mapa abre na aba Controlador.'] }),
    /* pendrive */
    p1: () => ({ aba: 'pendrive', alvo: '#l_pen', t: 'Primeiro, converta as músicas', p: ['O teclado só toca WAV. Escolha aqui as suas músicas em MP3 ou outro formato, e o site baixa os arquivos prontos.'], bts: [['Já converti', () => vai('p2'), 1], ['Voltar', () => vai('menu')]] }),
    p2: () => ({ aba: 'pendrive', alvo: '#pen2', t: 'Copie para o pendrive', p: ['O pendrive precisa estar em FAT32, e as músicas ficam soltas, fora de pastas.'], bts: [['Já copiei', () => vai('p3'), 1]] }),
    p3: () => ({ aba: 'pendrive', alvo: '#pen3', t: 'Ligue o pendrive no teclado', p: ['Use um adaptador OTG com alimentação ou um cabo OTG em Y, com o carregador ligado.'], bts: [['Já liguei', () => vai('p4'), 1]] }),
    p4: () => fm() ? ({ aba: 'pendrive', alvo: '#pen4', t: 'Segure a segunda tecla preta', p: ['Em 1 segundo a lista aparece na tela. SELECT escolhe a música. SAVE toca e pausa, e segurar 1 segundo para. GLO sai.'], bts: [['Entendi', fecha, 1], ['Fazer outra coisa', () => vai('menu')]] }) : ({ aba: 'pendrive', alvo: '#pen4', t: 'Aperte SEQ no teclado e toque', p: ['As setas escolhem a música. SEQ PLAY toca e pausa, e segurar 1 segundo para.'], bts: [['Entendi', fecha, 1], ['Fazer outra coisa', () => vai('menu')]] }),
    p5: () => ({ aba: 'pendrive', alvo: '#l_parte', t: 'Marque as partes por aqui', p: ['Escolha a música, toque em Tocar e clique no nome de cada parte quando ela começar. Depois baixe e copie para o pendrive.', fm() ? 'No FM-1, com a música tocando, o SELECT escolhe a próxima parte.' : 'No teclado, com a música tocando, as setas escolhem a próxima parte.'], bts: [['Entendi', fecha, 1], ['Fazer outra coisa', () => vai('menu')]] }),
    p6: () => ({ aba: 'pendrive', alvo: '#pen4', t: 'Gire o knob 3', p: ['Na tela do pendrive, o knob 3 muda o tom da música até 6 meios tons para cima ou para baixo. O andamento não muda.', 'Para um pad contínuo, marque Repetir sem parar no site antes de baixar o arquivo.'], bts: [['Marcar no site', () => vai('p5')], ['Entendi', fecha, 1]] }),
    /* problemas */
    erro: () => ({ t: 'O que aconteceu?', p: [], lista: 1, busca: 1,
      bts: [['A instalação parou no meio', liga], ['O site não acha o teclado', liga], ['Quero voltar ao firmware original', () => vai('volta')], ['Outro problema', () => vai('outroerro')], ['Voltar', () => vai('menu')]] }),
    volta: () => ({ aba: 'instalar', alvo: '#gvolta', t: 'Voltar ao firmware original', p: ['Siga o que está neste quadro.'], bts: [['Entendi', fecha, 1]] }),
    outroerro: () => ({ aba: 'instalar', alvo: '#gerro', t: 'Procure aqui o que aconteceu', p: ['Este quadro tem os problemas mais comuns e o que fazer em cada um.'], bts: [['Entendi', fecha, 1], ['Não achei, quero contar', () => vai('conta')]] }),
    conta: () => ({ aba: 'feedback', alvo: '#fbabre', t: 'Conte para mim', p: ['Escolha o aparelho e a versão, e abra o formulário por este botão.'], bts: [['Entendi', fecha, 1]] }),
    /* a pessoa escreveu a duvida (busca.js acha, aqui so mostra) */
    achei: () => ({ t: 'Achei isto. Clique para ver:', p: [], lista: 1, busca: 1,
      bts: [...achados.map((d) => [d.onde ? `${d.onde}: ${d.t}` : d.t, () => { if (d.vai) { plano = d.plano || plano; vai(d.vai); } else { lugar = d; vai('lugar'); } }, 0, d.s]), ['Não é nada disso', () => vai('naoachei')]] }),
    naoachei: () => ({ t: 'Essa eu não sei responder', p: ['Tente com outras palavras, como “o pendrive não aparece”.'], busca: 1, bts: [['Ver as opções', () => vai('menu')], ['Contar para o William', () => vai('conta')]] }),
    lugar: () => ({ aba: lugar.aba, alvo: lugar.el, t: lugar.t, p: lugar.s ? [corta(lugar.s, 330)] : [], bts: [['Entendi', fecha, 1], ['Procurar outra coisa', () => vai('achei')]] }),
    espaco: () => ({ aba: 'timbres', alvo: '#usotxt', t: 'Quanto cada timbre ocupa', p: ['O primeiro Rhodes gasta 150 KB e o primeiro órgão, 65 KB. Do segundo em diante, menos de 1 KB cada.', 'DX e synths ocupam quase nada. Piano e som gravado contam o tamanho que aparece na biblioteca.', ...(tem() ? ['Os timbres da 1.2 não couberam? Troque o PIANO pelo PNO COMPACT, que é a metade do tamanho.'] : [])], bts: [['Trocar os timbres', () => { plano = 'tim'; vai('t1'); }, 1], ['Entendi', fecha]] }),
    iphone: () => ({ t: 'No iPhone ou iPad, use outro aplicativo', p: ['O Safari e o Chrome do iPhone e do iPad não falam com o teclado. Baixe o MIDIWeb Browser, da App Store, e abra este site por ele.', 'Ligue o teclado no iPhone ou iPad pelo cabo USB.'], bts: [['Copiar o endereço do site', copia, 1], ['Fechar', fecha]] }),
    android: () => ({ t: 'Dá para fazer pelo Android', p: ['Abra este site no Google Chrome do celular ou do tablet e ligue o teclado nele pelo cabo USB.', 'Se o Chrome perguntar dos dispositivos MIDI, clique em Permitir.'], bts: [['Instalar', () => { plano = 'novo'; liga(); }, 1], ['Voltar', () => vai('menu')]] }),
    bt: () => fm() ? ({ aba: 'manual', alvo: '#fmbt', t: 'Segure a primeira tecla preta', p: ['Em 1 segundo os aparelhos ligados por perto aparecem na tela. SELECT escolhe e SAVE conecta.', 'Para conectar pelo celular, escolha essa linha no fim da lista e procure Stage 37 FM-1 no aplicativo de música.'], bts: [['Entendi', fecha, 1]] })
      : ({ t: 'O que você quer ligar pelo Bluetooth?', p: [], lista: 1, bts: [['Celular, tablet ou computador', () => vai('btcel')], ['Outro teclado, para tocar os timbres daqui', () => vai('b1b')], ['O adaptador MS1', () => vai('ms1')], ['Voltar', () => vai('menu')]] }),
    btcel: () => ({ aba: 'manual', alvo: '#mbt', t: 'Ligue pelo modo controlador', p: ['Aperte PATCH e depois segure o botão BT por 1 segundo. Ele pisca enquanto procura e fica aceso quando conecta.', 'No celular, procure Stage 37 dentro do aplicativo de música. Na lista de Bluetooth do sistema não funciona.'], bts: [['Entendi', fecha, 1], ['Voltar', () => vai('bt')]] }),
    ms1: () => ({ aba: 'manual', alvo: '#mbt', t: 'Adaptador MS1', p: ['A chave USB vai no computador, e a peça de 5 pinos fica desligada.', 'No SMK-37, aperte PATCH e segure BT por 1 segundo. No firmware original ele liga sozinho; no Stage 37 é você quem liga.'], bts: [['Entendi', fecha, 1], ['Não conectou, quero contar', () => vai('conta')]] }),
    mkesem: () => ({ t: 'O MKE-P37 não tem isso', p: ['No MKE-P37, o Stage 37 não tem Bluetooth nem pendrive. Essas funções são do SMK-37 Pro, do SMK-37 Elite e do FM-1.'], bts: [['Entendi', fecha, 1], ['Fazer outra coisa', () => vai('menu')]] }),
    mudo: () => ({ t: 'Vamos achar o som', p: fm() ? ['Suba o MASTER, que é o volume geral, e o volume do timbre, na página Mistura dos knobs.', 'O FM-1 não tem teclas para tocar: ligue um teclado no MIDI IN, no USB ou pelo Bluetooth.'] : ['Suba o knob 8, que é o volume geral, e o fader 1, que é o volume do timbre.', 'No modo controlador o teclado fica mudo de propósito. Aperte PATCH para sair dele.', 'A tela mostra SEM TIMBRES? Então instale de novo pelo site.'], bts: [['Voltou o som', fecha, 1], ['Continua sem som, quero contar', () => vai('conta')]] }),
    chiado: () => ({ t: 'Quando o som estala', p: ['Dois timbres somados dobram o trabalho do teclado. O órgão com Leslie é o mais pesado: use ele sozinho ou toque menos notas ao mesmo tempo.', ...(tem() ? ['É um timbre do pendrive? Teste com outro pendrive: um lento demais faz o som falhar.'] : [])], bts: [['Entendi', fecha, 1], ['Não resolveu, quero contar', () => vai('conta')]] }),
    presas: () => ({ t: 'Ficou uma nota presa?', p: [fm() ? 'Aperte FX no FM-1: ele solta todas as notas.' : 'Segure FX por 1 segundo: ele solta todas as notas. No modo controlador, basta um toque.', 'Se acontecer sempre com o pedal, ajuste o tipo dele no GLOBE, no knob 7.'].slice(0, fm() ? 1 : 2), bts: [['Entendi', fecha, 1], ['Acontece sempre, quero contar', () => vai('conta')]] }),
    serve: () => ({ t: 'Em quais aparelhos funciona', p: ['O Stage 37 é só para o SMK-37 Pro, o SMK-37 Elite, o MKE-P37 e o FM-1, da M-VAVE.'], bts: [['Instalar', () => { plano = 'novo'; vai('novo'); }, 1], ['Entendi', fecha]] }),
    gratis: () => ({ t: 'É de graça', p: ['O Stage 37 é um firmware gratuito e de código aberto. Você não paga nada para instalar nem para atualizar.'], bts: [['Instalar', () => { plano = 'novo'; vai('novo'); }, 1], ['Entendi', fecha]] }),
    risco: () => ({ aba: 'instalar', alvo: '#gmf', t: 'E se der errado?', p: ['Se a gravação parar no meio, ligue o cabo de novo e clique em Instalar: ela continua de onde parou.', 'O Stage 37 não é oficial, e você instala por sua conta. Quer mais segurança? Este quadro mostra como fazer um backup antes.'], bts: [['Entendi', fecha, 1], ['Instalar', () => { plano = 'novo'; vai('novo'); }]] }),
    volumes: () => fm() ? ({ aba: 'manual', alvo: '#fmknobs', t: 'Volume e reverb', p: ['MASTER é o volume geral.', 'O SELECT passa as páginas dos knobs. Na página Mistura ficam o volume do timbre, o do layer e o reverb de cada um.'], bts: [['Entendi', fecha, 1]] })
      : ({ aba: 'manual', alvo: '#mfaders', t: 'Volume e reverb', p: ['O fader 1 é o volume do timbre e o fader 2, o do layer. Os faders 3 e 4 são o reverb de cada um.', 'O knob 8 é o volume geral. Nos drum pads, segure o pad e gire o knob 1 para o volume, e o knob 2 para o reverb.'], bts: [['Entendi', fecha, 1]] }),
    layer: () => ({ aba: 'manual', alvo: fm() ? '#fmteclasm' : '#mpads', t: 'Dois timbres juntos', p: fm() ? ['Aperte duas teclas brancas ao mesmo tempo. A primeira é o timbre principal, e a segunda soma com ele.', 'Para desligar, aperte uma tecla sozinha.'] : ['Escolha o timbre num pad de cima. Depois aperte um pad de baixo: ele soma o segundo timbre.', 'Aperte o de baixo de novo para desligar. O volume dele é o fader 2.'], bts: [['Entendi', fecha, 1]] }),
    canal: () => ({ aba: 'manual', alvo: fm() ? '#fmglo' : '#mglobe', t: 'Mudar o canal MIDI', p: fm() ? ['Aperte GLO e gire o knob 1: o FM-1 ouve todos os canais, ou só um de 1 a 16.'] : ['Aperte GLOBE. O knob 1 muda o canal das teclas, o 2 o dos pads, o 3 o dos knobs e o 4 o dos faders.', 'Os canais dos pads, knobs e faders valem no modo controlador.'], bts: [['Entendi', fecha, 1]] }),
    pedal: () => ({ aba: 'manual', alvo: '#mglobe', t: 'Ajustar o pedal', p: ['Aperte GLOBE e gire o knob 7: sustain automático, normal ou invertido, ou pedal de expressão.', 'O pedal funciona ao contrário? Escolha a outra opção de sustain.'], bts: [['Entendi', fecha, 1], ['Não resolveu, quero contar', () => vai('conta')]] }),
    toque: () => ({ aba: 'manual', alvo: fm() ? '#fmglo' : '#mknobs', t: 'Sensibilidade das teclas', p: [fm() ? 'Aperte GLO e gire o knob 2: leve, normal, pesado ou fixo.' : 'Gire o knob 6: leve, normal, pesado ou fixo. Ele vem de fábrica no pesado.'], bts: [['Entendi', fecha, 1]] }),
    tom: () => ({ aba: 'manual', alvo: fm() ? '#fmglo' : '#mglobe', t: 'Transpose', p: [fm() ? 'Aperte GLO e gire o knob 3 (TRANSPOSE), de −12 a +12 semitons.' : 'Aperte GLOBE e gire o knob 8 (TRANSPOSE), de −12 a +12 semitons. O visor mostra TRANSP enquanto estiver ligado. Aperte GLOBE de novo para sair.'], bts: [['Entendi', fecha, 1]] }),
    cores: () => ({ aba: 'timbres', alvo: '#corpad', t: 'Mudar a cor do pad', p: ['Clique no pad e depois na cor. Ela vai para o teclado quando você enviar os timbres.'], bts: [['Entendi', fecha, 1]] }),
    tirar: () => ({ aba: 'timbres', alvo: fm() ? '#fmteclas' : '#dpads', t: 'Tirar um timbre', p: [fm() ? 'Clique na tecla e em “Tirar desta tecla”. Depois envie de novo para o FM-1.' : 'Clique no × do pad. Depois envie de novo para o teclado.'], bts: [['Entendi', fecha, 1]] }),
    guarda: () => ({ aba: 'timbres', alvo: '#cfgnome', t: 'Salve a sua montagem aqui', p: ['Dê um nome e clique em Salvar configuração. Baixa um arquivo .stage37, que você abre quando quiser.', 'Dá para ter uma para cada show.'], bts: [['Entendi', fecha, 1]] }),
    tempo: () => ({ t: 'Leva alguns minutos', p: ['O tempo muda com o computador e o cabo. Deixe a aba aberta e não mexa no cabo até aparecer “Pronto”.'], bts: [['Instalar', () => { plano = 'novo'; vai('novo'); }, 1], ['Entendi', fecha]] }),
    naoliga: () => ({ aba: 'instalar', alvo: '#gerro', t: 'O teclado não liga', p: [fm() ? 'Entre no modo de gravação e restaure o backup pelo M-Flasher.' : 'Entre no modo de gravação (com o m-bootloader, segure SEQ REC ao ligar) e restaure o backup pelo M-Flasher.', 'Não fez backup? Conte o que aconteceu, com o modelo e a versão.'], bts: [['Quero contar', () => vai('conta'), 1], ['Entendi', fecha]] }),
    sf2: () => ({ aba: 'pendrive', alvo: '#sf2gratis', t: 'Timbres gratuitos para baixar', p: ['São 28 timbres e um pacote com 309. Baixe o que quiser e converta aqui para o pendrive.', 'Um SoundFont também pode entrar na memória do teclado, pela aba Timbres.'], bts: [['Entendi', fecha, 1], ['Trazer um timbre meu', () => vai('t5')]] }),
    velhas: () => ({ aba: 'versoes', alvo: '[data-aba="versoes"] .passo', t: 'As versões antigas estão aqui', p: ['Cada quadro tem o arquivo de uma versão. O último explica como instalar.'], bts: [['Entendi', fecha, 1]] }),
    pdf: () => ({ aba: 'manual', alvo: '[data-aba="manual"] .passo', t: 'O manual está aqui', p: ['Escolha português ou inglês, e o arquivo abre em PDF.'], bts: [['Entendi', fecha, 1]] }),
    /* instalar */
    navegador: () => ({ t: 'Este navegador não fala com o teclado', p: ['Abra este site no Google Chrome, no computador ou em um celular Android. No iPhone ou iPad, abra pelo aplicativo MIDIWeb Browser, da App Store.'],
      bts: [['Copiar o endereço do site', copia, 1], ['Fechar', fecha]] }),
    cabo: () => ({ t: 'Ligue o teclado no USB', p: ['Use um cabo que passe dados. Alguns cabos de celular só carregam, e com eles o site não acha o teclado.', 'Feche outros programas que usem o teclado.'],
      bts: [['Já liguei', () => vai('versao'), 1]] }),
    versao: () => ({ aba: 'instalar', alvo: '.passo .verteclado', t: 'Clique aqui', p: ['Assim eu vejo qual firmware está no seu teclado.', 'Se o Chrome perguntar dos dispositivos MIDI, clique em Permitir.'] }),
    nada: () => ({ aba: 'instalar', alvo: '.passo .verteclado', t: 'Não achei o teclado', p: ['Confira se ele está ligado e se o cabo está firme. Se estiver tudo certo, troque o cabo ou a porta USB.', 'Depois clique aqui de novo.'] }),
    semmidi: () => ({ aba: 'instalar', alvo: '.passo .verteclado', t: 'O Chrome não deixou', p: ['Clique no ícone ao lado do endereço do site e deixe “Dispositivos MIDI” em Permitir.', 'Depois clique aqui de novo.'] }),
    estranho: () => ({ aba: 'instalar', alvo: '.passo .verteclado', t: fm() ? 'Não reconheci este aparelho' : 'Este não é o teclado certo', p: ['O Stage 37 é só para o SMK-37 Pro, o SMK-37 Elite, o MKE-P37 e o FM-1. Deixe só o seu teclado ligado no USB e clique aqui de novo.'] }),
    presa: () => ({ aba: 'instalar', alvo: '.passo .verteclado', t: 'Desligue e ligue o teclado', p: ['Ele ficou parado no meio de outra atualização. Quando a tela voltar, clique aqui de novo.'] }),
    antigofm: () => ({ aba: 'instalar', alvo: '#gv15', t: 'Seu FM-1 precisa do V16 antes', p: ['O Stage 37 instala saindo do firmware original da M-VAVE, V15 ou V16. Coloque o V16 pelo programa M-UPGRADE, que está na página de downloads da M-VAVE.'],
      bts: [['Já está no V16', () => vai('versao'), 1]] }),
    antigo: () => ({ aba: 'instalar', alvo: '#v016 > summary', t: 'Seu teclado precisa do V016 antes', p: ['Ele está com um firmware mais antigo, e assim o Stage 37 não instala. O V016 é o firmware original da M-VAVE.', 'Você pode usar o programa da M-VAVE, que é o caminho oficial, ou fazer por aqui, que é um jeito novo e ainda em teste.'],
      bts: [['Usar o programa da M-VAVE', () => vai('mupgrade'), 1], ['Fazer por aqui', () => vai('baixa')]] }),
    mupgrade: () => ({ aba: 'instalar', alvo: '#v016 .dentro > p', t: 'Pelo programa da M-VAVE', p: ['Siga o que está neste quadro. Quando o teclado estiver no V016, volte aqui.'], bts: [['Já está no V016', () => vai('versao'), 1]] }),
    baixa: () => ({ aba: 'instalar', alvo: '#v016 .passos li', t: 'Baixe o arquivo do seu modelo', p: ['Clique no nome do teclado que você tem. O arquivo vem direto da M-VAVE.'], bts: [['Já baixei', () => vai('arquivo'), 1]] }),
    arquivo: () => ({ aba: 'instalar', alvo: '#ofsolta', t: 'Escolha o arquivo que você baixou', p: ['Clique aqui e procure na pasta Downloads. O nome termina em .fwsc.'] }),
    arquivoruim: () => ({ aba: 'instalar', alvo: '#ofsolta', t: 'Esse arquivo não serve', copia: '#ofstatus', p: ['Clique aqui para escolher outro.'], bts: [['Baixar de novo', () => vai('baixa')]] }),
    v016: () => ({ aba: 'instalar', alvo: '#ofinst', t: 'Arquivo certo! Agora clique aqui', p: ['Vai abrir uma janela com avisos. Leia, marque cada um e confirme.'] }),
    instala: () => ({ aba: 'instalar', alvo: '#instalar', t: 'Tudo certo com o teclado. Clique aqui', p: ['Vai abrir uma janela com avisos. Leia, marque cada um e confirme.', plano === 'novo' ? 'O teclado recebe 12 timbres prontos. Depois você troca quando quiser.' : 'Vão os timbres que estão montados no site.'] }),
    outro: () => ({ aba: 'instalar', alvo: '#instalar', t: 'Seu teclado está com outro firmware', p: ['Ele não está com o firmware original. Dá para tentar: clique aqui. Se não completar, volte antes ao ' + (fm() ? 'V16' : 'V016') + ' da M-VAVE.'] }),
    continua: () => ({ aba: 'instalar', alvo: '#instalar', t: 'Vamos terminar a instalação', p: ['O teclado parou no meio de uma instalação. Clique aqui e ela continua.'] }),
    gravando: () => ({ alvo: '#envio', t: 'Estou gravando. Não mexa no cabo!', p: ['Não desligue o teclado e deixe esta aba aberta. Leva alguns minutos, e o teclado reinicia sozinho.'],
      obs: 'Se o navegador travar, não desligue o teclado: feche o Chrome, abra o site de novo e clique em Instalar. A instalação continua.' }),
    parou: () => { const e = oficial ? ['instalar', '#ofinst', '#ofstatus'] : plano === 'tim' ? ['timbres', '.passo .enviar', '#inststatus'] : plano === 'ctl' ? ['controlador', '#ctlpanel .enviar', '#inststatus'] : ['instalar', '#instalar', '#inststatus'];
      return { aba: e[0], alvo: e[1], t: 'Ainda não foi', copia: e[2], p: ['Quando estiver pronto, clique aqui para tentar de novo.'] }; },
    v016ok: () => ({ aba: 'instalar', alvo: '#instalar', t: 'O V016 está no teclado!', p: ['Espere a tela do teclado voltar. Agora clique aqui para instalar o Stage 37.'] }),
    pronto: () => (plano === 'novo' ? { t: 'Pronto! Seu teclado está com o Stage 37', p: fm() ? ['Ligue a saída MIDI OUT do seu teclado na entrada MIDI IN do FM-1 e toque.', 'Para tocar sem cabo, segure a primeira tecla preta por 1 segundo e escolha o seu teclado na lista do Bluetooth.', 'Cada tecla branca do FM-1 é um timbre. Aperte duas juntas para somar um segundo som.'] : ['Aperte um pad de cima e toque. Cada pad de cima é um timbre, e os de baixo somam um segundo som.'],
      bts: [['Ver o manual', () => { fecha(); location.hash = '#manual'; }, 1], ['Escolher outros timbres', () => { plano = 'tim'; vai('t1'); }], ['Fechar', fecha]] }
      : { t: 'Pronto! Está tudo no teclado', p: [plano === 'ctl' ? 'Aperte PATCH no teclado para entrar no modo controlador, e de novo para sair.' : fm() ? 'Quando a tela dele voltar, é só escolher o timbre e tocar.' : 'Quando a tela dele voltar, é só escolher o pad e tocar.'],
        bts: [['Fechar', fecha, 1], ['Fazer outra coisa', () => vai('menu')]] }),
    confira: () => ({ t: 'Quase lá', copia: oficial ? '#ofstatus' : '#inststatus', p: ['Quando a tela do teclado voltar, eu confiro de novo.'], bts: [['Conferir', () => vai('versao'), 1], ['Fechar', fecha]] }),
  };

  function copia() {
    const b = balao.querySelector('.gbts button');
    const ok = () => { b.textContent = 'Endereço copiado'; }, nao = () => { b.textContent = location.origin + location.pathname; };
    if (navigator.clipboard) navigator.clipboard.writeText(location.origin + location.pathname).then(ok, nao); else nao();
  }
  const par = (txt, cl) => { const p = document.createElement('p'); if (cl) p.className = cl; p.textContent = txt; return p; };
  function vai(n) {
    passo = n;
    if (!balao) {
      for (const r of ['duvida', 'festa']) new Image().src = foto(r);   /* ja deixa os outros rostos prontos */
      luz = document.createElement('div'); luz.id = 'gluz';
      balao = document.createElement('div'); balao.id = 'gbalao'; balao.setAttribute('role', 'dialog'); balao.setAttribute('aria-labelledby', 'gtit');
      document.body.append(luz, balao);
      quadro = requestAnimationFrame(segue);
    }
    const d = PASSOS[n]();
    const x = document.createElement('button'); x.className = 'gx'; x.textContent = '×'; x.setAttribute('aria-label', 'Fechar o guia'); x.onclick = fecha;
    const cab = document.createElement('div'); cab.className = 'gcab'; cab.innerHTML = rosto(n);
    const tx = document.createElement('div'); tx.className = 'gtxt'; tx.setAttribute('aria-live', 'polite');
    const h = document.createElement('h4'); h.id = 'gtit'; h.textContent = d.t; tx.append(h);
    if (d.copia) { const t = limpo(document.querySelector(d.copia)); if (t) tx.append(par(t, 'galerta')); }
    d.p.forEach((t) => tx.append(par(t)));
    if (d.obs) tx.append(par(d.obs, 'gobs'));
    if (d.busca) { const f = campo(); if (/^(achei|naoachei)$/.test(n)) f.firstChild.value = pergunta; tx.append(f); }
    if (d.bts) {
      const l = document.createElement('div'); l.className = 'gbts' + (d.lista ? ' lista' : '');
      d.bts.forEach(([t, f, forte, mini]) => { const b = document.createElement('button'); if (mini) { const tt = document.createElement('b'), m = document.createElement('small'); tt.textContent = t; m.textContent = corta(mini, 120); b.append(tt, m); } else b.textContent = t; if (forte) b.className = 'forte'; b.onclick = f; l.append(b); });
      tx.append(l);
    }
    const seta = document.createElement('i'); seta.className = 'gponta'; seta.hidden = true;
    cab.append(tx); balao.replaceChildren(x, cab, seta);
    aba = d.aba || '';
    if (aba && (location.hash || '#inicio') !== '#' + aba) location.hash = '#' + aba;
    if (n === 'volta' || n === 'outroerro') $(n === 'volta' ? 'gvolta' : 'gerro').open = true;
    if (/^(antigo|mupgrade|baixa|arquivo|arquivoruim|v016)$/.test(n)) $('v016').open = true;
    alvo = d.alvo || null;
    const fechado = alvo && (alvo.closest ? alvo : aba === 'pendrive' ? document.querySelector(alvo) : null);   /* a aba Pendrive e feita de topicos que abrem */
    if (fechado) for (let e = fechado.closest('details'); e; e = e.parentElement.closest('details')) e.open = true;   /* a resposta esta num quadro fechado */
    setTimeout(rola, 90);
    const b1 = balao.querySelector('.gbts .forte'); if (b1) b1.focus({ preventScroll: true });
  }
  const oAlvo = () => { const e = alvo && (alvo.closest ? alvo : document.querySelector(alvo)); return e && e.getClientRects().length ? e : null; };
  /* deixa o alvo e o balao cabendo juntos: o alvo sobe para logo abaixo do topo, e o balao fica embaixo dele */
  function rola() {
    const e = oAlvo(); if (!e || getComputedStyle(e).position === 'fixed' || !balao) return;
    const r = e.getBoundingClientRect(), cab = document.querySelector('.topo'), topo = Math.max(0, cab.getBoundingClientRect().height + (parseFloat(getComputedStyle(cab).top) || 0));
    const livre = innerHeight - topo - r.height - balao.offsetHeight;
    scrollTo({ top: scrollY + r.top - topo - Math.max(18, livre / 2), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  }
  matchMedia('(orientation:landscape)').addEventListener('change', () => setTimeout(rola, 350));   /* virou o celular: o alvo volta para a tela */
  function segue() {
    if (!balao) return;
    quadro = requestAnimationFrame(segue);
    const cx = !$('cfm').hidden; luz.style.display = balao.style.display = cx ? 'none' : '';
    if (cx) return;
    const e = oAlvo(), seta = balao.querySelector('.gponta'), W = document.documentElement.clientWidth, H = innerHeight, w = balao.offsetWidth, h = balao.offsetHeight;
    luz.classList.toggle('nada', !e); seta.hidden = !e;
    if (!e) {
      Object.assign(luz.style, { left: '50%', top: '50%', width: '0', height: '0' });
      const vv = window.visualViewport, V = vv ? vv.height : H, o = vv ? vv.offsetTop : 0;   /* com o teclado do celular aberto, o balao sobe */
      balao.style.maxHeight = V - 20 + 'px'; balao.style.overflowY = h >= V - 21 ? 'auto' : '';
      Object.assign(balao.style, { left: (W - w) / 2 + 'px', top: o + Math.max(10, (V - h) / 2) + 'px' });
      return;
    }
    balao.style.maxHeight = balao.style.overflowY = '';
    const r = e.getBoundingClientRect(), f = 7;
    Object.assign(luz.style, { left: r.left - f + 'px', top: r.top - f + 'px', width: r.width + 2 * f + 'px', height: r.height + 2 * f + 'px' });
    if (r.height + h + 150 > H && r.bottom + f + 16 + h > H - 8) {   /* quadro grande: o balao vai para o canto, para nao tapar o que a pessoa precisa ler */
      seta.hidden = true;
      Object.assign(balao.style, { left: W - w - 12 + 'px', top: H - h - 12 + 'px' });
      return;
    }
    const embaixo = r.bottom + f + 16 + h <= H - 8 || r.top < h + 30;
    const topo = embaixo ? Math.min(r.bottom + f + 16, H - h - 8) : r.top - f - 16 - h;
    const esq = Math.max(12, Math.min(W - w - 12, r.left + Math.min(r.width, 260) / 2 - 60));
    Object.assign(balao.style, { left: esq + 'px', top: Math.max(8, topo) + 'px' });
    seta.className = 'gponta ' + (embaixo ? 'cima' : 'baixo');
    seta.style.left = Math.max(18, Math.min(w - 34, r.left + Math.min(r.width, 260) / 2 - esq - 8)) + 'px';
  }
  function fecha() {
    cancelAnimationFrame(quadro); if (luz) luz.remove(); if (balao) balao.remove();
    luz = balao = alvo = null; passo = aba = ''; dica(false);
  }
  /* dentro da caixa de avisos: o bonequinho explica o que fazer com ela */
  function dica(sim) {
    const v = $('gdica'); if (v) v.remove();
    if (!sim) return;
    const d = document.createElement('div'); d.id = 'gdica'; d.innerHTML = BONECO;
    const s = document.createElement('span'); s.textContent = 'Leia cada aviso e marque o quadradinho. Quando marcar todos, o botão verde libera.';
    d.append(s); $('cfm').querySelector('.cfbox').prepend(d);
  }
  new MutationObserver(() => { if (passo) dica(!$('cfm').hidden); }).observe($('cfm'), { attributes: true, attributeFilter: ['hidden'] });
  /* o arquivo do V016 foi conferido */
  new MutationObserver(() => {
    if (!/^arquivo/.test(passo)) return;
    const t = limpo($('ofstatus'));
    if (!$('ofinst').disabled) vai('v016');
    else if (t && !/^(Conferindo|Checking|Escolha|Choose)/.test(t)) vai('arquivoruim');
  }).observe($('ofinst').closest('.dentro'), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['disabled'] });
  /* o que o app.js conta: a versao lida e o andamento do envio */
  addEventListener('stage37', (ev) => {
    if (!passo) return;
    const { que, r } = ev.detail;
    if (que === 'versao') vai({ nada: 'nada', semmidi: 'semmidi', estranho: 'estranho', antigo: fm() ? 'antigofm' : 'antigo', aberto: 'antigofm', 'ota-mvave': 'presa', 'ota-nosso': 'continua', outro: 'outro', stage: 'stage' }[r] || 'instala');
    else if (que === 'pad') { if (passo === 't2') vai(falta() ? 'cheio' : 't3'); }
    else if (que === 'config') { if (passo === 'atuarq') liga(); }
    else if (que === 'smk') { if (passo === 'c5') vai('c6'); }
    else if (que === 'mapa') { if (passo === 'c5' || passo === 'c6') vai('c3'); }
    else if (que === 'oficial') oficial = true;
    else if (que === 'stage') oficial = false;
    else if (que === 'gravando') vai('gravando');
    else if (que === 'fim') setTimeout(() => {
      if (!passo) return;
      if (r === 'Pronto' || r === 'Instalado') vai(oficial ? 'v016ok' : 'pronto');
      else if (r === 'Confira o teclado') vai('confira');
      else if (!oficial && $('v016').open && $('v016').dataset.precisa) { delete $('v016').dataset.precisa; vai('antigo'); }
      else vai('parou');
    }, 0);
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && passo && $('cfm').hidden) fecha(); });
  /* nestes passos o proprio clique da pessoa leva ao seguinte */
  addEventListener('click', (e) => {
    if (passo === 't1' && e.target.closest('#dpads, #fmteclas') && e.target.tagName !== 'EM') setTimeout(() => { if (passo === 't1') vai('t2'); }, 250);
    else if (passo === 'c1' && e.target.closest('#dpads, #knobs, #faders, #r_pitch, #r_mod')) setTimeout(() => { if (passo === 'c1') vai('c2'); }, 250);
  }, true);
  /* trocou de aba no meio: o guia sai da frente (o convite continua nas abas) */
  addEventListener('hashchange', () => { if (passo && aba && (location.hash || '#inicio') !== '#' + aba) fecha(); });
  /* os convites: data-g diz por onde comecar (sem ele, a pergunta inicial) */
  document.querySelectorAll('.gchama').forEach((c) => { c.insertAdjacentHTML('afterbegin', BONECO);
    c.querySelector('button').onclick = () => { const g = c.dataset.g; if (g) plano = { t: 'tim', c: 'ctl' }[g[0]] || 'novo'; vai(g || 'oi'); };
    if (!c.dataset.g) { c.classList.add('tem'); c.append(campo()); } });
  window.Guia = { vai, fecha, procura, passo: () => passo, achados: () => achados, alvo: () => alvo };
})();
