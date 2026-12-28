#!/bin/sh
# compila tudo o que o site entrega em app/build/variantes: por modelo, as 4 variantes de motor (completo, sem-rhodes,
# sem-orgao, basico). O Pro e o Elite vao com Bluetooth e pendrive, e o FM-1 com Bluetooth. Os modelos rodam juntos: cada
# um tem a sua pasta de saida. (Ate a 1.2.2 havia tambem as versoes sem Bluetooth ou sem o pendrive.)
# uso: sh app/tools/variantes.sh [pasta de saida]
cd "$(dirname "$0")/../.."
V="${1:-app/build/variantes}"
um() {   # modelo pasta-da-saida pasta-do-build
    m=$1; d=$2; b=$3; r=0
    p="--model $m"; [ "$m" = fm1 ] && p="--fm1"
    ops="com"
    for o in $ops; do
        case "$m-$o" in mke-*|*-sem-os-dois|fm1-sem-bt) f="";; fm1-com) f="--ble";; fm1-com-pen) f="--ble --pendrive";; fm1-so-pen) f="--pendrive";; *-com) f="--ble --pendrive";; *-sem-bt) f="--pendrive";; *-sem-pen) f="--ble";; esac
        if [ $o = com ]; then s=$d; else s=$d/$o; fi
        mkdir -p "$s"
        for v in completo sem-rhodes sem-orgao basico; do
            case $v in completo) g="";; sem-rhodes) g="--sem-rhodes";; sem-orgao) g="--sem-orgao";; basico) g="--sem-rhodes --sem-orgao";; esac
            if python sim/compila.py --sem-banco $g $f $p > "$s/$v.log" 2>&1; then
                cp "$b/stage37.bin" "$s/$v.bin" && echo "$m $o $v $(wc -c < "$s/$v.bin")"
                [ $o = com ] && cp "$b/loader/ota.bin" "$d/ota.bin"
            else
                echo "FALHOU $m $o $v"; r=1
            fi
        done
    done
    return $r
}
um pro "$V" app/build/smk37 & p1=$!
um elite "$V/elite" app/build/smk37-elite & p2=$!
um mke "$V/mke" app/build/smk37-mke & p3=$!
um fm1 "$V/fm1" app/build & p4=$!
r=0; for p in $p1 $p2 $p3 $p4; do wait $p || r=1; done
exit $r
