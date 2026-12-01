import { useEffect, useMemo, useState } from "react";
import { dayKey, mergeDays, type DayDoc } from "../../src/shared/owner";
import { api } from "./api";
import { Bars, ErrorBox, hhmm, Loading, METHOD, shortDay, som, somFull, TYPE } from "./ui";

type Preset = "today" | "yesterday" | "week" | "month" | "lastMonth" | "custom";
const PRESETS: [Preset, string][] = [["today", "Bugun"], ["yesterday", "Kecha"], ["week", "7 kun"], ["month", "Shu oy"], ["lastMonth", "O‘tgan oy"], ["custom", "Tanlash"]];

function range(p: Preset): [string, string] {
  const n = new Date();
  const d = (y: number, m: number, day: number) => dayKey(new Date(y, m, day));
  switch (p) {
    case "today": return [dayKey(n), dayKey(n)];
    case "yesterday": { const y = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1); return [dayKey(y), dayKey(y)]; }
    case "week": return [d(n.getFullYear(), n.getMonth(), n.getDate() - 6), dayKey(n)];
    case "month": return [d(n.getFullYear(), n.getMonth(), 1), dayKey(n)];
    case "lastMonth": return [d(n.getFullYear(), n.getMonth() - 1, 1), d(n.getFullYear(), n.getMonth(), 0)];
    default: return [dayKey(n), dayKey(n)];
  }
}
function allDays(from: string, to: string) {
  const out: string[] = [];
  const [y, m, d] = from.split("-").map(Number);
  for (let t = new Date(y, m - 1, d); dayKey(t) <= to && out.length < 400; t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1)) out.push(dayKey(t));
  return out;
}

