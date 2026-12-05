import { execFile, spawn } from "node:child_process";
import { lstatSync, realpathSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { createInterface } from "node:readline";
import { promisify } from "node:util";

const execute = promisify(execFile);
const file = "file";
const fileOrFolder = "fileOrFolder";
const appBundle = "appBundle";
const active = "active";
const catalog = new Map([
  ["open_binary", ["打开本机二进制", file]],
  ["close_binary", ["关闭当前二进制", active]],
  ["binary_overview", ["当前二进制概览", active]],
  ["list_architectures", ["当前处理器架构", active]],
  ["list_segments", ["当前程序段", active]],
  ["list_procedures", ["当前函数清单", active]],
  ["list_names", ["当前符号清单", active]],
  ["get_objc_classes", ["当前 Objective-C 类", active]],
  ["get_objc_protocols", ["当前 Objective-C 协议", active]],
  ["analyze_swift_types", ["当前 Swift 类型", active]],
  ["inspect_macho", ["当前 Mach-O 头部", active]],
  ["inspect_signature", ["当前代码签名", active]],
  ["inspect_binary_hardening", ["二进制保护标志", file]],
  ["open_bundle_resources", ["打开 Apple 应用包资源", appBundle]],
  ["inspect_plist", ["当前 Apple 应用包属性列表", active]],
  ["inspect_asset_catalog", ["当前 Apple 资产目录", active]],
  ["inspect_elf_notes", ["ELF 注记", file]],
  ["inspect_elf_dependencies", ["ELF 依赖", file]],
  ["inspect_elf_debug_link", ["ELF 调试链接", file]],
  ["inspect_elf_unwind_ranges", ["ELF 展开范围", file]],
  ["inspect_pe_unwind_ranges", ["PE 展开范围", file]],
  ["inspect_pe_certificates", ["PE 证书", file]],
  ["inspect_pe_imports", ["PE 导入表", file]],
  ["inspect_pe_resources", ["PE 资源", file]],
  ["inspect_native_exports", ["本机程序导出符号", file]],
  ["inspect_macho_function_starts", ["Mach-O 函数入口", file]],
  ["inspect_apple_ips", ["Apple 崩溃记录", file]],
  ["inspect_android_package", ["Android 软件包", file]],
  ["inspect_apk_signature", ["APK 签名", file]],
  ["inspect_deb_package", ["Debian 软件包", file]],
  ["inspect_nuget_nupkg", ["NuGet 软件包", file]],
  ["inspect_vsix_package", ["VSIX 扩展包", file]],
  ["inspect_wasm_artifact", ["WebAssembly 模块", file]],
  ["inspect_managed_artifact", [".NET 程序结构", file]],
  ["inspect_managed_members", [".NET 成员清单", file]],
  ["inspect_go_binary", ["Go 构建信息", file]],
  ["inspect_rust_binary", ["Rust 构建信息", file]],
  ["inspect_python_pyc", ["Python 字节码元数据", file]],
  ["inspect_erlang_beam", ["Erlang BEAM 元数据", file]],
  ["inspect_maven_gradle_metadata", ["Maven 与 Gradle 元数据", fileOrFolder]],
  ["inspect_electron_fuses", ["Electron 包配置", fileOrFolder]],
  ["analyze_javascript_application", ["JavaScript 与 Electron 模块图", fileOrFolder, "input_path"]],
  ["inspect_desktop_application", ["桌面应用包结构", fileOrFolder]],
  ["inspect_devicetree", ["设备树文件结构", file]],
  ["inspect_dart_aot", ["Dart AOT 文件元数据", file]],
  ["inspect_il2cpp_metadata", ["Unity IL2CPP 元数据", file]],
  ["inspect_model_artifact", ["模型文件结构", file]],
]);

const profiles = new Map([
  ["native_overview_file", ["一键查看本机程序概览", ["binary_overview"]]],
  ["native_symbols_file", ["一键查看本机程序符号", ["list_names"]]],
  ["native_sections_file", ["一键查看本机程序段", ["list_segments"]]],
  ["native_functions_file", ["一键查看本机程序函数", ["list_procedures"]]],
  ["native_objc_file", ["一键查看 Objective-C 类与协议", ["get_objc_classes", "get_objc_protocols"]]],
  ["native_swift_file", ["一键查看 Swift 类型", ["analyze_swift_types"]]],
  ["apple_bundle_info", ["一键查看 Mac 应用包信息", ["inspect_plist"], "open_bundle_resources"]],
]);

const command = process.argv[2];
if (!command || !isAbsolute(command)) throw new Error("需要 REA 命令的绝对路径。");
const upstream = spawn(command, ["mcp"], { stdio: ["pipe", "pipe", "inherit"] });
let nextId = 0;
const pending = new Map();
const send = (stream, message) => stream.write(JSON.stringify(message) + "\n");
const parse = (line) => { try { return JSON.parse(line); } catch { return null; } };
const notification = (method) => send(upstream.stdin, { jsonrpc: "2.0", method });

function rpc(method, params, timeout = 55_000) {
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error("REA 响应超时。"));
    }, timeout);
    pending.set(id, (response) => {
      clearTimeout(timer);
      if (response.error) reject(new Error(response.error.message));
      else resolve(response.result);
    });
    send(upstream.stdin, { jsonrpc: "2.0", id, method, params });
  });
}

