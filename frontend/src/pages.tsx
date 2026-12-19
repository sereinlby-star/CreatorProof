import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Activity, ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Clock3, Fingerprint, FolderOpen, GitBranch, Plus, Search, ShieldCheck, Wallet } from "lucide-react";
import {
  dashboard, errorText, getWork, submit, verify, versions, type Receipt, type RecordEvent, type Version, type Work,
} from "./chain";
import { blankClaim, categories, formatTime, getMetadata, saveLocal, short, type Claim, type Metadata } from "./local";
import { ClaimFields, CopyField, Empty, FilePicker, Heading, ReceiptCard, Timeline } from "./components";
import type { AppData } from "./App";

type DashboardData = Awaited<ReturnType<typeof dashboard>>;

export function Dashboard({ data }: { data: AppData }) {
  const [result, setResult] = useState<DashboardData>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const chain = data.chain;
    setResult(undefined);
    setError("");
    if (!chain) return;
    const read = () => void dashboard(chain).then(value => {
      if (active) { setResult(value); setError(""); }
    }).catch(err => {
      if (active) { setResult(undefined); setError(errorText(err)); }
    });
    read();
    const timer = window.setInterval(read, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [data.chain, data.revision]);
  const pending = data.connectivity === "loading" || (!!data.chain && !result && !error);

  return <>
    <section className="hero">
      <div className="hero-grid" aria-hidden="true" />
      <div className="hero-art" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit orbit-three"/>
        <div className="orbital-node node-one"/><div className="orbital-node node-two"/><div className="orbital-node node-three"/>
        <div className="fingerprint-frame"><Fingerprint size={92} strokeWidth={1.15}/></div>
      </div>
      <div className="hero-content">
        <div className="hero-label"><Fingerprint size={17} /> CREATORPROOF</div>
        <h1>Digital Provenance<br />for the AI Era.</h1>
        <p>为每一份数字作品建立可验证的链上履历。</p>
        <div className="hero-actions">
          <Link className="button primary" to="/register"><Plus size={17} />登记作品<ArrowRight size={16} /></Link>
          <Link className="button hero-secondary" to="/verify"><ShieldCheck size={17} />验证文件</Link>
        </div>
      </div>
    </section>

    <div className="section-heading"><h2>存证总览</h2><span><Activity size={15} />{result ? `实时链上数据 · 区块 #${result.tip}` : pending ? "正在读取链上数据" : "链上数据暂不可用"}</span></div>
    {error && <p className="notice error" role="alert">链上数据读取失败 · {error}</p>}
    <div className="stats">
      <article className="panel stat"><span className="metric-icon"><FolderOpen size={19} /></span><div><p>已登记作品</p><strong data-testid="work-count">{result ? String(result.count) : "—"}</strong><small>合约累计登记</small></div></article>
      <article className="panel stat"><span className="metric-icon"><Wallet size={19} /></span><div><p>当前钱包</p><strong className={data.wallet ? "wallet-metric mono" : "wallet-metric"}>{data.wallet ? short(data.wallet.address) : "未连接"}</strong><small>{data.wallet?.mode === "demo" ? "本地模拟账户" : data.wallet ? "MetaMask" : "可使用 MetaMask 或模拟账户"}</small></div></article>
      <article className="panel stat"><span className="metric-icon"><GitBranch size={19} /></span><div><p>最新版本更新</p><strong>{result?.updates[0] ? `V${result.updates[0].number}` : "—"}</strong><small>{result?.updates[0] ? `作品 #${result.updates[0].id} · ${formatTime(result.updates[0].timestamp)}` : result ? "暂无版本更新" : "等待链上数据"}</small></div></article>
    </div>
    <div className="activity-grid">
      <ActivityPanel title="最新登记记录" rows={result?.registrations} chainId={data.chain?.id} pending={pending} empty="暂无作品登记" />
      <ActivityPanel title="最近版本更新" rows={result?.updates} chainId={data.chain?.id} pending={pending} empty="暂无版本更新" />
    </div>
    <div className="boundary"><ShieldCheck size={18} /><p>存证记录表明某个钱包地址在链上登记特定文件指纹的时间。现实创作者身份与版权归属需要独立证据。</p></div>
  </>;
}

