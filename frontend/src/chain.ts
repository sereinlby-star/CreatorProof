import {
  BrowserProvider, Contract, FetchRequest, Interface, JsonRpcProvider, ZeroHash, getAddress, isAddress, keccak256,
  type Eip1193Provider, type InterfaceAbi, type Log, type TransactionResponse,
} from "ethers";

export const RPC_URL = "http://127.0.0.1:8545";
export const CHAIN_ID = 31337;
export const demoNames = ["Alice", "Bob", "Charlie"] as const;
export { ZeroHash };

export type Injected = Eip1193Provider & {
  isMetaMask?: boolean;
  on?: (name: string, fn: (...args: unknown[]) => void) => void;
  removeListener?: (name: string, fn: (...args: unknown[]) => void) => void;
};
export type Deployment = {
  chainId: number; rpcUrl: string; address: string; blockNumber: number;
  blockHash: string; bytecodeHash: string; transactionHash: string; abi: InterfaceAbi;
};
export type Chain = { id: string; deployment: Deployment; provider: JsonRpcProvider; registry: Contract };
export type Wallet = { mode: "demo" | "metamask"; address: string; demoIndex?: number };
export type Work = { id: bigint; author: string; current: bigint; hash: string };
export type Version = { id: bigint; number: bigint; hash: string; previous: string; timestamp: bigint; tx?: string; block?: number };
export type RecordEvent = Version & { author: string };
export type Receipt = RecordEvent & { tx: string; block: number };

export const ethereum = () => (window as Window & { ethereum?: Injected }).ethereum;
const allowedOrigin = () => ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);

export async function openChain(): Promise<Chain> {
  if (!allowedOrigin()) throw new Error("请从本机 localhost 或 127.0.0.1 打开此演示。");
  const response = await fetch("/chain/deployment.json", { cache: "no-store", signal: AbortSignal.timeout(4000) });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("未找到合约部署配置。请运行 npm start，或启动本地链后运行 npm run deploy。");
  }
  const deployment: Deployment = await response.json();
  if (deployment.chainId !== CHAIN_ID || deployment.rpcUrl !== RPC_URL || !isAddress(deployment.address)) {
    throw new Error("部署配置与本地链不匹配。");
  }
  const rpc = new FetchRequest(RPC_URL);
  rpc.timeout = 4500;
  const provider = new JsonRpcProvider(rpc, CHAIN_ID, { cacheTimeout: -1, batchMaxCount: 1, staticNetwork: true });
  try {
    const [chainId, block, bytecode, receipt] = await Promise.all([
      provider.send("eth_chainId", []), provider.getBlock(deployment.blockNumber),
      provider.getCode(deployment.address), provider.getTransactionReceipt(deployment.transactionHash),
    ]);
    if (BigInt(chainId) !== BigInt(CHAIN_ID) || block?.hash !== deployment.blockHash ||
      keccak256(bytecode) !== deployment.bytecodeHash || receipt?.status !== 1 ||
      receipt.blockHash !== deployment.blockHash || receipt.contractAddress?.toLowerCase() !== deployment.address.toLowerCase()) {
      throw new Error("本地部署已失效。请在当前本地链重新部署合约。");
    }
    return {
      id: `${CHAIN_ID}:${deployment.address}:${deployment.blockHash}`,
      deployment, provider, registry: new Contract(deployment.address, deployment.abi, provider),
    };
  } catch (error) {
    provider.destroy();
    throw error;
  }
}

export async function demoAccounts(chain: Chain): Promise<string[]> {
  if (!allowedOrigin()) throw new Error("模拟账户仅可在本机使用。");
  const accounts: string[] = await chain.provider.send("eth_accounts", []);
  if (accounts.length < demoNames.length) throw new Error("本地 RPC 未提供三个模拟账户。");
  return accounts.slice(0, demoNames.length).map(getAddress);
}

export async function checkChain(chain: Chain) {
  const [id, block] = await Promise.all([
    chain.provider.send("eth_chainId", []), chain.provider.getBlock(chain.deployment.blockNumber),
  ]);
  if (BigInt(id) !== BigInt(CHAIN_ID) || block?.hash !== chain.deployment.blockHash) {
    throw new Error("当前链与部署记录不同。请重新连接或重新部署。");
  }
}

