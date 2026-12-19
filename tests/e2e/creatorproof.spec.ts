import { test, expect, type Page } from "@playwright/test";
import { Contract, JsonRpcProvider } from "ethers";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const rpc = "http://127.0.0.1:8545";
const files = ["orbit-study-v1.mp4", "orbit-study-v2.mp4", "unregistered.txt"].map(name => resolve("demo", name));
const sha = async (path: string) => "0x" + createHash("sha256").update(await readFile(path)).digest("hex");

async function persona(page: Page, name: string) {
  await page.locator(".wallet-button").click();
  await page.getByRole("dialog").getByRole("button", { name: new RegExp(name) }).click();
  await expect(page.locator(".wallet-button")).toContainText(name);
}

async function chooseFile(page: Page, path: string) {
  await page.locator('input[type="file"]').setInputFiles(path);
  await expect(page.getByText(await sha(path), { exact: true })).toBeVisible();
}

test.describe("live local chain", () => {
  let provider: JsonRpcProvider;
  let registry: Contract;
  let snapshot: string;

  test.beforeEach(async ({ request }) => {
    const deployment = await (await request.get("/chain/deployment.json")).json();
    provider = new JsonRpcProvider(rpc, 31337, { cacheTimeout: -1 });
    registry = new Contract(deployment.address, deployment.abi, provider);
    snapshot = await provider.send("evm_snapshot", []);
  });

  test.afterEach(async () => {
    if (snapshot) expect(await provider.send("evm_revert", [snapshot])).toBe(true);
    provider?.destroy();
  });

  test("registers and updates real video, mines Bob's revert, verifies both outcomes", async ({ page }, testInfo) => {
    const alice = await (await provider.getSigner(0)).getAddress();
    const bob = await (await provider.getSigner(1)).getAddress();
    const initialCount: bigint = await registry.work_count();
    const id = initialCount + 1n;
    const transactions: string[] = [];

    await page.goto("/");
    await expect(page.getByTestId("work-count")).toHaveText(String(initialCount));
    await persona(page, "Alice");
    await page.getByRole("link", { name: "登记作品" }).last().click();
    await page.getByLabel("作品名称").fill("轨道研究");
    await page.getByLabel("作品简介").fill("本机路演元数据");
    await page.getByText("创作来源声明", { exact: false }).first().click();
    await page.getByLabel("创作方式").selectOption("Human Created");
    await page.getByLabel("版本备注").fill("原始动画");
    await chooseFile(page, files[0]);
    await page.getByRole("button", { name: "登记到本地链" }).click();
    const receipt = page.getByRole("region", { name: "交易回执" });
    await expect(receipt).toContainText("交易已确认");
    await expect(receipt).toContainText(alice);
    transactions.push((await receipt.locator(".copy-field").last().locator("code").textContent())!);
    expect((await provider.getTransactionReceipt(transactions[0]))?.status).toBe(1);
    expect(await registry.work_count()).toBe(id);
    const original = await registry.get_version(id, 1);
    expect(original[0]).toBe(await sha(files[0]));

    await receipt.getByRole("link", { name: "查看作品详情" }).click();
    await expect(page.getByRole("heading", { name: "轨道研究" })).toBeVisible();
    await chooseFile(page, files[1]);
    await page.getByRole("button", { name: "提交新版本", exact: true }).click();
    await expect(receipt).toContainText("交易已确认");
    await expect(receipt).toContainText("V2");
    transactions.push((await receipt.locator(".copy-field").last().locator("code").textContent())!);
    expect((await provider.getTransactionReceipt(transactions[1]))?.status).toBe(1);
    const updated = await registry.get_version(id, 2);
    expect(updated[0]).toBe(await sha(files[1]));
    expect(updated[1]).toBe(original[0]);
    expect(await registry.get_version(id, 1)).toEqual(original);

    await page.getByRole("link", { name: "查看版本历史" }).click();
    const versions = page.locator(".timeline li");
    await expect(versions).toHaveCount(2);
    await expect(versions.first()).toContainText("前序版本 Hash");
    await expect(versions.first()).toContainText(original[0]);
    await expect(versions.last()).toContainText("未经技术验证");
    await testInfo.attach("history", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });

    await persona(page, "Bob");
    await page.getByRole("link", { name: "返回作品详情" }).click();
    await chooseFile(page, files[2]);
    await page.getByRole("button", { name: "提交新版本", exact: true }).click();
    const failed = page.getByRole("alert");
    await expect(failed).toContainText("only original author");
    await expect(failed).toContainText("状态 0");
    transactions.push((await failed.locator("code").textContent())!);
    const rejected = await provider.getTransactionReceipt(transactions[2]);
    expect(rejected?.status).toBe(0);
    expect(rejected?.from).toBe(bob);
    expect((await registry.get_work(id))[1]).toBe(2n);

    await page.getByRole("link", { name: "验证作品" }).click();
    await chooseFile(page, files[0]);
    await page.getByRole("button", { name: "查询链上记录" }).click();
    await expect(page.getByRole("region", { name: "验证结果" })).toContainText("已登记且匹配");
    await expect(page.getByRole("region", { name: "验证结果" })).toContainText("V1");
    await page.getByRole("link", { name: "查看匹配的版本" }).click();
    await expect(page.locator(".timeline .selected-version")).toContainText("V1");
    await page.getByRole("link", { name: "验证作品" }).click();
    await chooseFile(page, files[2]);
    await page.getByRole("button", { name: "查询链上记录" }).click();
    await expect(page.getByRole("status")).toContainText("没有找到对应的链上登记记录");
    await page.getByRole("link", { name: "总览" }).click();
    await expect(page.getByTestId("work-count")).toHaveText(String(id));
    await expect(page.getByText("轨道研究", { exact: true })).toHaveCount(2);
    await testInfo.attach("dashboard", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
    await testInfo.attach("live-receipts", {
      body: JSON.stringify({ workId: String(id), alice, bob, hashes: [original[0], updated[0]], transactions, receiptStatus: [1, 1, 0] }, null, 2),
      contentType: "application/json",
    });
  });

  test("distinguishes RPC error from not found", async ({ page }) => {
    await page.goto("/verify");
    await expect(page.getByText("DEMO · 本地链")).toBeVisible();
    await chooseFile(page, files[2]);
    await page.route(rpc + "/", async route => {
      if (route.request().method() !== "POST") return route.continue();
      const req = route.request().postDataJSON();
      if (req.method !== "eth_call") return route.continue();
      return route.fulfill({
        json: { jsonrpc: "2.0", id: req.id, error: { code: -32000, message: "RPC unavailable in test" } },
        headers: { "access-control-allow-origin": "*" },
      });
    });
    await page.getByRole("button", { name: "查询链上记录" }).click();
    await expect(page.getByRole("alert")).toContainText("RPC unavailable in test");
    await expect(page.getByText("没有找到对应的链上登记记录。")).toHaveCount(0);
  });

  test("exercises the injected wallet boundary with a test EIP-1193 provider", async ({ page }) => {
    await page.addInitScript(({ rpc }) => {
      let id = 0;
      let chainId = "0x1";
      let onChainChange: (() => void) | undefined;
      const injected = {
        isMetaMask: true,
        on(event: string, listener: () => void) {
          if (event === "chainChanged") onChainChange = listener;
        },
        removeListener(event: string) {
          if (event === "chainChanged") onChainChange = undefined;
        },
        simulateNetworkChange() {
          chainId = "0x1";
          onChainChange?.();
        },
        async request({ method, params }: { method: string; params?: unknown[] }) {
          if (method === "eth_chainId") return chainId;
          if (method === "wallet_switchEthereumChain" && chainId !== "0x7a69") {
            throw Object.assign(new Error("Unknown chain"), { code: 4902 });
          }
          if (method === "wallet_addEthereumChain") {
            const settings = params?.[0] as { chainId: string; rpcUrls: string[] } | undefined;
            if (settings?.chainId !== "0x7a69" || settings.rpcUrls[0] !== rpc) {
              throw new Error("Incorrect local network settings");
            }
            chainId = settings.chainId;
            return null;
          }
          const response = await fetch(rpc, {
            method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method: method === "eth_requestAccounts" ? "eth_accounts" : method, params: params ?? [] }),
          });
          const result = await response.json();
          if (result.error) throw Object.assign(new Error(result.error.message), result.error);
          return result.result;
        },
      };
      Object.defineProperty(window, "ethereum", { value: injected });
    }, { rpc });
    await page.goto("/register");
    await expect(page.getByText("DEMO · 本地链")).toBeVisible();
    await page.getByRole("button", { name: "连接钱包", exact: true }).click();
    await page.getByRole("button", { name: /MetaMask/ }).click();
    const alice = await (await provider.getSigner(0)).getAddress();
    await expect(page.locator(".wallet-button")).toContainText(alice.slice(0, 8));
    await page.getByLabel("作品名称").fill("EIP-1193 测试");
    await chooseFile(page, files[0]);
    await page.getByRole("button", { name: "登记到本地链" }).click();
    await expect(page.getByRole("region", { name: "交易回执" })).toContainText(alice);
    const [id] = await registry.verify_work(await sha(files[0]));
    expect(id).toBeGreaterThan(0n);
    await page.evaluate(() => (window as Window & { ethereum: { simulateNetworkChange(): void } }).ethereum.simulateNetworkChange());
    await expect(page.locator(".wallet-button")).toContainText("连接钱包");
  });
});

test("offline state and mobile viewport", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/chain/deployment.json", route => route.fulfill({ status: 503 }));
  await page.goto("/");
  await expect(page.getByText("NOT CONNECTED")).toBeVisible();
  await expect(page.getByTestId("work-count")).toHaveText("—");
  await expect(page.getByText("本地链未连接")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.unroute("**/chain/deployment.json");
  await page.getByRole("button", { name: "重试连接" }).click();
  await expect(page.getByText("DEMO · 本地链")).toBeVisible();
  await expect(page.getByTestId("work-count")).toHaveText(/^\d+$/);
  await testInfo.attach("mobile", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  await page.getByRole("link", { name: "登记作品" }).last().click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