function ActivityPanel({ title, rows, chainId, pending, empty }: {
  title: string; rows?: RecordEvent[]; chainId?: string; pending: boolean; empty: string;
}) {
  return <section className="panel activity-panel"><div className="panel-heading"><h2>{title}</h2><span className="tag">链上日志</span></div>
    {rows?.length ? <ul>{rows.map(row => {
      const title = chainId ? getMetadata(chainId, row.id)?.title : undefined;
      return <li key={row.tx}><Link to={row.number === 1n ? `/works/${row.id}` : `/works/${row.id}/history?v=${row.number}`}>
        <span className="row-icon">{row.number === 1n ? <Fingerprint size={17} /> : <GitBranch size={17} />}</span>
        <div><strong>{title || `作品 #${row.id}`}</strong><small>{formatTime(row.timestamp)} · {short(row.author, 6, 4)}</small></div>
        <span className="tag">V{String(row.number)}</span><ArrowUpRight size={16} />
      </Link></li>;
    })}</ul> : <Empty>{pending ? "正在读取…" : rows ? empty : "链上记录暂不可用"}</Empty>}
  </section>;
}

export function Register({ data }: { data: AppData }) {
  return <>
    <Heading title="登记作品" subtitle="为文件创建第一条链上版本记录。" />
    <div className="form-layout">
      <ProofForm data={data} />
      <aside className="panel padded info-aside"><span className="metric-icon"><ShieldCheck size={21} /></span><h2>文件留在你的设备</h2>
        <p>浏览器读取文件并计算 SHA-256。链上交易仅提交指纹，合约记录作者地址、版本和区块时间。</p>
        <p>名称、类型、简介和创作声明只保存在当前浏览器。换设备后可通过作品 ID 查看链上记录。</p>
      </aside>
    </div>
  </>;
}

function ProofForm({ data, work }: { data: AppData; work?: Work }) {
  const [metadata, setMetadata] = useState<Metadata>({ title: "", type: categories[0], description: "" });
  const [claim, setClaim] = useState<Claim>(blankClaim);
  const [hash, setHash] = useState<string>();
  const [receipt, setReceipt] = useState<Receipt>();
  const [warning, setWarning] = useState("");
  const [error, setError] = useState("");
  const [tx, setTx] = useState("");
  const [busy, setBusy] = useState(false);
  const [fileKey, setFileKey] = useState(0);
  const inProgress = useRef(false);
  const otherAuthor = !!(work && data.wallet && work.author.toLowerCase() !== data.wallet.address.toLowerCase());

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!data.chain || !hash || inProgress.current) return;
    if (!data.wallet) { data.chooseWallet(); return; }
    if (!work && !metadata.title.trim()) { setError("请输入作品名称。"); return; }
    inProgress.current = true;
    setBusy(true); setError(""); setTx(""); setReceipt(undefined); setWarning("");
    try {
      const result = await submit(data.chain, data.wallet, hash, work?.id, setTx);
      setReceipt(result);
      try {
        saveLocal(data.chain.id, result.id, result.hash,
          work ? undefined : { ...metadata, title: metadata.title.trim() }, claim);
      } catch {
        setWarning("交易已确认。本地浏览器未能保存作品元数据或创作声明。");
      }
      setFileKey(value => value + 1); setHash(undefined); setClaim(blankClaim);
      if (!work) setMetadata({ title: "", type: categories[0], description: "" });
      data.refresh();
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
      inProgress.current = false;
    }
  }

  return <div className="stack">
    <form className="panel padded form-stack" onSubmit={send}>
      <h2>{work ? "提交新版本" : "作品信息"}</h2>
      <fieldset disabled={busy} className="form-stack">
        {!work && <>
          <div className="form-grid">
            <label>作品名称<input required value={metadata.title} maxLength={100} placeholder="输入作品名称" onChange={e => setMetadata({ ...metadata, title: e.target.value })} /></label>
            <label>作品类型<select value={metadata.type} onChange={e => setMetadata({ ...metadata, type: e.target.value })}>{categories.map(type => <option key={type}>{type}</option>)}</select></label>
          </div>
          <label>作品简介 <span className="muted">（选填）</span><textarea value={metadata.description} maxLength={400} placeholder="简要介绍你的作品" onChange={e => setMetadata({ ...metadata, description: e.target.value })} /></label>
        </>}
        {otherAuthor && <p className="notice warning">当前账户与初始作者不同。提交后由合约执行作者权限检查。</p>}
        <div className="field-label">本地文件</div>
        <FilePicker key={fileKey} onChange={value => { setHash(value); setError(""); setTx(""); }} busy={busy} />
        <ClaimFields value={claim} onChange={setClaim} />
        {error && <div className="notice error" role="alert"><div><strong>合约交易失败</strong><p>{error}</p>{tx && <CopyField label="交易 Hash" value={tx} />}</div></div>}
        {busy && <div className="notice" role="status">
          {tx ? <CopyField label="已广播 · 等待确认" value={tx} /> : "正在向当前钱包请求交易…"}
        </div>}
        <div className="form-action">
          <button className="button primary" type="submit" disabled={busy || !hash || !data.chain}>
            {work ? <GitBranch size={17} /> : <Plus size={17} />}
            {busy ? "正在提交…" : !data.wallet ? "连接钱包后提交" : work ? "提交新版本" : "登记到本地链"}
            <ArrowRight size={16} />
          </button>
          {!data.chain && <span className="muted">等待连接本地链</span>}
        </div>
      </fieldset>
    </form>
    {receipt && <ReceiptCard receipt={receipt} warning={warning} link={!work} />}
  </div>;
}