createInterface({ input: upstream.stdout }).on("line", (line) => {
  const response = parse(line);
  const handle = pending.get(response?.id);
  if (!handle) return;
  pending.delete(response.id);
  handle(response);
});
function failPending(message) {
  for (const handle of pending.values()) handle({ error: { message } });
  pending.clear();
}
upstream.stdin.on("error", () => failPending("无法写入 REA。"));
upstream.on("error", (error) => failPending(error.message));
upstream.on("exit", () => failPending("REA 已退出。"));

let availablePromise;
function available() {
  availablePromise ??= (async () => {
    await rpc("initialize", {
      protocolVersion: "2024-11-05",
      clientInfo: { name: "craft-rea-research", version: "2.0.0" },
      capabilities: {},
    });
    notification("notifications/initialized");
    const result = await rpc("tools/list", {});
    return new Set(result.tools.map((entry) => entry.name));
  })();
  return availablePromise;
}

function schema(name, title, shape) {
  const takesPath = shape !== active;
  const path = { type: "string", description: shape === file ? "本机文件的绝对路径"
    : shape === appBundle ? "本机 .app 应用包的绝对路径" : "本机文件或文件夹的绝对路径" };
  return { name, title, description: title + "。读取本机文件或当前静态会话。",
    inputSchema: { type: "object", properties: takesPath ? { path } : {},
      required: takesPath ? ["path"] : [], additionalProperties: false } };
}

function checkedPath(args, shape) {
  if (shape === active) {
    if (Object.keys(args).length !== 0) throw new Error("当前会话工具无需参数。");
    return;
  }
  if (Object.keys(args).length !== 1 || typeof args.path !== "string" || !isAbsolute(args.path)) {
    throw new Error("请输入本机目标的绝对路径。");
  }
  let path, info;
  try {
    path = realpathSync(args.path);
    info = lstatSync(path);
  } catch { throw new Error("找不到目标，或无法读取。"); }
  const matches = shape === appBundle ? info.isDirectory() && path.toLowerCase().endsWith(".app")
    : info.isFile() || (shape === fileOrFolder && info.isDirectory());
  if (!matches) {
    throw new Error("目标类型与工具要求不符。");
  }
  return path;
}

const call = (name, args = {}) => rpc("tools/call", { name, arguments: args });
const wrapped = (data, isError = false) => ({
  content: [{ type: "text", text: JSON.stringify(data) }],
  ...(isError ? { isError: true } : {}),
});

