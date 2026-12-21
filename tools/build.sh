#!/bin/bash
set -euo pipefail
project=$(cd "$(dirname "$0")/.." && pwd)
cd "${RTKIT:?Set RTKIT to the toolchain cache folder}"
source rattle-wasm/scripts/pins.sh
test "$(git -C rattle rev-parse HEAD)" = "$upstream_commit"
test "$(git -C rattle-wasm rev-parse HEAD)" = eddf482896cb6552ec5566c951a60f856d181f8c
echo "$compiler_sha256  release/bin/rattle"|sha256sum -c -
export TREE=rattle/rattle STAGE=stage RATTLE=release/bin/rattle
if [ ! -x tool/rattle-wasm ];then
 rattle-wasm/scripts/stage.sh release stage
 rattle-wasm/scripts/build-with-rattle.sh tool
fi
if [ ! -s mir/std.rtm ]; then rattle-wasm/scripts/mir.sh mir library; fi
rattle-wasm/scripts/mir.sh mir fold "$project/src/main.rt"
tool/rattle-wasm --crate-name fold --output "$project/dist/fold.wasm" mir/{core,os,access,global,alloc,heap,std,fold}.rtm 2>"$project/dist/build-report.txt" || { cat "$project/dist/build-report.txt"; exit 1; }
wc -c "$project/dist/fold.wasm"
