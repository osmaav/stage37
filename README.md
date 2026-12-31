# Stage 37

*In English:* Stage 37 is a free, open-source (GPL-3.0) stage-keyboard firmware for the **M-VAVE SMK-37 Pro** (also built for the SMK-37 Elite and the MKE-P37, the same keyboard under other names; those two builds are new and still being tested on real devices): up to 16 sounds on the top pads, in two banks (acoustic piano, DX piano, electric piano, organ with Leslie, strings, pads, synth leads), a second sound layered from the bottom pads, and scale, chord, arpeggiator and note repeat, and a MIDI controller mode on the PATCH button. There is also a version for the **M-VAVE FM-1**, new and still being tested, that turns it into a sound module: 16 sounds on the white keys, played from another keyboard over MIDI IN, USB or Bluetooth MIDI. The site currently installs **1.3.0 beta 10, a test version**; 1.2.2 is the last stable release. You choose the sounds and install over USB on the project page, https://williamteclado.github.io/stage37/ (in Portuguese and English). Unofficial, not affiliated with M-VAVE.

---

Firmware de palco, gratuito e aberto, para o teclado **M-VAVE SMK-37 Pro**. Há também versões para o **SMK-37 Elite** e o **MKE-P37** (o mesmo teclado com outro nome), novas e ainda em teste em aparelho de verdade.
O **FM-1** também tem a sua versão, como módulo de som.

- Até 16 timbres nos pads de cima, em dois bancos (12 já vêm prontos): piano acústico, DX, piano elétrico, órgão com Leslie, strings, pads, solos de synth.
- Layer nos pads de baixo: um segundo timbre somado ao primeiro, com volume, cutoff, reverb e oitava próprios.
- Escala, acorde com uma tecla, arpejador e NOTE REPEAT.
- Modo controlador (botão PATCH): o teclado manda MIDI por USB e pelo MIDI OUT, com nota, CC ou Program Change em cada pad.
- Tudo é montado num site, que também instala o firmware pelo cabo USB.

**Site: https://williamteclado.github.io/stage37/**

Firmware não oficial, sem ligação com a M-VAVE. Instale por sua conta e faça backup antes; a aba Instalar do site
mostra como.

## Stage 37 no FM-1

No FM-1 o Stage 37 é um módulo de som: quem toca é outro teclado, ligado no MIDI IN, no USB ou no Bluetooth. Esta versão é
nova e ainda está em teste.

- Cada tecla branca é um timbre: são 16 lugares, 8 já vêm prontos. Duas teclas juntas ligam o layer.
- Bluetooth: segurar a primeira tecla preta por 1 segundo procura os aparelhos de Bluetooth MIDI ligados por perto e mostra a lista na tela. O FM-1 também aceita a conexão de um celular ou computador.
- Pendrive (novo na 1.3, ainda sem teste em aparelho): segurar a segunda tecla preta por 1 segundo abre a lista. Toca músicas em WAV junto com os timbres e guarda um timbre grande em cada tecla. O pendrive ocupa a porta USB, então o outro teclado entra pelo MIDI IN ou pelo Bluetooth.
- Arpejador, repetição de notas, escala, acorde, equalizador e Program Change de 1 a 16.
- A primeira instalação sai do firmware original V15 ou V16 da M-VAVE. O modo controlador é só do SMK-37.

## Versão 1.3.0 beta 10, em teste

É a versão que o site instala agora. Pode ter defeito: não use no show nem no culto. A última estável é a 1.2.2, na aba Versões antigas do site e em Releases.

