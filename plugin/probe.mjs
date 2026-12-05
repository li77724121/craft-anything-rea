import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

const [script, rea] = process.argv.slice(2);
const child = spawn(process.execPath, [script, rea], { stdio: ["pipe", "pipe", "inherit"] });
const pending = new Map();
let id = 0;
const timeout = setTimeout(() => {
  console.error("读取 REA 工具清单超时。");
  child.kill();
  process.exitCode = 1;
}, 20_000);
const write = (message) => child.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
const call = (method, params = {}) => new Promise((resolve, reject) => {
  pending.set(++id, { resolve, reject });
  write({ id, method, params });
});
const lines = createInterface({ input: child.stdout });
lines.on("line", (line) => {
  let result;
  try { result = JSON.parse(line); } catch { return; }
  pending.get(result.id)?.resolve(result);
  pending.delete(result.id);
});
child.on("error", (error) => { for (const task of pending.values()) task.reject(error); });
child.on("exit", () => { for (const task of pending.values()) task.reject(new Error("REA 子进程提前退出。")); });
child.stdin.on("error", () => {});
try {
  const init = await call("initialize", {
    protocolVersion: "2024-11-05", capabilities: {},
    clientInfo: { name: "craft-rea-local-installer", version: "1.0" },
  });
  assert.ok(init.result);
  write({ method: "notifications/initialized" });
  const list = (await call("tools/list")).result.tools;
  assert.ok(list.length >= 40);
  assert.equal(new Set(list.map((tool) => tool.name)).size, list.length);
  assert.ok(list.find((tool) => tool.name === "inspect_binary_hardening"));
  const denied = await call("tools/call", { name: "unknown_tool", arguments: {} });
  assert.equal(denied.result.isError, true);
  const invalid = await call("tools/call", { name: "open_binary", arguments: { path: 7 } });
  assert.equal(invalid.result.isError, true);
  console.log(`组件预检通过，找到 ${list.length} 项 REA 静态工具。`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  clearTimeout(timeout);
  child.stdin.end();
  child.kill();
}
