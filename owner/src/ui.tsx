import { useEffect, useRef, useState, type ReactNode } from "react";

export const som = (n: number) => `${Math.round(n).toLocaleString("ru-RU").replace(/ /g, " ")}`;
export const somFull = (n: number) => `${som(n)} so‘m`;
export const short = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} mlrd` : n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)} mln` : n >= 1e3 ? `${Math.round(n / 1e3)} ming` : String(n));
export const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
export const ago = (iso: string | null | undefined) => {
  if (!iso) return "hali yo‘q";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "hozirgina";
  if (m < 60) return `${m} daqiqa oldin`;
  if (m < 60 * 24) return `${Math.floor(m / 60)} soat oldin`;
  return new Date(iso).toLocaleDateString("ru-RU");
};
const OY = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const HAFTA = ["yakshanba", "dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba"];
export const dayTitle = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return `${d}-${OY[m - 1]}, ${HAFTA[dt.getDay()]}`;
};
export const shortDay = (key: string) => { const [, m, d] = key.split("-").map(Number); return `${d}.${String(m).padStart(2, "0")}`; };
export const METHOD: Record<string, string> = { naqd: "Naqd", terminal: "Terminal", qr: "QR kod", click: "Click", payme: "Payme", qarz: "Qarzga" };
export const TYPE: Record<string, string> = { zal: "Zalda", olib: "Olib ketish", yetkaz: "Yetkazib berish" };

const P: Record<string, string> = {
  home: "M3 11 12 3l9 8M5 9.5V21h14V9.5",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  menu: "M4 6h16M4 12h16M4 18h10",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.5 7.5 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.5 7.5 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z",
  left: "M15 18l-6-6 6-6",
  right: "M9 18l6-6-6-6",
  plus: "M12 5v14M5 12h14",
  x: "M6 6l12 12M18 6 6 18",
  camera: "M4 8h3l2-3h6l2 3h3v11H4V8Zm8 9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  search: "m21 21-4.3-4.3M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z",
  refresh: "M20 11a8 8 0 0 0-14.9-3M4 13a8 8 0 0 0 14.9 3M20 4v4h-4M4 20v-4h4",
  table: "M3 10h18M5 10v9M19 10v9M7 6h10l2 4H5l2-4Z",
  check: "M5 12l5 5L20 7",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v5l3 2",
  folder: "M3 6h6l2 2h10v11H3V6Z",
  logout: "M15 4h4v16h-4M10 17l5-5-5-5M15 12H3",
};
export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={P[name]} /></svg>;
}

/** Ustunli grafik (bitta qator) — bosilgan ustun qiymati tepada chiqadi */
export function Bars({ values, labels, tip, every = 1, height = 170 }: { values: number[]; labels: string[]; tip: (i: number) => ReactNode; every?: number; height?: number }) {
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(1, ...values);
  const nice = niceMax(max);
  const W = 100 / values.length;
  useEffect(() => setSel(null), [values]);
  return (
    <div className="bars">
      <div className="bars-tip">{sel !== null ? tip(sel) : <span className="muted">Ustunni bosing — batafsil</span>}</div>
      <div className="bars-plot" style={{ height }}>
        {[0.5, 1].map((g) => <div key={g} className="grid" style={{ bottom: `${g * 100}%` }}><span>{short(nice * g)}</span></div>)}
        {values.map((v, i) => (
          <button key={i} className={`bar ${sel === i ? "on" : ""} ${sel !== null && sel !== i ? "dim" : ""}`} style={{ left: `${i * W}%`, width: `${W}%` }} onClick={() => setSel(sel === i ? null : i)} aria-label={labels[i]}>
            <i style={{ height: `${(v / nice) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="bars-x">
        {labels.map((l, i) => <span key={i} style={{ left: `${(i + 0.5) * W}%` }}>{i % every === 0 ? l : ""}</span>)}
      </div>
    </div>
  );
}
function niceMax(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Yopish"><Icon name="x" /></button></div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

let toastFn: (t: string, kind?: "ok" | "err") => void = () => {};
export const toast = (t: string, kind: "ok" | "err" = "ok") => toastFn(t, kind);
export function Toasts() {
  const [list, setList] = useState<{ id: number; t: string; kind: string }[]>([]);
  const n = useRef(0);
  toastFn = (t, kind = "ok") => {
    const id = ++n.current;
    setList((l) => [...l.filter((x) => x.t !== t), { id, t, kind }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 3500);
  };
  return <div className="toasts">{list.map((x) => <div key={x.id} className={`toast ${x.kind}`}>{x.t}</div>)}</div>;
}

export function Loading({ text = "Yuklanmoqda…" }: { text?: string }) {
  return <div className="loading"><span className="spin" />{text}</div>;
}
export function ErrorBox({ error, retry }: { error: string; retry?: () => void }) {
  return <div className="error-box"><p>{error}</p>{retry && <button className="btn" onClick={retry}>Qayta urinish</button>}</div>;
}
