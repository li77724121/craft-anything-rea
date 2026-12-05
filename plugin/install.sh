#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$PATH:$HOME/.npm-global/bin:/opt/homebrew/bin:/opt/homebrew/opt/node/bin:/usr/local/bin"
craft=${CRAFT_CLI:-"/Applications/Craft Anything.app/Contents/MacOS/craft-anything-cli"}
rea=${REA_CLI:-$(command -v rea || true)}
node=${NODE_CLI:-$(command -v node || true)}
[[ -x "$craft" ]] || { echo '找不到 Craft Anything。请先安装官方桌面版。'; exit 1; }
[[ -x "$rea" && -x "$node" ]] || { echo '找不到 REA 或 Node.js。请先安装后再运行。'; exit 1; }

if [[ -z "${GHIDRA_INSTALL_DIR:-}" ]]; then
  for engine in "$HOME"/tools/ghidra_*_PUBLIC; do
    if [[ -d "$engine" ]]; then export GHIDRA_INSTALL_DIR="$engine"; break; fi
  done
fi
if [[ -z "${JAVA_HOME:-}" ]]; then
  for java in "$HOME"/tools/jdk-25*/Contents/Home; do
    if [[ -x "$java/bin/java" ]]; then export JAVA_HOME="$java"; break; fi
  done
fi
"$node" ./probe.mjs "$PWD/rea-static.mjs" "$rea"

root="$HOME/Library/Application Support/Craft REA"
release="$(/bin/cat ./version.txt)"
[[ "$release" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo '安装包版本无效。'; exit 1; }
version="$root/$release"
gateway="$version/rea-static.mjs"
config="$HOME/Library/Application Support/craft-anything/config.toml"
umask 077
/bin/mkdir -p "$root"
stage=$(/usr/bin/mktemp -d "$root/.install.XXXXXX")
trap '/bin/rm -rf "$stage"' EXIT
"$craft" plugins-list > "$stage/plugins.json"
kind=$("$node" --input-type=module - "$stage/plugins.json" <<'JS'
import { readFileSync } from "node:fs";
const output = JSON.parse(readFileSync(process.argv[2]));
const plugin = output.result.plugins.find(entry => entry.id === "rea_static");
if (!plugin) console.log("new");
else if (plugin.kind === "mcp" && !plugin.remote && ["REA · 静态研究", "REA · 本机程序与文件研究"].includes(plugin.name)
  && plugin.runs?.includes("/rea-static.mjs ")) console.log("update");
else {
  console.error("已存在同 ID 的其他插件，未修改 Craft 设置。");
  process.exit(1);
}
JS
)

if [[ -f "$config" ]]; then
  /bin/cp -p "$config" "$stage/previous-config.toml"
fi
/bin/mkdir -p "$stage/payload"
/bin/cp ./rea-static.mjs ./probe.mjs ./check.sh "$stage/payload/"
/bin/mkdir -p "$version"
for filename in rea-static.mjs probe.mjs check.sh; do
  /bin/mv -f "$stage/payload/$filename" "$version/$filename"
done
payload=$("$node" --input-type=module - "$node" "$gateway" "$rea" "$kind" <<'JS'
const [command, script, rea, kind] = process.argv.slice(2);
const env = Object.fromEntries(["PATH", "JAVA_HOME", "GHIDRA_INSTALL_DIR"]
  .filter(key => process.env[key]).map(key => [key, process.env[key]]));
console.log(JSON.stringify({
  id: "rea_static", name: "REA · 本机程序与文件研究", command, args: [script, rea], env,
  replace: kind === "update",
}));
JS
)
"$craft" plugins-add --json "$payload" > "$stage/registration.json"
if [[ -f "$config" ]]; then
  registered=$(/usr/bin/shasum -a 256 "$config" | /usr/bin/cut -d ' ' -f 1)
else
  registered=""
fi
if ! "$craft" plugins-refresh --allow-run --id rea_static > "$stage/refresh.json"; then
  if [[ -n "$registered" && -f "$stage/previous-config.toml" && -f "$config" ]]; then
    current=$(/usr/bin/shasum -a 256 "$config" | /usr/bin/cut -d ' ' -f 1)
    if [[ "$current" == "$registered" ]]; then
      restore=$(/usr/bin/mktemp "$config.restore.XXXXXX")
      /bin/cp -p "$stage/previous-config.toml" "$restore"
      /bin/mv -f "$restore" "$config"
      echo '插件读取失败，已恢复原 Craft 设置。'
    fi
  fi
  if [[ -n "$registered" && ! -f "$stage/previous-config.toml" && -f "$config" && "$(/usr/bin/shasum -a 256 "$config" | /usr/bin/cut -d ' ' -f 1)" == "$registered" ]]; then
    "$craft" plugins-remove --id rea_static > /dev/null
  fi
  /bin/cat "$stage/refresh.json"
  exit 1
fi
echo '安装完成。重新打开 Craft Anything 后，可在「设置 → 插件」找到 REA · 本机程序与文件研究。'
echo "安装位置：$version"
