# compila o firmware no Windows com o compilador da JieLi extraido em toolchain/jieli
# (a base so conhece o de Linux). Sem o SDK AC79 nao monta o pacote .fwsc: so compila, liga e mede.
import os, subprocess, sys
from pathlib import Path
RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "base" / "tools"))
import build, fm1pkg_make
TC = RAIZ / "toolchain" / "jieli"
MAPA = {"pi32v2/bin/clang": "pi32/bin/clang.exe", "pi32v2/bin/ld": "pi32/bin/pi32v2-ld.exe",
        "common/bin/objcopy": "pi32/bin/llvm-objcopy.exe", "common/bin/objdump": "pi32/bin/llvm-objdump.exe"}
def tc(tool, *args):
    rel = [str(Path(a).resolve().relative_to(build.ROOT)).replace("\\", "/") if isinstance(a, Path) else a for a in args]
    if tool == "cc":
        tool, rel = "pi32v2/bin/clang", ["-target", "pi32v2", *rel]
    r = subprocess.run([str(TC / MAPA[tool]), *rel], cwd=build.ROOT, capture_output=True, text=True, errors="replace")
    if r.returncode:
        sys.stderr.write(r.stdout[-6000:] + r.stderr[-6000:])
        raise SystemExit(f"build: {tool} falhou: {' '.join(rel)[:300]}")
    if r.stderr.strip():
        sys.stderr.write(r.stderr[-3000:])
    return r.stdout
build.tc = tc
# --ble: o Bluetooth MIDI do modo controlador (app/radio/ble_own.c), com a pilha propria da fm1-base na versao que o
# SMKSYNTH usa (app/radio/fm1-base: fm1-base 1842e0b + felucca-bsp bf64799). E uma unidade a parte, com os
# cabecalhos da base nova; o mapa de RAM ganha 12 KB como no SMKSYNTH (RAMTEXT 0x5000, RAM de 0x01C05000, 108 KB)
# No FM-1 (--fm1 --ble) o Bluetooth recebe as notas: um celular se conecta, ou ele procura um teclado sem fio
BLE_NOVO = "--ble" in sys.argv
if BLE_NOVO:
    sys.argv.remove("--ble")
# no SMK-37 a versao completa ja nao cabe nos 96 KB: o mesmo mapa de 108 KB que ele usa com Bluetooth
# e no FM-1 com o pendrive
MAPA_NOVO = "--fm1" not in sys.argv or "--pendrive" in sys.argv
NOVA = RAIZ / "app" / "radio" / "fm1-base"           # (copia de ref/fm1-base-smksynth: app/radio/fm1-base/ORIGEM.md)
def ble_unidade():
    import shutil
    hal = build.OUT / "radio-hal"
    hal.mkdir(parents=True, exist_ok=True)
    for n in ("fm1_ble.h", "fm1_ble_rf.h", "fm1_rf_cal.h", "fm1_rf_regs.h", "fm1_wifi.h", "fm1_clock.h"):
        shutil.copyfile(NOVA / "bsp/chip" / n, hal / n)
    shutil.copyfile(NOVA / "bsp/chip/ble_rf_tables_v15.h", hal / "ble_rf_tables.h")
    o = build.OUT / "ble_own.o"
    inc = [hal, RAIZ / "app/radio", *(NOVA / d for d in ("include", "device", "lib", "bt/ble")),
           build.BSP / "chip", build.board_dir()]
    tc("cc", *build.CFLAGS, *build.FPU, *build.BOARD_DEFS, "-Werror=implicit-function-declaration",
       *[f"-I{Path(p).resolve().relative_to(build.ROOT)}".replace("\\", "/") for p in inc],
       "-c", RAIZ / "app/radio/ble_own.c", "-o", o)
    return o
_tc = tc
def tc_ble(tool, *args):
    if tool == "pi32v2/bin/ld" and (BLE_NOVO or MAPA_NOVO) and "-T" in args and Path(args[list(args).index("-T") + 1]).name == "app.ld":
        a = list(args)
        o = ble_unidade() if BLE_NOVO else None
        i = a.index("-T")
        txt = Path(a[i + 1]).read_text()
        novo = txt.replace("RAMTEXT (rwx): ORIGIN = 0x01C00000, LENGTH = 0x6000",
                           "RAMTEXT (rwx): ORIGIN = 0x01C00000, LENGTH = 0x5000")
        novo = novo.replace("RAM    (rwx) : ORIGIN = 0x01C08000, LENGTH = 96K",
                            "RAM    (rwx) : ORIGIN = 0x01C05000, LENGTH = 0x1B000")
        if novo.count("0x01C05000") != 1 or "LENGTH = 0x5000" not in novo:
            raise SystemExit(f"compila --ble: o mapa de memoria da base mudou ({a[i + 1]}: {novo.count('0x01C05000')})")
        ld = build.OUT / "radio.ld"
        ld.write_text(novo)
        a[i + 1] = ld
        if o:
            a.insert(a.index("-o"), o)
        return _tc(tool, *a)
    return _tc(tool, *args)
build.tc = tc_ble
# --pendrive: o USB da felucca-bsp 135fe4b (12/12, com o host de pendrive: FELUCCA_USB_HOST_MSC) em app/usbnovo, so
# para a unity do app (o carregador de atualizacao inclui o ../chip/usb.c dele, o antigo, e nao muda)
PENDRIVE = "--pendrive" in sys.argv
if PENDRIVE:
    sys.argv.remove("--pendrive")
MEDE = "--mede" in sys.argv                  # firmware de teste: a medicao da leitura do pendrive (app/pen_tela.h)
if MEDE:
    sys.argv.remove("--mede")