- Segundo teclado ligado no SMK-37, por USB ou Bluetooth, com timbre próprio (SMK-37 Pro e Elite).
- Timbres grandes tocando direto do pendrive, e cada pad lembra o seu. No FM-1, cada tecla branca lembra o seu.
- Corrigido em 30/12 na beta 10: os ajustes salvos (segurar o pad ou a tecla por 3 segundos) num pad com timbre do pendrive se perdiam ao desligar. Quem já tinha a beta 10 precisa instalar de novo e salvar outra vez.
- Mudou em 30/12 na beta 10 (SMK-37): o transpose saiu do knob 7 e foi para o GLOBE, no knob 8. O knob 7 ficou livre. Quem atualiza tem o transpose zerado uma vez. Na tela ele aparece como TRANSPOSE (TRANSP no alto), e não mais como TOM.
- Novo na beta 10, na música do pendrive: pausa (SEQ PLAY), avançar e voltar 5 segundos (knob 2), mudar o tom sem mudar o andamento (knob 3) e partes como estrofe, refrão e ponte, marcadas no site e escolhidas pelas setas. O arquivo também pode tocar sem parar, para um pad contínuo. Um pad de sample do banco 2 pode guardar um áudio do pendrive, como uma vinheta: com ele escolhido na lista, segure o pad por 1 segundo (esta parte ainda só rodou no simulador). No banco de fábrica, a FLAUTA volta no lugar da STRINGS SLOW. Já rodou num SMK-37 Elite; subindo mais de 3 meios tons, a música pode dar uma engasgada.
- Mudou na beta 9: banco de fábrica novo, com 12 timbres (PNO COMPACT, DX PIANO, PAD LOW, CRISTAL, GOSPEL, FULL ORGAN, MINI BASS, MINI LEAD, DX FULLTINES, PULSAR, BRASS SWELL e STRINGS SLOW); ARP, NOTE REPEAT, SCALE e CHORD desligam em 1,5 segundo; instalação pelo iPhone e pelo iPad com o aplicativo MIDIWeb Browser.
- Mudou na beta 8: 23 timbres na biblioteca do site (bells, sinos, corais, sanfona, violão, harpa, flauta de pã e sax), a roda MOD abrindo o filtro nos pads de sintetizador e os oito drum pads do banco 2 sempre prontos.
- Samples nos pads: um kit de worship nos pads de cima do banco 2 e bateria nos de baixo. Dá para trocar por áudios seus.
- Botão FX com filtro, efeitos, reverb e shimmer em quatro telas.
- Até 8 presets no modo controlador, trocados pelas setas.
- ARP, NOTE REPEAT, SCALE e CHORD: um clique liga e abre os ajustes, segurar 1,5 segundo desliga.
- Bluetooth: o anúncio agora traz o mesmo campo de fabricante do firmware original, para o adaptador MS1 da M-VAVE encontrar o teclado. Falta testar com o adaptador de verdade.
- PNO COMPACT, HONKY-TONK, GRAND e UPRIGHT 2 na biblioteca, e um editor de timbres no site.
- O firmware vai sempre completo. As versões sem Bluetooth ou sem o pendrive saíram.
- No FM-1 e no MKE-P37 a 1.3 ainda não rodou em aparelho de verdade.

## Versão 1.2.2

Correção da 1.2.1. Vale a pena atualizar o SMK-37 e o MKE-P37; no FM-1 nada muda.

- Pedal de sustain: com alguns pedais, pisar trocava o timbre, mexia nos volumes ou na modulação. O teclado agora ignora por um instante os sensores que o pedal perturba.
- Pendrive: a leitura podia parar sozinha depois de alguns segundos, como se ele tivesse sido tirado (SMK-37 Pro e Elite). Corrigido.

## Versão 1.2.1

Correção da 1.2.0. Vale a pena atualizar.

- Timbres sem som: sem nenhum órgão nem Rhodes nos pads, os timbres de sintetizador (MOOG BASS, leads, pads e outros) ficavam mudos, só com o nome na tela. Corrigido em todos os modelos.
- Um timbre que nunca foi salvo entra com o volume de fábrica, e não mais com o do timbre anterior.
- Mais folga antes do limite no layer com os faders altos. A música do pendrive também passa por ele.
- Bluetooth: cada nota vai completa, para os aplicativos que se confundiam quando várias saíam juntas (SMK-37 Pro e Elite).
- No site: 128 timbres FM de fábrica da M-VAVE na biblioteca, aba Feedback e a volta ao firmware original V016 pelo navegador (nova, ainda em teste).

## Versão 1.2.0

- Segundo banco de pads, com lugar para mais 8 timbres (KNOB BANK + FADER BANK juntos trocam de banco).
- SCALE, CHORD, ARP e NOTE REPEAT: um clique liga, outro desliga, segurar 3 segundos abre os ajustes. O Leslie fica no knob 4 e na roda de modulação.
- GLOBE abre os ajustes com um toque: canais das teclas, pads, knobs, faders, pitch e modulation, pedal e sensibilidade das teclas.
- Dá para instalar sem o Bluetooth, sem o pendrive ou sem os dois e ganhar memória para timbres.
- O Bluetooth liga e desliga segurando o botão BT, no modo controlador.
- No site: conversor de presets do Midi Suite (.smk37) para o modo controlador, um assistente que mostra onde clicar e o timbre UPRIGHT (piano de armário).

