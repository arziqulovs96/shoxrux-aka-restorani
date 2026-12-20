import "@fontsource-variable/inter";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, currentEmail, login, logout, setLogoutHandler, type AccessUser, type Me } from "./api";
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

/** Egasi uchun: kim savdoni ko‘radi, kim menyuni o‘zgartiradi */
function Access() {
  const [users, setUsers] = useState<AccessUser[] | null>(null);
  const [busy, setBusy] = useState("");
  useEffect(() => { api.access().then(setUsers).catch((e) => toast(e.message, "err")); }, []);
  const set = (u: AccessUser, patch: { sales?: boolean; menu?: boolean }) => {
    setBusy(u.uid);
    api.setAccess(u.uid, patch).then((l) => { setUsers(l); toast("Saqlandi"); }).catch((e) => toast(e.message, "err")).finally(() => setBusy(""));
  };
  if (!users) return <div className="card"><span className="muted">Yuklanmoqda…</span></div>;
  return (
    <div className="card">
      <h3>Kirish huquqlari</h3>
      <p className="muted small">Kim savdo va hisobotlarni ko‘radi, kim menyuni o‘zgartiradi. O‘zgarish darhol kuchga kiradi.</p>
      <div className="access">
        {users.map((u) => (
          <div key={u.uid} className={`acc ${u.active ? "" : "off"}`}>
            <div className="acc-who"><b>{u.name || u.email}</b><span>{u.email} · {u.role === "owner" ? "egasi" : u.role === "admin" ? "admin" : "menejer"}{u.active ? "" : " · o‘chirilgan"}</span></div>
            {u.fixed ? <span className="tag kitchen">Hammasi</span> : (
              <div className="acc-sw">
                <label><span>Savdo</span><span className="switch"><input type="checkbox" disabled={busy === u.uid} checked={u.sales} onChange={(e) => set(u, { sales: e.target.checked })} /><i /></span></label>
                <label><span>Menyu</span><span className="switch"><input type="checkbox" disabled={busy === u.uid} checked={u.menu} onChange={(e) => set(u, { menu: e.target.checked })} /><i /></span></label>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function More({ me }: { me: Me }) {
  const [live, setLive] = useState<{ updatedAt: string; version: string } | null>(null);
  useEffect(() => { if (me.sales) api.live().then(setLive).catch(() => {}); }, [me.sales]);
  return (
    <div className="page">
      <h1 className="page-title">Sozlamalar</h1>
      <div className="card rows">
        <div className="row"><span className="name">Akkaunt</span><b>{currentEmail()}</b></div>
        <div className="row"><span className="name">Huquq</span><b>{me.sales ? "Savdo" : ""}{me.sales && me.menu ? " + " : ""}{me.menu ? "Menyu" : ""}{!me.sales && !me.menu ? "Yo‘q" : ""}</b></div>
        {me.sales && <div className="row"><span className="name">Kassa oxirgi marta yuborgan</span><b>{ago(live?.updatedAt)}</b></div>}
        {me.sales && <div className="row"><span className="name">Kassa versiyasi</span><b>{live?.version ?? "—"}</b></div>}
        <div className="row"><span className="name">Ilova versiyasi</span><b>{__APP_VERSION__}{apkVer ? ` · APK ${apkVer}` : ""}</b></div>
      </div>
      {me.manage && <Access />}
      <p className="muted small">Kassa internetga ulangan bo‘lsa har 2 daqiqada va har to‘lovdan keyin ma'lumot yuboradi. Ilova o‘zi yangilanadi.</p>
      <button className="btn wide" onClick={() => { location.reload(); }}><Icon name="refresh" size={18} /> Yangilash</button>
      <button className="btn danger-text wide" onClick={logout}><Icon name="logout" size={18} /> Chiqish</button>
      <p className="muted small c">V57 · Sardor Arziqulov</p>
    </div>
  );
}

const TABS = [
  { id: "home", label: "Bugun", icon: "home", need: "sales" },
  { id: "reports", label: "Hisobot", icon: "chart", need: "sales" },
  { id: "menu", label: "Menyu", icon: "menu", need: "menu" },
  { id: "more", label: "Sozlamalar", icon: "gear", need: null },
] as const;

function App() {
  const [authed, setAuthed] = useState(!!currentEmail());
  const [tab, setTab] = useState<string>(() => location.hash.slice(1) || "home");
  const [apk, setApk] = useState<{ version: string; url: string } | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [meErr, setMeErr] = useState("");
  useEffect(() => { setLogoutHandler(() => { setAuthed(false); setMe(null); }); }, []);
  // foydalanuvchi huquqlari: savdo / menyu
  useEffect(() => {
    if (!authed) return;
    setMeErr("");
    api.me().then((m) => {
      setMe(m);
      const ok = (id: string) => { const t = TABS.find((x) => x.id === id); return !t?.need || m[t.need]; };
      setTab((cur) => (ok(cur) ? cur : m.sales ? "home" : m.menu ? "menu" : "more"));
    }).catch((e) => setMeErr(e.message));
  }, [authed]);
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
  if (!me) return <main>{meErr ? <div className="page"><div className="error-box"><p>{meErr}</p><button className="btn" onClick={() => location.reload()}>Qayta urinish</button><button className="btn danger-text" onClick={logout}>Chiqish</button></div></div> : <div className="loading"><span className="spin" />Yuklanmoqda…</div>}<Toasts /></main>;
  const tabs = TABS.filter((t) => !t.need || me[t.need]);
  return (
    <>
      {apk && <a className="update-bar" href={apk.url}>Ilovaning yangi versiyasi ({apk.version}) — yuklab olish uchun bosing</a>}
      <main>
        {tab === "home" && me.sales && <Dashboard />}
        {tab === "reports" && me.sales && <Reports />}
        {tab === "menu" && me.menu && <Menu canEdit={me.menu} />}
        {tab === "more" && <More me={me} />}
      </main>
      <nav className="tabbar">
        {tabs.map((t) => (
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