export async function connectMetaMask(): Promise<Wallet> {
  const injected = ethereum();
  if (!injected?.isMetaMask) throw new Error("未检测到 MetaMask。可使用已安装 MetaMask 的浏览器或本地模拟账户。");
  const accounts = await injected.request({ method: "eth_requestAccounts" }) as string[];
  if (!accounts.length) throw new Error("MetaMask 未授权任何账户。");
  if (BigInt(await injected.request({ method: "eth_chainId" }) as string) !== BigInt(CHAIN_ID)) {
    const chainId = "0x7a69";
    try {
      await injected.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
    } catch (error) {
      if ((error as { code?: number }).code !== 4902) throw error;
      await injected.request({ method: "wallet_addEthereumChain", params: [{
        chainId, chainName: "CreatorProof Local", rpcUrls: [RPC_URL],
        nativeCurrency: { name: "Test Ether", symbol: "ETH", decimals: 18 },
      }] });
      if (BigInt(await injected.request({ method: "eth_chainId" }) as string) !== BigInt(CHAIN_ID)) {
        await injected.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
      }
    }
  }
  const selected = await injected.request({ method: "eth_accounts" }) as string[];
  if (!selected.length) throw new Error("MetaMask 未授权任何账户。");
  return { mode: "metamask", address: getAddress(selected[0]) };
}

async function writer(chain: Chain, wallet: Wallet) {
  if (wallet.mode === "demo") {
    const accounts = await demoAccounts(chain);
    if (wallet.demoIndex === undefined || accounts[wallet.demoIndex] !== wallet.address) {
      throw new Error("本地模拟账户已变更，请重新选择。");
    }
    return chain.registry.connect(await chain.provider.getSigner(wallet.address)) as Contract;
  }
  const injected = ethereum();
  if (!injected || BigInt(await injected.request({ method: "eth_chainId" }) as string) !== BigInt(CHAIN_ID)) {
    throw new Error("请在 MetaMask 切换至 CreatorProof Local（31337）。");
  }
  const accounts = await injected.request({ method: "eth_accounts" }) as string[];
  if (accounts[0]?.toLowerCase() !== wallet.address.toLowerCase()) throw new Error("MetaMask 账户已变更，请重试。");
  const provider = new BrowserProvider(injected);
  const [block, code] = await Promise.all([
    provider.getBlock(chain.deployment.blockNumber), provider.getCode(chain.deployment.address),
  ]);
  if (block?.hash !== chain.deployment.blockHash || keccak256(code) !== chain.deployment.bytecodeHash) {
    throw new Error("MetaMask 的 RPC 与页面读取的本地链实例不一致。");
  }
  return chain.registry.connect(await provider.getSigner(wallet.address)) as Contract;
}

function decodeEvent(log: Log, abi: Interface): RecordEvent | null {
  const event = abi.parseLog(log);
  if (event?.name !== "VersionRecorded") return null;
  const [id, author, hash, number, previous, timestamp] = event.args;
  return { id, number, author, hash, previous, timestamp, tx: log.transactionHash, block: log.blockNumber };
}