type Verification = NonNullable<Awaited<ReturnType<typeof verify>>>;

export function Verify({ data }: { data: AppData }) {
  const [hash, setHash] = useState<string>();
  const [state, setState] = useState<"idle" | "busy" | "found" | "missing" | "error">("idle");
  const [match, setMatch] = useState<Verification>();
  const [message, setMessage] = useState("");
  const request = useRef(0);

  async function lookup() {
    if (!data.chain || !hash) return;
    const id = ++request.current;
    setState("busy"); setMatch(undefined); setMessage("");
    try {
      const result = await verify(data.chain, hash);
      if (request.current !== id) return;
      if (result) { setMatch(result); setState("found"); }
      else setState("missing");
    } catch (error) {
      if (request.current === id) { setMessage(errorText(error)); setState("error"); }
    }
  }

  return <>
    <Heading title="验证作品" subtitle="用本地文件查询链上登记，匹配它所在的具体版本。" />
    <div className="form-layout"><div className="stack">
      <section className="panel padded form-stack"><h2>选择待验证文件</h2>
        <FilePicker busy={state === "busy"} onChange={value => {
          request.current += 1; setHash(value); setState("idle"); setMatch(undefined); setMessage("");
        }} />
        <div className="form-action"><button className="button primary" onClick={() => void lookup()} disabled={!hash || !data.chain || state === "busy"}>
          <Search size={17} />{state === "busy" ? "正在查询…" : "查询链上记录"}
        </button>{!data.chain && <span className="muted">连接本地链后可以查询</span>}</div>
      </section>
      {state === "found" && match && <section className="panel padded receipt" aria-label="验证结果">
        <div className="receipt-title"><span><ShieldCheck size={19} /></span><div><h2>已登记且匹配</h2><p>作品 #{String(match.work.id)} · V{String(match.version.number)}</p></div></div>
        <CopyField label="作者地址" value={match.work.author} />
        <CopyField label="内容 Hash" value={match.version.hash} />
        {match.version.tx && <CopyField label="交易 Hash" value={match.version.tx} />}
        <p className="muted">区块时间 {formatTime(match.version.timestamp)}{match.version.block === undefined ? "" : ` · 区块 #${match.version.block}`}</p>
        <Link className="button secondary" to={`/works/${match.work.id}/history?v=${match.version.number}`}>查看匹配的版本 <ArrowUpRight size={16} /></Link>
      </section>}
      {state === "missing" && <div className="notice warning" role="status"><strong>没有找到对应的链上登记记录。</strong></div>}
      {state === "error" && <div className="notice error" role="alert"><div><strong>链上查询失败</strong><p>{message}</p></div></div>}
    </div>
    <aside className="panel padded info-aside"><span className="metric-icon"><Fingerprint size={21} /></span><h2>按文件字节匹配</h2>
      <p>每个已登记版本都有独立指纹。选择曾登记的原始文件，可以查到该版本，即使作品已有更新。</p>
      <p>匹配结果反映链上登记关系。视频转码、压缩或编辑会改变文件字节及其指纹。</p>
    </aside></div>
  </>;
}

export function History() {
  const [id, setId] = useState("");
  const navigate = useNavigate();
  return <>
    <Heading title="版本历史" subtitle="使用作品 ID 打开完整的链上版本时间线。" />
    <form className="panel padded form-stack lookup-form" onSubmit={event => { event.preventDefault(); navigate(`/works/${id.trim()}/history`); }}>
      <label>作品 ID<input required pattern="[1-9][0-9]*" inputMode="numeric" value={id} onChange={event => setId(event.target.value)} placeholder="例如 1" /></label>
      <button className="button primary" type="submit"><Search size={17} />查看版本历史</button>
    </form>
  </>;
}

const UINT256_MAX = (1n << 256n) - 1n;
const positiveId = (value: string | undefined | null) =>
  value && /^[1-9][0-9]{0,77}$/.test(value) && BigInt(value) <= UINT256_MAX ? BigInt(value) : undefined;

