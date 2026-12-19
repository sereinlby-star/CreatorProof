import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Check, Copy, FileCheck2, FileUp, GitBranch, Inbox, LoaderCircle } from "lucide-react";
import { errorText, ZeroHash, type Version, type Receipt } from "./chain";
import { blankClaim, fingerprint, formatSize, formatTime, getClaim, methods, short, type Claim } from "./local";

export function CopyField({ value, label, compact }: { value: string; label?: string; compact?: boolean }) {
  const [copy, setCopy] = useState("");
  return <div className={`copy-field ${compact ? "compact" : ""}`}>
    {label && <span className="field-caption">{label}</span>}
    <div className="copy-row"><code title={value}>{compact ? short(value, 12, 8) : value}</code>
      <button type="button" className="icon-button" aria-label={`复制${label ?? "值"}`} title={copy || "复制"} onClick={() => {
        void navigator.clipboard.writeText(value).then(() => setCopy("已复制")).catch(() => setCopy("浏览器拒绝剪贴板访问"));
      }}>{copy === "已复制" ? <Check size={16} /> : <Copy size={16} />}</button></div>
    <span className="sr-only" aria-live="polite">{copy}</span>
  </div>;
}

export function Heading({ title, subtitle, action }: { title: string; subtitle: string; action?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty"><span><Inbox size={20} /></span><p>{children}</p></div>;
}

export function FilePicker({ onChange, busy }: { onChange: (hash?: string) => void; busy?: boolean }) {
  const [file, setFile] = useState<File>();
  const [hash, setHash] = useState("");
  const [status, setStatus] = useState<"idle" | "hashing" | "done">("idle");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const operation = useRef(0);

  async function pick(next?: File) {
    const active = ++operation.current;
    setFile(next); setHash(""); setError(""); onChange();
    setStatus(next ? "hashing" : "idle");
    if (!next) return;
    try {
      const value = await fingerprint(next);
      if (operation.current === active) { setHash(value); onChange(value); setStatus("done"); }
    } catch (error) {
      if (operation.current === active) { setError(errorText(error)); setStatus("idle"); }
    }
  }

  return <div className="file-picker">
    <input ref={input} aria-label="选择本地文件" type="file" hidden disabled={busy} onChange={event => {
      const next = event.target.files?.[0];
      event.target.value = "";
      if (next) void pick(next);
    }} />
    <button type="button" disabled={busy} className={`dropzone ${file ? "has-file" : ""}`} onClick={() => input.current?.click()}
      onDragOver={event => event.preventDefault()} onDrop={event => {
        event.preventDefault();
        if (!busy && event.dataTransfer.files[0]) void pick(event.dataTransfer.files[0]);
      }}>
      <span className="upload-icon">{status === "hashing" ? <LoaderCircle className="spin" size={23} /> : file ? <FileCheck2 size={23} /> : <FileUp size={23} />}</span>
      <strong>{file ? file.name : "点击选择文件，或拖拽到此处"}</strong>
      <small>{status === "hashing" ? "正在计算 SHA-256…" : file ? `${formatSize(file.size)} · 点击更换文件` : "支持任意格式 · 最大 256 MiB"}</small>
    </button>
    {hash && <CopyField label="文件 SHA-256" value={hash} />}
    {error && <p className="notice error" role="alert">{error}</p>}
  </div>;
}

export function ClaimFields({ value = blankClaim, onChange }: { value: Claim; onChange: (claim: Claim) => void }) {
  return <details className="claim-fields"><summary>创作来源声明 <span>可选 · 仅本机</span></summary>
    <p className="muted">以下信息由用户自行填写，未经技术验证。</p>
    <div className="form-grid">
      <label>创作方式<select value={value.method} onChange={e => onChange({ ...value, method: e.target.value })}>
        <option value="">请选择</option>{methods.map(([key, title]) => <option key={key} value={key}>{title} · {key}</option>)}
      </select></label>
      <label>AI 工具<input maxLength={80} value={value.tool} onChange={e => onChange({ ...value, tool: e.target.value })} /></label>
    </div>
    <label>人工修改说明<textarea maxLength={400} value={value.edits} onChange={e => onChange({ ...value, edits: e.target.value })} /></label>
    <label>版本备注<textarea maxLength={400} value={value.notes} onChange={e => onChange({ ...value, notes: e.target.value })} /></label>
  </details>;
}

export function ReceiptCard({ receipt, warning, link = true }: { receipt: Receipt; warning?: string; link?: boolean }) {
  return <section className="panel receipt padded" aria-label="交易回执">
    <div className="receipt-title"><span><Check size={18} /></span><div><h2>交易已确认</h2><p>作品 #{String(receipt.id)} · V{String(receipt.number)} · 区块 #{receipt.block}</p></div></div>
    <CopyField label="作者地址" value={receipt.author} />
    <CopyField label="文件 SHA-256" value={receipt.hash} />
    <CopyField label="交易 Hash" value={receipt.tx} />
    <p className="muted">区块时间 {formatTime(receipt.timestamp)}</p>
    {warning && <p className="notice warning">{warning}</p>}
    {link && <Link className="button secondary" to={`/works/${receipt.id}`}>查看作品详情 <ArrowUpRight size={16} /></Link>}
  </section>;
}

export function Timeline({ records, chainId, selected }: { records: Version[]; chainId: string; selected?: bigint }) {
  return <ol className="timeline">
    {records.map(version => <li id={`v${version.number}`} key={String(version.number)} className={selected === version.number ? "selected-version" : ""}>
      <div className="timeline-node"><GitBranch size={16} /></div>
      <article className="panel padded">
        <div className="timeline-top"><h3>V{String(version.number)}</h3><time>{formatTime(version.timestamp)}</time></div>
        <CopyField label="内容 Hash" value={version.hash} />
        {version.previous === ZeroHash ? <p className="muted">初始版本 · 无前序 Hash</p> : <CopyField label="前序版本 Hash" value={version.previous} />}
        {version.tx && <CopyField label="交易 Hash" value={version.tx} />}
        {!version.tx && <p className="muted">交易日志当前不可获取。</p>}
        {version.block !== undefined && <p className="muted">区块 #{version.block}</p>}
        <LocalClaim chainId={chainId} hash={version.hash} />
      </article>
    </li>)}
  </ol>;
}

function LocalClaim({ chainId, hash }: { chainId: string; hash: string }) {
  const claim = getClaim(chainId, hash);
  if (!claim) return null;
  return <div className="local-claim">
    <strong>创作来源声明 · 用户自行填写 · 未经技术验证</strong>
    {claim.method && <p>{claim.method}</p>}{claim.tool && <p>AI 工具 {claim.tool}</p>}
    {claim.edits && <p>人工修改 {claim.edits}</p>}{claim.notes && <p>版本备注 {claim.notes}</p>}
  </div>;
}
