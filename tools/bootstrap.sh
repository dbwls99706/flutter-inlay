#!/bin/bash
# Optional compiler setup. Use an empty folder for a fresh checkout.
set -euo pipefail
: "${RTKIT:?Set RTKIT to an empty folder}"
mkdir -p "$RTKIT"
cd "$RTKIT"
if [ -e rattle-wasm ] || [ -e release ] || [ -e rattle ];then
  echo 'Use a new toolchain cache directory.' >&2
  exit 1
fi
checkout() {
  git init -q "$1"
  git -C "$1" fetch --depth=1 "$2" "$3"
  git -C "$1" checkout --detach FETCH_HEAD
  test "$(git -C "$1" rev-parse HEAD)" = "$3"
}
checkout rattle-wasm https://github.com/mikamika06/rattle-wasm.git eddf482896cb6552ec5566c951a60f856d181f8c
source rattle-wasm/scripts/pins.sh
checkout rattle "$upstream_url" "$upstream_commit"
curl --fail --location --retry 2 -o release.tar.zst "$release_url"
echo "$release_sha256  release.tar.zst" | sha256sum -c -
mkdir -p release
zstd -dc release.tar.zst | tar xf - -C release --strip-components 1 --wildcards \
  '*/bin/rattle' '*/lib' '*/toolchain/root/bazel-out/k8-fastbuild/bin/library/*/*.rt[ico]'
echo "$compiler_sha256  release/bin/rattle"|sha256sum -c -
