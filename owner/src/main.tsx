import "@fontsource-variable/inter";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, currentEmail, login, logout, setLogoutHandler } from "./api";
import { Dashboard } from "./Dashboard";
import { Menu } from "./Menu";
import { Reports } from "./Reports";
import { ago, Icon, toast, Toasts } from "./ui";
import emblem from "../../src/assets/emblem.svg";
import "./styles.css";

declare const __APP_VERSION__: string;
const apkVer = /DostlikEgasiAPK\/([\d.]+)/.exec(navigator.userAgent)?.[1] ?? null;
const newer = (a: string, b: string) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); return false; };

function Login({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = () => {
    setBusy(true); setErr("");
    login(f.email, f.password).then(onDone).catch((e) => setErr(e.message)).finally(() => setBusy(false));
  };
  return (
    <div className="login">
      <img src={emblem} alt="" />
      <h1>Do‘stlik</h1>
      <p>Savdo, hisobot va menyu</p>
      <form onSubmit={(e) => { e.preventDefault(); go(); }}>
        <label className="field"><span>Email</span><input type="email" autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label className="field"><span>Parol</span><input type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
        {err && <div className="form-err">{err}</div>}
        <button className="btn primary wide" disabled={busy || !f.email || !f.password}>{busy ? "Kirilmoqda…" : "Kirish"}</button>
      </form>
      <small>Saytning admin paneliga kiradigan email va parol</small>
    </div>
  );
}

function More() {
  const [live, setLive] = useState<{ updatedAt: string; version: string } | null>(null);
  useEffect(() => { api.live().then(setLive).catch(() => {}); }, []);
  return (
    <div className="page">
      <h1 className="page-title">Sozlamalar</h1>
      <div className="card rows">
        <div className="row"><span className="name">Akkaunt</span><b>{currentEmail()}</b></div>
        <div className="row"><span className="name">Kassa oxirgi marta yuborgan</span><b>{ago(live?.updatedAt)}</b></div>
        <div className="row"><span className="name">Kassa versiyasi</span><b>{live?.version ?? "—"}</b></div>
        <div className="row"><span className="name">Ilova versiyasi</span><b>{__APP_VERSION__}{apkVer ? ` · APK ${apkVer}` : ""}</b></div>
      </div>
      <p className="muted small">Kassa internetga ulangan bo‘lsa har 2 daqiqada va har to‘lovdan keyin ma'lumot yuboradi. Ilova o‘zi yangilanadi.</p>
      <button className="btn wide" onClick={() => { location.reload(); }}><Icon name="refresh" size={18} /> Yangilash</button>
      <button className="btn danger-text wide" onClick={logout}><Icon name="logout" size={18} /> Chiqish</button>
      <p className="muted small c">V57 · Sardor Arziqulov</p>
    </div>
  );
}

const TABS = [
  { id: "home", label: "Bugun", icon: "home" },
  { id: "reports", label: "Hisobot", icon: "chart" },
  { id: "menu", label: "Menyu", icon: "menu" },
  { id: "more", label: "Sozlamalar", icon: "gear" },
] as const;

function App() {
  const [authed, setAuthed] = useState(!!currentEmail());
  const [tab, setTab] = useState<string>(() => location.hash.slice(1) || "home");
  const [apk, setApk] = useState<{ version: string; url: string } | null>(null);
  useEffect(() => { setLogoutHandler(() => setAuthed(false)); }, []);
  useEffect(() => { history.replaceState(null, "", `#${tab}`); window.scrollTo(0, 0); }, [tab]);
  useEffect(() => {
    if (!apkVer) return;
    fetch("./apk.json", { cache: "no-store" }).then((r) => r.json()).then((j) => { if (newer(j.version, apkVer)) setApk(j); }).catch(() => {});
  }, []);
  useEffect(() => {
    const off = () => toast("Internet yo‘q", "err");
    addEventListener("offline", off);
    return () => removeEventListener("offline", off);
  }, []);
  if (!authed) return <><Login onDone={() => setAuthed(true)} /><Toasts /></>;
  return (
    <>
      {apk && <a className="update-bar" href={apk.url}>Ilovaning yangi versiyasi ({apk.version}) — yuklab olish uchun bosing</a>}
      <main>
        {tab === "home" && <Dashboard />}
        {tab === "reports" && <Reports />}
        {tab === "menu" && <Menu />}
        {tab === "more" && <More />}
      </main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
            <Icon name={t.icon} size={23} /><span>{t.label}</span>
          </button>
        ))}
      </nav>
      <Toasts />
    </>
  );
}

if ("serviceWorker" in navigator && !/^(localhost|127)/.test(location.hostname)) navigator.serviceWorker.register("./sw.js").catch(() => {});
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
