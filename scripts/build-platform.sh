#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
case "$(uname -s)" in
 Linux) platform=linux ;;
 Darwin) platform=mac ;;
 *) echo 'Bu betik yalnız Linux veya macOS üzerinde çalışır.' >&2; exit 1 ;;
esac
if [ "$platform" != "mac" ]; then
 echo 'Bu kaynak klasörü hedef işletim sisteminde derlenmeli.' >&2
 exit 1
fi
export MACOSX_DEPLOYMENT_TARGET="${MACOSX_DEPLOYMENT_TARGET:-13.0}"
node scripts/notarize-macos.cjs --preflight
node scripts/prepare-macos-mpv.cjs
case "$(node -p process.arch)" in
 arm64) mpv_platform=osx-arm64 ;;
 x64) mpv_platform=osx-64 ;;
 *) echo "Desteklenmeyen macOS mimarisi" >&2; exit 1 ;;
esac
export OSPLAYER_LIBMPV="$PWD/.build-tools/mpv-$mpv_platform/lib/libmpv.2.dylib"
node scripts/mpv-dependency-tree.cjs
npm ci --include=dev
if [ -z "${NODE_HEADERS:-}" ]; then
 node_version="$(node -p 'process.versions.node')"
 mkdir -p .build-tools
 curl --fail --location "https://nodejs.org/dist/v${node_version}/node-v${node_version}-headers.tar.gz" -o .build-tools/node-headers.tar.gz
 tar -xzf .build-tools/node-headers.tar.gz -C .build-tools
 export NODE_HEADERS="$PWD/.build-tools/node-v${node_version}/include/node"
fi
node scripts/build-macos-icon.cjs
npm run typecheck
npm run build
npm run build:native
node --test tests/*.test.cjs
node scripts/smoke-macos-mpv.cjs
node node_modules/electron-builder/out/cli/cli.js --config electron-builder.platform.json --"$platform" --"$(node -p process.arch)" --publish never

node scripts/verify-packaged-mpv.cjs

node scripts/notarize-macos.cjs --verify-release