## Versão 1.1

- Knobs com cutoff, ataque, release e efeito; com KNOB BANK aceso eles mexem no layer. O release vale para todos os timbres.
- Equalizador de grave, médio e agudo nos knobs 5 a 7, com KNOB BANK aceso.
- Modo controlador novo (botão PATCH): dois bancos, 32 pads, Note, Momentary, Toggle, Program e Custom, canal das teclas, pitch e modulation, sensibilidade das teclas.
- MIDI OUT além do USB.
- Pedal de sustain normal ou invertido, ou pedal de expressão.
- Bateria na tela, FX solta notas presas, controle de fim do som no conversor do site e site em inglês.
- SMK-37 Pro e Elite: MIDI por Bluetooth no modo controlador e música do pendrive (WAV) tocando junto com os timbres, pelo botão SEQ. O site tem uma aba que converte a música para o pendrive.
- Banco de fábrica novo: PIANO, DX PIANO, MOOG BASS, PAD LOW, GOSPEL, FULL ORGAN, FLAUTA e MINI LEAD.
- As teclas vêm de fábrica no modo pesado (knob 6 muda). Os valores dos knobs 5 a 8 ficam 8 segundos na tela, e FADER BANK deixa eles fixos.

## Limitação conhecida


O processador do SMK-37 é pequeno. Um timbre por vez toca sem problemas. Com dois timbres juntos (layer), o som
pode dar estalos, principalmente com 5 notas ou mais e com o pedal: use de preferência um timbre por vez.

## O que tem aqui

| Pasta | O que é |
| --- | --- |
| `app/` | O firmware: telas e controles (`app.c`), o motor de som (`dsp/palco.c`) e os motores vindos de outros projetos (`dsp/gpl/`). |
| `base/` | A plataforma do teclado: fm1-base e felucca-bsp (MPL-2.0). |
| `docs/` | O site, do jeito que está no ar, com os firmwares compilados em `docs/fw/`. |
| `sim/` | Compilação (`compila.py`), roteiros de teste do simulador (`t*.txt`; no FM-1, `f*.txt`) e os testes do pacote de instalação. |
| `web/` | A cola que leva o motor de som para o navegador (WebAssembly). |

## Compilar

O site já entrega o firmware compilado. Para compilar por conta própria é preciso o compilador e o SDK AC79 da JieLi,
que não fazem parte deste repositório; `base/README.md` explica o que a plataforma pede. Com eles em `toolchain/`:

```sh
python sim/compila.py --sem-banco      # gera app/build/smk37/stage37.bin (SMK-37 Pro)
python sim/compila.py --sem-banco --model elite   # SMK-37 Elite (ou --model mke: MKE-P37)
python sim/compila.py --sem-banco --ble --pendrive  # com Bluetooth e pendrive, como o site entrega no Pro, no Elite e no FM-1
python sim/compila.py --sem-banco --fm1 --ble --pendrive  # FM-1, com Bluetooth e pendrive
sh sim.sh sim/t2.txt saida             # compila o simulador e roda um roteiro de teste
```

As quatro variantes que o site usa são `--sem-banco` sozinho (completo), com `--sem-rhodes`, com `--sem-orgao` e com
os dois (básico). O banco de timbres não vai dentro do firmware: o site monta o banco e cola depois dele.

## Licença e créditos

O Stage 37 é software livre sob a GPL-3.0 (`LICENSE`). Ele existe graças ao trabalho de outros projetos abertos:
OrganVave e FMini-1 (Guilherme Ruppert), setBfree, Frodhes (Leonardo Mirabal), Felucca (Leo Kuroshita), fm1-base,
Clouds (Émilie Gillet), Salamander Grand Piano (Alexander Holm), GeneralUser GS (S. Christian Collins), a pilha Bluetooth
da fm1-base (Charles Vestal), o USB host da felucca-bsp e o FatFs (ChaN).
A lista completa, com a licença de cada parte, está em `CREDITS.md`.

Criado por William Teclado (@williamteclado).
