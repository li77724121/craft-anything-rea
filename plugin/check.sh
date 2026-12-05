#!/bin/bash
set -euo pipefail
craft=${CRAFT_CLI:-"/Applications/Craft Anything.app/Contents/MacOS/craft-anything-cli"}
node=${NODE_CLI:-$(command -v node)}
work=$(/usr/bin/mktemp -d)
trap '/bin/rm -rf "$work"' EXIT

printf 'int main(void) { return 0; }\n' > "$work/sample.c"
xcrun clang -O0 -arch arm64 -arch x86_64 "$work/sample.c" -o "$work/Sample"
mkdir -p "$work/Example.app/Contents"
printf '<plist version="1.0"><dict><key>CFBundleName</key><string>Research Sample</string></dict></plist>\n' > "$work/Example.app/Contents/Info.plist"
mkdir "$work/js"
printf '{"name":"research-sample","version":"1.0.0","main":"index.js"}\n' > "$work/js/package.json"
printf 'export function title() { return "Sample"; }\n' > "$work/js/index.js"
project="$work/检查.cany"
"$craft" plugins-list > "$work/plugins.json"
"$craft" --project "$project" --deep --allow-run rea-static-apple-bundle-info --path "$work/Example.app" > "$work/plist.json"
"$craft" --project "$project" --deep --allow-run rea-static-analyze-javascript-application --path "$work/js" > "$work/javascript.json"
"$craft" --project "$project" --deep --allow-run rea-static-native-overview-file --path "$work/Sample" > "$work/native.json"
"$craft" --project "$project" core-evidence-show --detail summary > "$work/ledger.json"
"$node" --input-type=module - "$work" <<'JS'
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const read = (name) => JSON.parse(readFileSync(join(process.argv[2], name)));
const plugin = read("plugins.json").result.plugins.find(item => item.id === "rea_static");
assert.equal(plugin.asks_before_each_call, true);
assert.ok(plugin.cached_tools.length >= 40);
for (const [file, operation] of [
  ["plist.json", "apple_bundle_info"],
  ["javascript.json", "analyze_javascript_application"],
  ["native.json", "native_overview_file"],
]) {
  const result = read(file);
  assert.ok(result.operation.endsWith(operation), file);
  assert.ok(result.result && result.result.isError !== true, file);
}
assert.ok(read("ledger.json").result.total >= 3);
console.log(`PASS: ${plugin.cached_tools.length} advertised tools; plist, JavaScript module analysis and native overview entered the Craft ledger.`);
JS