_tc2 = build.tc
def tc_pen(tool, *args):
    if PENDRIVE and tool in ("cc", "pi32v2/bin/clang") and any(str(x).replace("\\", "/").endswith("device/unity.c") for x in args):
        a = list(args)
        i = next(k for k, x in enumerate(a) if str(x).startswith("-I"))
        a[i:i] = ["-DFELUCCA_USB_HOST=1", "-DFELUCCA_USB_HOST_MSC=1", "-DFELUCCA_USB_HOST_MIDI=1", "-DFELUCCA_USB_HOST_RAW=0", "-DSTAGE_PENDRIVE=1",
                  "-Iapp/usbnovo"]
        if MEDE:
            a[i:i] = ["-DSTAGE_PEN_MEDE=1"]
        if "-DPK_NO_RHODES" not in VAR and "-DPK_NO_ORGAN" not in VAR:   # versao completa: a area grande e apertada
            a[i:i] = ["-DSTAGE_PEN_ANEL_CURTO=1"]                        # (o anel do pendrive de 24 KB, pen_toca.h)
        return _tc2(tool, *a)
    return _tc2(tool, *args)
build.tc = tc_pen
if BLE_NOVO:
    build.CFLAGS = build.CFLAGS + ["-DSTAGE_BLE=1"]
if "mke" not in sys.argv and "--fm1" not in sys.argv:   # no Pro e no Elite, os botoes do que ficou de fora avisam (app.c)
    build.CFLAGS = build.CFLAGS + ([] if BLE_NOVO else ["-DSTAGE_SEM_BT=1"]) + ([] if PENDRIVE else ["-DSTAGE_SEM_PEN=1"])
if (PENDRIVE or BLE_NOVO) and "--fm1" not in sys.argv:  # dois teclados com dois timbres cada: o outro na porta USB ou sem fio (palco.h)
    build.CFLAGS = build.CFLAGS + ["-DPK_NP=4"]
if BLE_NOVO and PENDRIVE and not {"--fm1", "--sem-rhodes", "--sem-orgao"} & set(sys.argv):   # tudo junto: as duas areas de memoria no limite (palco.c)
    build.CFLAGS = build.CFLAGS + ["-DSTAGE_TROCA_RAM=1"]
if PENDRIVE and "--fm1" not in sys.argv:       # o timbre que toca do pendrive (palco.h, TEM_PENT)
    build.CFLAGS = build.CFLAGS + ["-DSTAGE_PENT=1"]
if "--dois" in sys.argv:                                 # so para medir no emulador: os dois teclados ligados desde o comeco
    sys.argv.remove("--dois")
    build.CFLAGS = build.CFLAGS + ["-DSTAGE_TESTE_DOIS=1"]
if "--radio-emu" in sys.argv:                            # so para o emulador: liga o radio sem conferir as tensoes. NUNCA num teclado
    sys.argv.remove("--radio-emu")
    build.CFLAGS = build.CFLAGS + ["-DSTAGE_TESTE_RADIO=1"]
build.use_docker = lambda: False
build.toolchain = lambda: TC
_gen = build.generate
def generate():
    _gen()
    import shutil
    if FM1 and BLE_NOVO:                      # as telas de emergencia com uma letra so: 21 KB a mais para os timbres (app.h, APP_BIG_FONT)
        h = build.GEN / "felucca_font.h"
        h.write_text(h.read_text() + "#define FONT_B FONT_S\n")
    if SEM_BANCO:                             # o site cola o banco depois da imagem (pk_bank_ext)
        (build.GEN / "banco_padrao.h").write_text("static const uint8_t BANCO_PADRAO[] __attribute__((aligned(4))) = {0, 0, 0, 0};\n")
    else:
        shutil.copy(RAIZ / "app" / "build" / "gen" / "banco_padrao.h", build.GEN / "banco_padrao.h")   # feito por gera_banco.js (montar.sh)
build.generate = generate
SDK = os.environ.get("AC79_SDK")
if not SDK:
    fm1pkg_make.sdk_file = lambda rel: b""
    fm1pkg_make.flash_image = lambda img, key: b""
    fm1pkg_make.ufw = lambda *a: b""
    print("aviso: sem o SDK AC79, o pacote .fwsc sai vazio (so compila e mede)")
# variantes: --sem-rhodes, --sem-orgao (o site escolhe a que serve aos timbres do banco)
_rc = build.read_conf
def read_conf(path):
    c = _rc(path)
    c["o2_cflags"] = list(c.get("o2_cflags", [])) + VAR
    c["vendored"] = [v.replace("/", os.sep) for v in c.get("vendored", [])]
    if FM1:
        c["usb_product"] = "Stage 37 FM-1"
    return c
VAR = []
SEM_BANCO = "--sem-banco" in sys.argv
if SEM_BANCO:
    sys.argv.remove("--sem-banco")
    VAR.append("-DPK_BANK_EXT")
for f, d in (("--sem-rhodes", "-DPK_NO_RHODES"), ("--sem-orgao", "-DPK_NO_ORGAN")):
    if f in sys.argv:
        sys.argv.remove(f)
        VAR.append(d)
FM1 = "--fm1" in sys.argv                    # o FM-1 (modulo de som) no lugar do SMK-37
if FM1:
    sys.argv.remove("--fm1")
build.read_conf = read_conf
if "--medir" in sys.argv:                    # so para medir: finge um espaco maior, para ligar mesmo sem caber
    sys.argv.remove("--medir")
    _sb = build.set_board
    def set_board(*a):
        _sb(*a)
        print(f"espaco real do firmware: {build.APP_SLOT} B")
        build.APP_SLOT = 0xF0000
    build.set_board = set_board
sys.argv = ["build.py", str(RAIZ / "app"), "--board", "fm1" if FM1 else "smk37", *sys.argv[1:]]
sys.exit(build.main())