export async function submit(
  chain: Chain, wallet: Wallet, hash: string, workId: bigint | undefined, onBroadcast: (hash: string) => void,
): Promise<Receipt> {
  const contract = await writer(chain, wallet);
  const method = workId === undefined ? contract.register_work : contract.update_version;
  // A local RPC demo can mine a rejected transaction. MetaMask retains normal gas estimation.
  const overrides = wallet.mode === "demo" ? { gasLimit: 300_000n } : {};
  const tx: TransactionResponse = workId === undefined
    ? await method(hash, overrides)
    : await method(workId, hash, overrides);
  onBroadcast(tx.hash);
  const receipt = await tx.wait().catch(async error => {
    if (wallet.mode !== "demo" || error?.receipt?.status !== 0) throw error;
    // Hardhat may omit Vyper's revert bytes from eth_call errors. Its local
    // transaction trace gives us the bytes from the actual failed execution.
    let reason = errorText(error);
    try {
      const trace = await chain.provider.send("debug_traceTransaction", [
        tx.hash, { disableStorage: true, disableMemory: true, disableStack: true },
      ]) as { failed: boolean; returnValue: string };
      const decoded = trace.failed && contract.interface.parseError(trace.returnValue);
      if (decoded && decoded.name === "Error") reason = decoded.args[0];
    } catch {
      // The receipt alone still establishes a failed transaction.
    }
    throw new Error(`交易已回退（状态 0） · ${reason}`);
  });
  if (receipt?.status !== 1) throw new Error("交易未成功确认。");
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== chain.deployment.address.toLowerCase()) continue;
    const event = decodeEvent(log, contract.interface);
    if (event?.hash === hash && event.author.toLowerCase() === wallet.address.toLowerCase() &&
      (workId === undefined ? event.number === 1n : event.id === workId)) {
      return { ...event, tx: receipt.hash, block: receipt.blockNumber };
    }
  }
  throw new Error("交易已确认，但回执缺少对应的作品登记事件。");
}

export async function getWork(chain: Chain, id: bigint): Promise<Work> {
  const blockTag = await chain.provider.getBlockNumber();
  const count: bigint = await chain.registry.work_count({ blockTag });
  if (id < 1n || id > count) throw new Error("未找到该作品 ID。");
  const [author, current, hash] = await chain.registry.get_work(id, { blockTag });
  return { id, author, current, hash };
}

async function events(chain: Chain, options: { id?: bigint; hash?: string; from: number; to: number }) {
  const topics = chain.registry.interface.encodeFilterTopics(
    "VersionRecorded", [options.id ?? null, null, options.hash ?? null],
  );
  const logs = await chain.provider.getLogs({
    address: chain.deployment.address, topics, fromBlock: options.from, toBlock: options.to,
  });
  return logs.flatMap(log => {
    const record = decodeEvent(log, chain.registry.interface);
    return record ? [record] : [];
  });
}

export async function versions(chain: Chain, work: Pick<Work, "id">, last: bigint, pageSize = 8): Promise<Version[]> {
  const numbers = Array.from({ length: Number(last < BigInt(pageSize) ? last : BigInt(pageSize)) }, (_, i) => last - BigInt(i));
  return Promise.all(numbers.map(async (number) => {
    const [hash, previous, timestamp] = await chain.registry.get_version(work.id, number);
    const record = await eventForHash(chain, hash).catch(() => undefined);
    return { id: work.id, number, hash, previous, timestamp, tx: record?.tx, block: record?.block };
  }));
}

async function eventForHash(chain: Chain, hash: string) {
  return (await events(chain, { hash, from: chain.deployment.blockNumber, to: await chain.provider.getBlockNumber() }))[0];
}

export async function verify(chain: Chain, hash: string) {
  const [id, number] = await chain.registry.verify_work(hash);
  if (id === 0n) return null;
  const [work, [version]] = await Promise.all([getWork(chain, id), versions(chain, { id }, number, 1)]);
  if (version.hash !== hash) throw new Error("索引返回的版本与文件指纹不一致。");
  return { work, version };
}

export async function dashboard(chain: Chain) {
  const tip = await chain.provider.getBlockNumber();
  const count: bigint = await chain.registry.work_count({ blockTag: tip });
  const registrations: RecordEvent[] = [];
  const updates: RecordEvent[] = [];
  for (let to = tip; count > 0n && to >= chain.deployment.blockNumber; ) {
    const from = Math.max(chain.deployment.blockNumber, to - 1999);
    const batch = await events(chain, { from, to });
    for (const item of batch.reverse()) {
      const list = item.number === 1n ? registrations : updates;
      if (list.length < 4) list.push(item);
    }
    if (registrations.length >= Number(count < 4n ? count : 4n) && updates.length === 4) break;
    to = from - 1;
  }
  return { count, registrations, updates, tip };
}

export function errorText(error: unknown): string {
  const err = error as { reason?: string; shortMessage?: string; message?: string; info?: { error?: { message?: string } } };
  return err?.reason || err?.info?.error?.message || err?.shortMessage || err?.message || String(error);
}
