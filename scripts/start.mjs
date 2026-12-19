import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const programs = new Set();
let stopping = false;

function run(file, args, stdio = "inherit") {
  const child = spawn(file, args, { cwd: root, stdio, windowsHide: true });
  programs.add(child);
  child.once("close", () => programs.delete(child));
  return child;
}

function completed(child) {
  return new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => code === 0 ? resolve() : reject(new Error(`Process exited with status ${code}`)));
  });
}

async function requireFreePort(port) {
  const probe = createServer();
  await new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(port, "127.0.0.1", resolve);
  });
  await new Promise((resolve) => probe.close(resolve));
}

function stop() {
  stopping = true;
  for (const child of programs) child.kill();
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);

try {
  await requireFreePort(8545);
  await requireFreePort(5173);
  await completed(run("uv", ["run", "python", "scripts/compile_contract.py"]));
  const node = run(process.execPath, [
    "node_modules/hardhat/dist/src/cli.js", "node", "--network", "local", "--hostname", "127.0.0.1",
  ], ["ignore", "ignore", "inherit"]);
  let chainError;
  node.once("error", (error) => { chainError = error; });
  let ready = false;
  for (let attempt = 0; attempt < 60 && !stopping; attempt++) {
    if (chainError || node.exitCode !== null) throw chainError ?? new Error("Hardhat stopped before startup");
    try {
      const response = await fetch("http://127.0.0.1:8545", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
        signal: AbortSignal.timeout(1000),
      });
      ready = (await response.json()).result === "0x7a69";
    } catch {
      // Hardhat may still be starting.
    }
    if (ready) break;
    await delay(500);
  }
  if (!ready) throw new Error("The local RPC did not become ready");
  await completed(run(process.execPath, ["scripts/deploy.mjs"]));
  console.log("Local demo chain 31337 · http://127.0.0.1:8545");
  const ui = run(process.execPath, ["node_modules/vite/bin/vite.js", "frontend", "--host", "127.0.0.1"]);
  node.once("close", () => { if (!stopping) ui.kill(); });
  await completed(ui);
} catch (error) {
  if (!stopping) {
    console.error(error.message);
    process.exitCode = 1;
  }
} finally {
  stop();
}
