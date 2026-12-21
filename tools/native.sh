#!/bin/bash
set -euo pipefail
project=$(cd "$(dirname "$0")/.." && pwd)
cd "${RTKIT:?Set RTKIT to the toolchain cache folder}"
libs=(core os access global alloc heap std)
options=()
objects=()
for crate in "${libs[@]}"; do
  options+=(--interface "stage/$crate.interface" --codegen-interface "stage/$crate.codegen-interface")
  objects+=("stage/$crate.object")
done
args=(--library-crates core,os,access,heap,global,alloc,std --crate-name fold)
release/bin/rattle object --baseline "${args[@]}" --output mir/fold.object "${options[@]}" "$project/src/main.rt"
release/bin/rattle link --unproved "${args[@]}" --output mir/fold.native "${objects[@]}" mir/fold.object
chmod +x mir/fold.native