/** To‘liq hisobot: davr bo‘yicha */
export function Reports() {
  const [p, setP] = useState<Preset>("today");
  const [custom, setCustom] = useState(range("week"));
  const [from, to] = p === "custom" ? custom : range(p);
  const [days, setDays] = useState<DayDoc[] | null>(null);
  const [err, setErr] = useState("");
  const [sort, setSort] = useState<"sum" | "qty">("sum");
  const [more, setMore] = useState(false);
  const [allP, setAllP] = useState(false);
  const load = () => { setErr(""); setDays(null); api.days(from, to).then(setDays).catch((e) => setErr(e.message)); };
  useEffect(load, [from, to]);
  const m = useMemo(() => (days && days.length ? mergeDays(days) : null), [days]);
  const list = allDays(from, to);
  const byDay = new Map((days ?? []).map((d) => [d.day, d.report.revenue]));
  const r = m?.report;
  const products = r ? [...r.products].sort((a, b) => b[sort] - a[sort]) : [];

  return (
    <div className="page">
      <h1 className="page-title">Hisobot</h1>
      <div className="chips scroll">
        {PRESETS.map(([k, l]) => <button key={k} className={`chip ${p === k ? "on" : ""}`} onClick={() => setP(k)}>{l}</button>)}
      </div>
      {p === "custom" && (
        <div className="dates card">
          <label>Dan<input type="date" value={custom[0]} max={custom[1]} onChange={(e) => e.target.value && setCustom([e.target.value, custom[1]])} /></label>
          <label>Gacha<input type="date" value={custom[1]} min={custom[0]} max={dayKey(new Date())} onChange={(e) => e.target.value && setCustom([custom[0], e.target.value])} /></label>
        </div>
      )}
      {err ? <ErrorBox error={err} retry={load} /> : !days ? <Loading /> : !r ? <div className="empty">Bu davrda ma'lumot yo‘q</div> : (
        <>
          <div className="hero card">
            <span>Tushum · {from === to ? shortDay(from) : `${shortDay(from)} — ${shortDay(to)}`}</span>
            <b>{som(r.revenue)} <small>so‘m</small></b>
            <div className="kpis">
              <div><b>{r.orders}</b><span>buyurtma</span></div>
              <div><b>{som(r.avgCheck)}</b><span>o‘rtacha chek</span></div>
              <div><b>{r.cancelled}</b><span>bekor qilingan</span></div>
            </div>
          </div>

          {list.length > 1 && (
            <div className="card">
              <h3>Kunlar bo‘yicha</h3>
              <Bars values={list.map((k) => byDay.get(k) ?? 0)} labels={list.map(shortDay)} every={Math.ceil(list.length / 7)} tip={(i) => <span><b>{shortDay(list[i])}</b> · {somFull(byDay.get(list[i]) ?? 0)}</span>} />
            </div>
          )}

          <div className="card">
            <h3>Soatlar bo‘yicha</h3>
            <Bars values={m.hourly.slice(6).map((h) => h.sum)} labels={m.hourly.slice(6).map((_, i) => String(i + 6))} every={3}
              tip={(i) => <span><b>{i + 6}:00–{i + 7}:00</b> · {somFull(m.hourly[i + 6].sum)} · {m.hourly[i + 6].orders} buyurtma</span>} />
          </div>

          <Section title="To‘lov turlari" rows={Object.entries(r.byMethod).sort((a, b) => b[1] - a[1]).map(([k, v]) => [METHOD[k] ?? k, som(v)])} />
          <Section title="Buyurtma turlari" rows={Object.entries(r.byType).map(([k, v]) => [`${TYPE[k] ?? k} (${v.count})`, som(v.sum)])} />
          <Section title="Ofitsiantlar" rows={r.byWaiter.map((w) => [`${w.name} (${w.orders})`, som(w.sum)])} />
          <Section title="Kassirlar" rows={r.byCashier.map((c) => [`${c.name} (${c.checks} chek)`, som(c.sum)])} />
          <Section title="Kassa" rows={[
            ["Kassaga kirim", som(r.cashIn)], ["Kassadan chiqim", som(r.cashOut)], ["Kassada naqd", som(r.cashInDrawer)],
            ["Xizmat haqi", som(r.service)], ["Chegirmalar", som(r.discount)],
            ["Yangi qarzlar", som(r.debtNew)], ["Qaytarilgan qarzlar", som(Object.values(r.debtPaid).reduce((a, b) => a + b, 0))],
          ]} />

          <div className="card">
            <div className="card-head">
              <h3>Taomlar ({products.length})</h3>
              <div className="seg">
                <button className={sort === "sum" ? "on" : ""} onClick={() => setSort("sum")}>Summa</button>
                <button className={sort === "qty" ? "on" : ""} onClick={() => setSort("qty")}>Soni</button>
              </div>
            </div>
            <div className="rows">
              {products.slice(0, allP ? 999 : 15).map((x, i) => (
                <div key={x.name} className="row"><span className="rank">{i + 1}</span><span className="name">{x.name}</span><span className="qty">{x.qty} ta</span><b>{som(x.sum)}</b></div>
              ))}
            </div>
          </div>

          {!allP && products.length > 15 && <button className="btn wide" onClick={() => setAllP(true)}>Barcha taomlar ({products.length})</button>}

          <div className="card">
            <h3>Amallar ({r.transactions.length})</h3>
            <div className="rows">
              {r.transactions.slice(0, more ? 500 : 30).map((t, i) => (
                <div key={i} className="row tx">
                  <span className="muted">{from === to ? hhmm(t.at) : `${shortDay(dayKey(t.at))} ${hhmm(t.at)}`}</span>
                  <span className="name">{t.kind === "kirim" ? "Kirim" : t.kind === "chiqim" ? "Chiqim" : t.kind === "qarz-tolov" ? "Qarz to‘lovi" : t.ref} <small className="muted">{METHOD[t.method] ?? t.method} · {t.who}{t.kind === "kirim" || t.kind === "chiqim" ? ` · ${t.ref}` : ""}</small></span>
                  <b className={t.kind === "chiqim" ? "neg" : ""}>{t.kind === "chiqim" ? "−" : ""}{som(t.amount)}</b>
                </div>
              ))}
            </div>
            {!more && r.transactions.length > 30 && <button className="btn wide" onClick={() => setMore(true)}>Hammasini ko‘rsatish</button>}
          </div>
        </>
      )}
    </div>
  );
}

function Section({ title, rows }: { title: string; rows: [string, string][] }) {
  if (!rows.length) return null;
  return (
    <div className="card">
      <h3>{title}</h3>
      <div className="rows">{rows.map(([a, b]) => <div key={a} className="row"><span className="name">{a}</span><b>{b}</b></div>)}</div>
    </div>
  );
}
