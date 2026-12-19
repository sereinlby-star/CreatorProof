export type Metadata = { title: string; type: string; description: string };
export type Claim = { method: string; tool: string; edits: string; notes: string };

export const categories = ["视频", "图像", "音频", "文字", "设计", "其他"];
export const methods = [
  ["Human Created", "人工创作"], ["AI Assisted", "AI 辅助"],
  ["AI Generated", "AI 生成"], ["Human Edited", "人工修改"],
];
export const blankClaim: Claim = { method: "", tool: "", edits: "", notes: "" };

const key = (chain: string, kind: string, id: string) => `creatorproof:${chain}:${kind}:${id}`;

function read<T>(storageKey: string): T | undefined {
  try {
    return JSON.parse(localStorage.getItem(storageKey) ?? "null") ?? undefined;
  } catch {
    return undefined;
  }
}

export const getMetadata = (chain: string, id: bigint) => read<Metadata>(key(chain, "work", String(id)));
export const getClaim = (chain: string, hash: string) => read<Claim>(key(chain, "claim", hash));

export function saveLocal(chain: string, id: bigint, hash: string, metadata: Metadata | undefined, claim: Claim) {
  if (metadata) localStorage.setItem(key(chain, "work", String(id)), JSON.stringify(metadata));
  if (Object.values(claim).some(value => value.trim())) {
    localStorage.setItem(key(chain, "claim", hash), JSON.stringify(claim));
  }
}

export async function fingerprint(file: File): Promise<string> {
  if (!crypto.subtle) throw new Error("Web Crypto 不可用。请通过 localhost 或安全上下文访问。");
  if (file.size > 256 * 1024 ** 2) throw new Error("单个文件最大支持 256 MiB。");
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return "0x" + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export const short = (value: string, head = 8, tail = 6) => `${value.slice(0, head)}…${value.slice(-tail)}`;
export const formatTime = (timestamp: bigint) => new Date(Number(timestamp) * 1000).toLocaleString("zh-CN", { hour12: false });
export const formatSize = (size: number) => size < 1024 ? `${size} B` : size < 1024 ** 2
  ? `${(size / 1024).toFixed(1)} KiB` : `${(size / 1024 ** 2).toFixed(1)} MiB`;