async function runProfile(path, steps, openTool = "open_binary") {
  let directory, architecture;
  try {
    // Starting a profile deliberately owns the current native session.
    await call("close_binary").catch(() => {});
    let binary = path;
    if (process.platform === "darwin" && openTool === "open_binary") {
      const arches = await execute("/usr/bin/lipo", ["-archs", path], { timeout: 5_000 })
        .then(({ stdout }) => stdout.trim().split(/\s+/)).catch(() => []);
      if (arches.length > 1) {
        architecture = arches.find((arch) => arch === (process.arch === "x64" ? "x86_64" : process.arch)) ?? arches[0];
        if (!/^[A-Za-z0-9_]+$/.test(architecture)) throw new Error("无法识别二进制架构。");
        directory = await mkdtemp(join(tmpdir(), "craft-rea-slice-"));
        binary = join(directory, "slice");
        await execute("/usr/bin/lipo", [path, "-thin", architecture, "-output", binary], { timeout: 30_000 });
      }
    }
    const opened = await call(openTool, { path: binary });
    if (opened?.isError) return wrapped({ provider: "REA", path, open: opened }, true);
    const results = {};
    for (const step of steps) results[step] = await call(step);
    return wrapped({ provider: "REA", path, architecture: architecture ?? null, results },
      Object.values(results).every((result) => result?.isError));
  } finally {
    await call("close_binary").catch(() => {});
    if (directory) await rm(directory, { recursive: true, force: true });
  }
}

let queue = Promise.resolve();
const server = createInterface({ input: process.stdin });
server.on("line", (line) => {
  const message = parse(line);
  if (message?.jsonrpc !== "2.0" || !["number", "string"].includes(typeof message.id)) return;
  const { id, method, params } = message;
  const reply = (result) => send(process.stdout, { jsonrpc: "2.0", id, result });
  queue = queue.then(async () => {
    if (method === "initialize") {
      reply({ protocolVersion: params?.protocolVersion ?? "2024-11-05",
        capabilities: { tools: {} }, serverInfo: { name: "Craft REA Research", version: "2.0.0" } });
    } else if (method === "ping") {
      reply({});
    } else if (method === "tools/list") {
      const supported = await available();
      const tools = [...catalog].filter(([name]) => supported.has(name)).map(([name, [title, shape]]) => schema(name, title, shape));
      if (supported.has("open_binary") && supported.has("close_binary")) {
        for (const [name, [title, steps, openTool = "open_binary"]] of profiles) {
          if ([openTool, ...steps].every((step) => supported.has(step))) {
            tools.push(schema(name, title, openTool === "open_binary" ? file : appBundle));
          }
        }
      }
      reply({ tools });
    } else if (method === "tools/call") {
      const name = params?.name;
      const args = params?.arguments ?? {};
      const supported = await available();
      const profile = profiles.get(name);
      const openTool = profile?.[2] ?? "open_binary";
      if (profile && [openTool, "close_binary", ...profile[1]].every((tool) => supported.has(tool))) {
        reply(await runProfile(checkedPath(args, openTool === "open_binary" ? file : appBundle), profile[1], openTool));
      } else if (catalog.has(name) && supported.has(name)) {
        const [, shape, key = "path"] = catalog.get(name);
        const path = checkedPath(args, shape);
        const input = path ? { [key]: path } : {};
        if (name === "inspect_macho") input.detail = "summary";
        reply(await call(name, input));
      } else {
        throw new Error("该工具不在此插件的本地静态分析范围内。");
      }
    } else {
      send(process.stdout, { jsonrpc: "2.0", id, error: { code: -32601, message: "未提供此 MCP 方法。" } });
    }
  }).catch((error) => reply(wrapped({ provider: "REA", error: error.message }, true)));
});
server.on("close", () => { queue.finally(() => upstream.stdin.end()); });
