import { useEffect, useState } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { Activity, Box, ChevronDown, Fingerprint, GitBranch, LayoutGrid, Plus, ShieldCheck, Wallet as WalletIcon, X } from "lucide-react";
import { checkChain, connectMetaMask, demoAccounts, demoNames, errorText, ethereum, openChain, CHAIN_ID, type Chain, type Wallet } from "./chain";
import { short } from "./local";
import { Dashboard, Details, History, Register, Verify } from "./pages";

export type AppData = {
  chain?: Chain; wallet?: Wallet; connectivity: "loading" | "online" | "offline";
  chainError: string; revision: number; refresh: () => void; chooseWallet: () => void;
};

const navigation = [
  { to: "/", label: "总览", icon: LayoutGrid },
  { to: "/register", label: "登记作品", icon: Plus },
  { to: "/verify", label: "验证作品", icon: ShieldCheck },
  { to: "/history", label: "版本历史", icon: GitBranch },
];

export function App() {
  const [chain, setChain] = useState<Chain>();
  const [connectivity, setConnectivity] = useState<AppData["connectivity"]>("loading");
  const [chainError, setChainError] = useState("");
  const [wallet, setWallet] = useState<Wallet>();
  const [walletError, setWalletError] = useState("");
  const [walletOpen, setWalletOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const location = useLocation();
  const currentPage = navigation.find(item => item.to === location.pathname)?.label ??
    (location.pathname.endsWith("/history") ? "版本历史" : "作品详情");

  useEffect(() => {
    let active = true;
    let connection: Chain | undefined;
    setConnectivity("loading");
    setChain(undefined);
    setChainError("");
    setWallet(undefined);
    void openChain().then(value => {
      if (!active) { value.provider.destroy(); return; }
      connection = value;
      setChain(value);
      setConnectivity("online");
    }).catch(error => {
      if (active) {
        setConnectivity("offline");
        setChainError(errorText(error));
      }
    });
    return () => { active = false; connection?.provider.destroy(); };
  }, [connectionAttempt]);

  useEffect(() => {
    if (!chain) return;
    let active = true;
    let timer: number;
    async function poll() {
      try {
        await checkChain(chain!);
        if (active) { setConnectivity("online"); setChainError(""); }
      } catch (error) {
        if (active) { setConnectivity("offline"); setChainError(errorText(error)); }
      }
      if (active) timer = window.setTimeout(poll, 6500);
    }
    timer = window.setTimeout(poll, 6500);
    return () => { active = false; window.clearTimeout(timer); };
  }, [chain]);

  useEffect(() => {
    if (wallet?.mode !== "metamask") return;
    const injected = ethereum();
    let active = true;
    const sync = async () => {
      try {
        const accounts = await injected?.request({ method: "eth_accounts" }) as string[] | undefined;
        const network = await injected?.request({ method: "eth_chainId" }) as string | undefined;
        if (!active) return;
        if (accounts?.length && network && BigInt(network) === BigInt(CHAIN_ID)) {
          const address = accounts[0];
          setWallet(current => current?.mode === "metamask" && current.address !== address
            ? { mode: "metamask", address } : current);
        } else {
          setWallet(undefined);
        }
      } catch (error) {
        if (active) { setWallet(undefined); setWalletError(errorText(error)); }
      }
    };
    injected?.on?.("accountsChanged", sync);
    injected?.on?.("chainChanged", sync);
    injected?.on?.("disconnect", sync);
    return () => {
      active = false;
      for (const name of ["accountsChanged", "chainChanged", "disconnect"]) injected?.removeListener?.(name, sync);
    };
  }, [wallet?.mode]);

  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  async function selectWallet(index?: number) {
    if (!chain || connectivity !== "online") return;
    setBusy(true);
    setWalletError("");
    try {
      if (index === undefined) {
        setWallet(await connectMetaMask());
      } else {
        const addresses = await demoAccounts(chain);
        setWallet({ mode: "demo", address: addresses[index], demoIndex: index });
      }
      setWalletOpen(false);
    } catch (error) {
      setWalletError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  const walletName = wallet?.mode === "demo" ? demoNames[wallet.demoIndex!] : wallet ? short(wallet.address) : "连接钱包";
  const data: AppData = {
    chain: connectivity === "online" ? chain : undefined,
    wallet, connectivity, chainError, revision, refresh: () => setRevision(value => value + 1),
    chooseWallet: () => { setWalletError(""); setWalletOpen(true); },
  };

  return <div className="shell">
    <aside className="sidebar">
      <Link className="brand" to="/"><div className="brand-mark"><Fingerprint size={22} /></div><span>Creator<span>Proof</span></span></Link>
      <div className="nav-caption">工作台</div>
      <nav aria-label="工作台">
        {navigation.map(({ to, label, icon: Icon }) =>
          <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) =>
            isActive || (to === "/history" && location.pathname.endsWith("/history")) ? "nav-link active" : "nav-link"}>
            <Icon size={18} /><span>{label}</span>
          </NavLink>)}
      </nav>
      <div className="side-bottom">
        <div className="side-network"><div className="network-icon"><Box size={17} /></div><div><strong>本地模拟链</strong><small>Hardhat · 31337</small></div></div>
        <span className="side-note"><Activity size={13} /> 版本溯源工作台</span>
      </div>
    </aside>
    <div className="main-shell">
      <header className="topbar">
        <div className="breadcrumbs"><span>工作台</span><span className="crumb-divider">/</span><strong>{currentPage}</strong></div>
        <div className="top-actions">
          <span className={`network-pill ${connectivity}`}><i />{connectivity === "online" ? "DEMO · 本地链" : connectivity === "loading" ? "正在连接" : "NOT CONNECTED"}</span>
          <button className="button wallet-button" onClick={data.chooseWallet}><WalletIcon size={16} />{walletName}<ChevronDown size={14} /></button>
        </div>
      </header>
      <main className="content">
        {connectivity === "offline" && <div className="notice error" role="status"><div><strong>本地链未连接</strong><p>{chainError}</p></div><button className="button secondary" onClick={() => setConnectionAttempt(n => n + 1)}>重试连接</button></div>}
        <Routes>
          <Route path="/" element={<Dashboard data={data} />} />
          <Route path="/register" element={<Register data={data} />} />
          <Route path="/verify" element={<Verify data={data} />} />
          <Route path="/history" element={<History />} />
          <Route path="/works/:id" element={<Details key={location.pathname} data={data} />} />
          <Route path="/works/:id/history" element={<Details key={location.pathname} data={data} history />} />
          <Route path="*" element={<section className="panel padded"><h1>页面不存在</h1><Link to="/">返回总览</Link></section>} />
        </Routes>
        <footer className="footer"><span>CreatorProof</span><span>Vyper 0.4.3 <i /> SHA-256</span></footer>
      </main>
    </div>
    {walletOpen && <div className="overlay" onClick={event => { if (event.target === event.currentTarget && !busy) setWalletOpen(false); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="wallet-title" onKeyDown={event => {
        if (event.key === "Escape" && !busy) setWalletOpen(false);
      }}>
        <div className="dialog-heading"><h2 id="wallet-title">{wallet ? "切换钱包" : "连接钱包"}</h2><button className="icon-button" autoFocus aria-label="关闭" disabled={busy} onClick={() => setWalletOpen(false)}><X size={19} /></button></div>
        {wallet && <p className="mono wrap">{wallet.address}</p>}
        {!data.chain && <p className="muted">连接本地链后即可选择钱包。</p>}
        <button className="wallet-option" disabled={!data.chain || busy} onClick={() => void selectWallet()}><WalletIcon size={19} /><span>MetaMask<small>使用浏览器扩展确认交易</small></span></button>
        <div className="dialog-label">本地模拟账户</div>
        {demoNames.map((name, index) => <button className="wallet-option" key={name} disabled={!data.chain || busy} onClick={() => void selectWallet(index)}>
          <span className="avatar">{name[0]}</span><span>{name}<small>{["作品创作者", "普通用户", "其他创作者"][index]}</small></span>
          {wallet?.demoIndex === index && <span className="tag">已选</span>}
        </button>)}
        {walletError && <p className="notice error" role="alert">{walletError}</p>}
        {wallet && <button className="button secondary" disabled={busy} onClick={() => { setWallet(undefined); setWalletOpen(false); }}>断开当前钱包</button>}
      </div>
    </div>}
  </div>;
}