export function Details({ data, history = false }: { data: AppData; history?: boolean }) {
  const { id: raw } = useParams();
  const id = positiveId(raw);
  const [params, setParams] = useSearchParams();
  const requested = params.get("v");
  const requestedVersion = positiveId(requested);
  const [work, setWork] = useState<Work>();
  const [error, setError] = useState("");
  const chain = data.chain;

  useEffect(() => {
    let active = true;
    setError("");
    if (!chain || !id) { setWork(undefined); return; }
    void getWork(chain, id).then(value => { if (active) setWork(value); }).catch(error => {
      if (active) { setError(errorText(error)); setWork(undefined); }
    });
    return () => { active = false; };
  }, [chain, id, data.revision]);
  const metadata = work && chain ? getMetadata(chain.id, work.id) : undefined;

  return <>
    <div className="back-link"><Link to={history && id ? `/works/${id}` : "/"}><ArrowLeft size={15} />{history && id ? "返回作品详情" : "返回总览"}</Link></div>
    <Heading title={history ? "版本历史" : metadata?.title ?? (id ? `作品 #${id}` : "作品详情")}
      subtitle={history ? (metadata ? `${metadata.title} · 作品 #${id}` : id ? `作品 #${id}` : "链上作品版本") : "查看作品的链上登记与当前版本。"}
      action={!history && work && <Link className="button secondary" to={`/works/${work.id}/history`}><GitBranch size={17} />查看版本历史</Link>} />
    {!id && <p className="notice error" role="alert">作品 ID 无效。请输入大于 0 的 uint256 整数。</p>}
    {error && <p className="notice error" role="alert">作品查询失败 · {error}</p>}
    {id && chain && !work && !error && <p className="notice" role="status">正在查询链上作品…</p>}
    {work && chain && (history ? <>
      <div className="panel padded history-head">
        <div><span className="tag success">已登记</span><strong>当前版本 V{String(work.current)}</strong></div>
        <form className="jump-form" key={requested ?? ""} onSubmit={event => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get("version")).trim();
          setParams(value ? { v: value } : {});
        }}>
          <label>版本号<input inputMode="numeric" name="version" defaultValue={requested ?? ""} placeholder={String(work.current)} /></label>
          <button className="button secondary" type="submit">定位版本</button>
        </form>
      </div>
      {requested !== null && (!requestedVersion || requestedVersion > work.current)
        ? <p className="notice error" role="alert">版本号超出范围。有效范围为 1 到 {String(work.current)}。</p>
        : <HistoryRecords key={`${chain.id}:${work.id}:${work.current}:${requested ?? ""}`} chain={chain} work={work} selected={requestedVersion} />}
    </> : <>
      <div className="details-layout">
        <section className="panel padded form-stack">
          <div className="detail-title"><h2>登记信息</h2><span className="tag success">已登记 · 本地链</span></div>
          <div className="detail-cells"><div><small>作品 ID</small><strong>#{String(work.id)}</strong></div><div><small>当前版本</small><strong>V{String(work.current)}</strong></div><div><small>作品类型 · 本机</small><strong>{metadata?.type ?? "—"}</strong></div></div>
          {metadata?.description && <p className="local-description">{metadata.description}</p>}
          {!metadata && <p className="muted">此浏览器没有保存作品名称、类型或简介。</p>}
          <CopyField label="创作者地址" value={work.author} />
          <CopyField label="最新 Hash" value={work.hash} />
        </section>
        <ProofForm key={`${chain.id}:${work.id}`} data={data} work={work} />
      </div>
      <div className="section-heading"><h2>最近版本</h2><Link to={`/works/${work.id}/history`}>完整时间线 <ArrowUpRight size={15} /></Link></div>
      <HistoryRecords key={`${chain.id}:${work.id}:${work.current}`} chain={chain} work={work} preview />
    </>)}
  </>;
}

function HistoryRecords({ chain, work, selected, preview = false }: {
  chain: NonNullable<AppData["chain"]>; work: Work; selected?: bigint; preview?: boolean;
}) {
  const [records, setRecords] = useState<Version[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [next, setNext] = useState<bigint | undefined>(selected ?? work.current);

  useEffect(() => {
    if (!loading || !next) return;
    let active = true;
    void versions(chain, work, next, preview ? 2 : 8).then(page => {
      if (!active) return;
      setRecords(current => [...current, ...page]); setLoading(false);
      const last = page.at(-1)?.number;
      setNext(last && last > 1n ? last - 1n : undefined);
    }).catch(error => {
      if (active) { setError(errorText(error)); setLoading(false); }
    });
    return () => { active = false; };
  }, [chain, work, preview, next, loading]);

  return <><Timeline records={records} chainId={chain.id} selected={selected} />
    {loading && <p className="notice" role="status"><Clock3 size={17} />正在读取版本…</p>}
    {error && <p className="notice error" role="alert">版本读取失败 · {error}</p>}
    {!loading && next && !preview && <button className="button secondary" onClick={() => { setError(""); setLoading(true); }}>
      <ArrowDown size={16} />{error ? "重试读取" : "加载更早版本"}
    </button>}
  </>;
}
