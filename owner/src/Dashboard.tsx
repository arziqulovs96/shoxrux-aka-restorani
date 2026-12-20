import { useCallback, useEffect, useMemo, useState } from "react";
import { dayKey, dayStart, type DayDoc, type LiveDoc } from "../../src/shared/owner";
import { api } from "./api";
import { ago, Bars, dayTitle, ErrorBox, hhmm, Icon, Loading, METHOD, som, somFull } from "./ui";

const shift = (key: string, n: number) => { const [y, m, d] = key.split("-").map(Number); return dayKey(new Date(y, m - 1, d + n)); };

/** Bosh sahifa: tanlangan kun savdosi, soatbay grafik, taomlar, ochiq stollar */
export function Dashboard() {
  const today = dayKey(new Date());
  const [day, setDay] = useState(today);
  const [doc, setDoc] = useState<DayDoc | null | undefined>(undefined);
  const [prev, setPrev] = useState<DayDoc | null>(null);
  const [live, setLive] = useState<LiveDoc | null>(null);
  const [err, setErr] = useState("");
  const [item, setItem] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [showTables, setShowTables] = useState(false);
  const [all, setAll] = useState(false);

  const load = useCallback(() => {
    setErr("");
    Promise.all([api.days(shift(day, -7), day), api.live()])
      .then(([d, l]) => { setDoc(d.find((x) => x.day === day) ?? null); setPrev(d.find((x) => x.day === shift(day, -7)) ?? null); setLive(l); })
      .catch((e) => setErr(e.message));
  }, [day]);
  useEffect(() => { setDoc(undefined); setItem(null); load(); }, [load]);
  useEffect(() => { if (day !== today) return; const t = setInterval(load, 60_000); return () => clearInterval(t); }, [load, day, today]);

  const r = doc?.report;
  const sel = item && doc ? doc.items.find((i) => i.name === item) ?? null : null;
  const span = useMemo(() => {
    let a = 8, b = 23;
    doc?.hourly.forEach((h, i) => { if (h.sum) { a = Math.min(a, i); b = Math.max(b, i); } });
    return [a, b] as const;
  }, [doc]);
  const hours = Array.from({ length: span[1] - span[0] + 1 }, (_, i) => span[0] + i);
  const items = (doc?.items ?? []).filter((i) => !q || i.name.toLowerCase().includes(q.toLowerCase()));
  const peak = doc ? doc.hourly.reduce((b, h, i) => (h.sum > doc.hourly[b].sum ? i : b), 0) : 0;

  return (
    <div className="page">
      <div className="day-nav">
        <button className="icon-btn" onClick={() => setDay(shift(day, -1))} aria-label="Oldingi kun"><Icon name="left" /></button>
        <div className="day-title">
          <b>{day === today ? "Bugun" : day === shift(today, -1) ? "Kecha" : dayTitle(day)}</b>
          {day === today || day === shift(today, -1) ? <span>{dayTitle(day)}</span> : null}
        </div>
        <button className="icon-btn" disabled={day >= today} onClick={() => setDay(shift(day, 1))} aria-label="Keyingi kun"><Icon name="right" /></button>
      </div>

      {day === today && live && (
        <button className="card live" onClick={() => setShowTables(!showTables)}>
          <div className="live-row">
            <Icon name="table" />
            <div><b>{live.openOrders} ta ochiq stol</b><span>{somFull(live.openSum)} hali to‘lanmagan</span></div>
            <small className={Date.now() - new Date(live.updatedAt).getTime() > 10 * 60_000 ? "warn" : ""}>Kassa: {ago(live.updatedAt)}</small>
          </div>
          {showTables && live.tables.length > 0 && (
            <div className="live-list">
              {live.tables.map((t, i) => (
                <div key={i}><span>{t.where}</span><span className="muted">{t.waiter} · {hhmm(t.since)}</span><b>{som(t.sum)}</b></div>
              ))}
            </div>
          )}
        </button>
      )}

      {err ? <ErrorBox error={err} retry={load} /> : doc === undefined ? <Loading /> : !doc || !r || r.orders + r.cancelled === 0 && r.cashIn + r.cashOut === 0 ? (
        <div className="empty">Bu kunda savdo yo‘q{day === today ? " (yoki kassa hali yubormagan)" : ""}</div>
      ) : (
        <>
          <div className="hero card">
            <span>Tushum</span>
            <b>{som(r.revenue)} <small>so‘m</small></b>
            {prev && prev.report.revenue > 0 && (() => {
              const p = Math.round(((r.revenue - prev.report.revenue) / prev.report.revenue) * 100);
              return <em className={`trend ${p >= 0 ? "up" : "down"}`}>{p >= 0 ? "▲" : "▼"} {Math.abs(p)}% · o‘tgan {["yakshanba", "dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba"][dayStart(prev.day).getDay()]}ga nisbatan</em>;
            })()}
            <div className="kpis">
              <div><b>{r.orders}</b><span>buyurtma</span></div>
              <div><b>{som(r.avgCheck)}</b><span>o‘rtacha chek</span></div>
              <div><b>{som(r.cashInDrawer)}</b><span>kassada naqd</span></div>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <h3>{sel ? "Soatbay (dona)" : "Soatbay savdo"}</h3>
              {sel && <button className="chip on" onClick={() => setItem(null)}>{sel.name} <Icon name="x" size={14} /></button>}
            </div>
            <p className="muted small">{sel ? `Jami ${sel.qty} ta · ${somFull(sel.sum)}` : doc.hourly[peak].sum ? `Eng qizg‘in soat: ${peak}:00–${peak + 1}:00` : ""}</p>
            <Bars
              values={hours.map((h) => (sel ? sel.hours[h] : doc.hourly[h].sum))}
              labels={hours.map((h) => String(h))}
              every={2}
              tip={(i) => {
                const h = hours[i];
                return sel
                  ? <span><b>{h}:00–{h + 1}:00</b> · {sel.hours[h]} ta</span>
                  : <span><b>{h}:00–{h + 1}:00</b> · {somFull(doc.hourly[h].sum)} · {doc.hourly[h].orders} buyurtma</span>;
              }}
            />
          </div>

          <div className="card">
            <div className="card-head"><h3>Taomlar</h3><span className="muted small">bosing — soatbay ko‘rinadi</span></div>
            {doc.items.length > 8 && (
              <label className="search"><Icon name="search" size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Taom qidirish" /></label>
            )}
            <div className="rows">
              {items.slice(0, all || q ? 999 : 10).map((i, n) => (
                <button key={i.name} className={`row ${item === i.name ? "on" : ""}`} onClick={() => { setItem(item === i.name ? null : i.name); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                  <span className="rank">{n + 1}</span>
                  <span className="name">{i.name}</span>
                  <span className="qty">{i.qty} ta</span>
                  <b>{som(i.sum)}</b>
                </button>
              ))}
            </div>
            {!all && !q && items.length > 10 && <button className="btn wide" onClick={() => setAll(true)}>Hammasi ({items.length} ta)</button>}
          </div>

          <div className="card">
            <h3>To‘lov turlari</h3>
            <div className="rows">
              {Object.entries(r.byMethod).sort((a, b) => b[1] - a[1]).map(([m, v]) => (
                <div key={m} className="row"><span className="name">{METHOD[m] ?? m}</span><b>{som(v)}</b></div>
              ))}
              {r.service > 0 && <div className="row"><span className="name">Shundan xizmat haqi</span><b>{som(r.service)}</b></div>}
              {r.discount > 0 && <div className="row"><span className="name">Chegirmalar</span><b>−{som(r.discount)}</b></div>}
              {r.cancelled > 0 && <div className="row"><span className="name">Bekor qilingan buyurtmalar</span><b>{r.cancelled}</b></div>}
            </div>
          </div>
          <p className="muted small c">Kassa yangilagan: {ago(doc.updatedAt)}</p>
        </>
      )}
    </div>
  );
}
