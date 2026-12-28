#!/bin/sh
# copia para o site o que o botao "Baixar firmware" precisa: as 4 variantes (sim/compila.py --sem-banco ...), o
# carregador de atualizacao e os 3 arquivos do SDK AC79 (Apache-2.0) que todo pacote leva
set -e
cd "$(dirname "$0")/../.."
[ -z "$STAGE37_SITE" ] && [ -f local.env ] && . ./local.env   # opcional: STAGE37_SITE=pasta do site (padrao: docs)
S="${STAGE37_SITE:-docs}/fw"
mkdir -p "$S"
cp app/build/variantes/completo.bin app/build/variantes/sem-rhodes.bin app/build/variantes/sem-orgao.bin app/build/variantes/basico.bin app/build/variantes/ota.bin "$S/"
# os outros modelos, cada um na sua pasta: elite e mke (sim/compila.py ... --model elite|mke) e o FM-1 (--fm1)
for m in elite mke fm1; do
    [ -f "app/build/variantes/$m/completo.bin" ] || continue
    mkdir -p "$S/$m"
    cp app/build/variantes/$m/completo.bin app/build/variantes/$m/sem-rhodes.bin app/build/variantes/$m/sem-orgao.bin app/build/variantes/$m/basico.bin app/build/variantes/$m/ota.bin "$S/$m/"
done
cp toolchain/ac79-sdk/cpu/wl82/tools/uboot.boot toolchain/ac79-sdk/cpu/wl82/tools/cfg_tool.bin toolchain/ac79-sdk/cpu/wl82/tools/cfg/eq_cfg_hw.bin "$S/"
cp base/LICENSES/Apache-2.0.txt "$S/LICENSE-Apache-2.0.txt"
ls -laR "$S"
