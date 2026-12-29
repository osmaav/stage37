#!/bin/sh
# compila o simulador e roda um roteiro: sim.sh ROTEIRO PASTA_DE_SAIDA
set -e
cd "$(dirname "$0")"
[ -z "$STAGE37_SITE" ] && [ -f local.env ] && . ./local.env   # opcional: STAGE37_SITE=pasta do site (padrao: docs)
S="${STAGE37_SITE:-$PWD/docs}"
export PATH="$PWD/venv/Scripts:$PATH" PYTHONUTF8=1 X0X_FONTSET=terminus
mkdir -p app/build/gen sim
python base/tools/gen_font.py app/build/gen/felucca_font.h >/dev/null
python base/tools/gen_words.py app/words.tsv app/web/words app/build/gen/ann_words.h >/dev/null
python app/tools/gen_tela.py app/build/gen
node app/tools/gera_banco.js "$S" >/dev/null
INC="-Ibase/device -Ibase/include -Ibase/lib -Iapp -Iapp/dsp -Iapp/build/gen"
# PLACA=fm1 sh sim.sh ...: o simulador do FM-1 (o modulo de som), em sim/palco_fm1.exe
if [ "$PLACA" = fm1 ]; then EXE=sim/palco_fm1.exe; DEF=""; else EXE=sim/palco.exe; DEF="-DBOARD_SMK37=1"; fi
python -m ziglang cc -O2 -ffp-contract=off -fno-sanitize=undefined -std=c99 -w -DPLAT_HOST $DEF -D_POSIX_C_SOURCE=199309L $INC \
    -o $EXE base/host/plat_host.c app/dsp/palco.c
[ -n "$1" ] && mkdir -p "$2" && ./$EXE "$1" "$2"
