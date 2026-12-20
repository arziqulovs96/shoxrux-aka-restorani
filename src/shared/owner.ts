// Kassa ↔ egasi ilovasi o‘rtasidagi umumiy ma'lumot tuzilishi (kassa, server va ilova bir xil kodni ishlatadi)
import { checkTotals, KassaError, menu, report, uid, type Report } from "./logic";
import type { Category, Data, Order } from "./types";

/** Mahalliy sana kaliti: "2026-12-01" */
export const dayKey = (t: Date | string) => {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
export const dayStart = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export interface HourCell { sum: number; orders: number }
export interface ItemRow { name: string; qty: number; sum: number; hours: number[] }

/** Bir kunlik hisobot — kassa yuboradi, ilova ko‘rsatadi */
export interface DayDoc {
  day: string;
  updatedAt: string;
  report: Report;
  hourly: HourCell[]; // 24 ta: soat bo‘yicha tushum
  items: ItemRow[]; // har bir taom soatbay (dona)
}

export interface LiveDoc {
  updatedAt: string;
  openOrders: number;
  openSum: number;
  tables: { where: string; sum: number; since: string; waiter: string }[];
  version: string;
}

export interface MenuDoc {
  updatedAt: string;
  categories: { id: string; name: string; print: NonNullable<Category["print"]> }[];
  products: { id: string; categoryId: string; name: string; price: number; image: string | null; thumb?: string; stopped: boolean; unit: string }[];
}

export type Cmd =
  | { type: "product.save"; payload: { id?: string; categoryId: string; name: string; price: number; unit?: string; photo?: string } }
  | { type: "product.delete"; payload: { id: string } }
  | { type: "product.stop"; payload: { id: string; stopped: boolean } }
  | { type: "category.save"; payload: { id?: string; name: string; print: "none" | "shashlik" | "kitchen" } }
  | { type: "category.delete"; payload: { id: string } };

export type CmdRecord = Cmd & { id: string; at: string; by: string; status: "new" | "done" | "error"; error?: string; doneAt?: string };

export interface SyncRequest { days: DayDoc[]; live: LiveDoc; menu: MenuDoc | null; acks: { id: string; ok: boolean; error?: string }[] }
export interface SyncResponse { commands: CmdRecord[] }

const lineSum = (qty: number, price: number) => qty * price;

/** Kassadagi buyurtmalardan bir kunlik hujjat */
export function dayDoc(d: Pick<Data, "orders" | "cash" | "debts">, key: string): DayDoc {
  const from = dayStart(key);
  const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
  const r = report(d, from, to);
  const hourly: HourCell[] = Array.from({ length: 24 }, () => ({ sum: 0, orders: 0 }));
  const items = new Map<string, ItemRow>();
  for (const o of d.orders) {
    let counted = false;
    for (const c of o.checks) {
      if (!c.paid || !c.paidAt) continue;
      const t = new Date(c.paidAt);
      if (t < from || t >= to) continue;
      const h = t.getHours();
      hourly[h].sum += c.total;
      if (!counted) { hourly[h].orders++; counted = true; }
      for (const l of c.lines) {
        const k = l.productId + l.name;
        const it = items.get(k) ?? { name: l.name, qty: 0, sum: 0, hours: Array(24).fill(0) };
        it.qty += l.qty;
        it.sum += lineSum(l.qty, l.price);
        it.hours[h] += l.qty;
        items.set(k, it);
      }
    }
  }
  return { day: key, updatedAt: new Date().toISOString(), report: r, hourly, items: [...items.values()].sort((a, b) => b.sum - a.sum) };
}

export function liveDoc(d: Pick<Data, "orders" | "settings">, version: string): LiveDoc {
  const open = d.orders.filter((o) => o.status === "open");
  // kassadagidek: xizmat haqi va chegirma bilan
  const sum = (o: Order) => o.checks.filter((c) => !c.paid).reduce((s, c) => s + checkTotals(o, c).total, 0);
  const where = (o: Order) => o.type === "zal" ? `${d.settings.halls.find((h) => h.id === o.hallId)?.name ?? ""} · ${o.table}` : o.type === "olib" ? "Olib ketish" : "Yetkazish";
  return {
    updatedAt: new Date().toISOString(),
    openOrders: open.length,
    openSum: open.reduce((s, o) => s + sum(o), 0),
    tables: open.map((o) => ({ where: where(o), sum: sum(o), since: o.createdAt, waiter: o.waiterName })),
    version,
  };
}

export function menuDoc(d: Pick<Data, "site" | "local" | "priceOverrides" | "stoplist">, thumbs: Record<string, string> = {}): MenuDoc {
  const m = menu(d);
  return {
    updatedAt: new Date().toISOString(),
    categories: m.categories.map((c) => ({ id: c.id, name: c.name, print: c.print ?? "none" })),
    products: m.products.map((p) => ({
      id: p.id, categoryId: p.categoryId, name: p.name, price: p.price, image: p.image, stopped: d.stoplist.includes(p.id), unit: p.unit,
      ...(p.image && thumbs[p.image] ? { thumb: thumbs[p.image] } : {}),
    })),
  };
}

/** Ilovadan kelgan buyruqni kassa ma'lumotiga qo‘llaydi (photo — oldindan saqlangan rasm manzili bilan almashtiriladi) */
export function applyCmd(d: Data, c: Cmd) {
  const m = menu(d);
  switch (c.type) {
    case "product.save": {
      const p = c.payload;
      if (!p.name?.trim()) throw new KassaError("Nomi bo‘sh");
      if (!(p.price > 0)) throw new KassaError("Narx noto‘g‘ri");
      if (!m.categories.some((x) => x.id === p.categoryId)) throw new KassaError("Bo‘lim topilmadi");
      const ex = p.id ? d.local.products.find((x) => x.id === p.id) : undefined;
      if (p.id && !ex) {
        // saytdan kelgan taom — faqat narxini o‘zgartirish mumkin
        if (!d.site.products.some((x) => x.id === p.id)) throw new KassaError("Taom topilmadi (o‘chirilgan bo‘lishi mumkin)");
        d.priceOverrides[p.id] = Math.round(p.price);
        return;
      }
      const v = { categoryId: p.categoryId, name: p.name.trim(), price: Math.round(p.price), unit: p.unit ?? ex?.unit ?? "" };
      if (ex) {
        Object.assign(ex, v);
        if (p.photo) ex.image = p.photo;
        delete d.priceOverrides[ex.id];
      } else {
        d.local.products.push({ id: "loc-" + uid(), ...v, image: p.photo ?? null, sortOrder: d.local.products.length, source: "local" });
      }
      return;
    }
    case "product.delete": {
      const before = d.local.products.length;
      d.local.products = d.local.products.filter((x) => x.id !== c.payload.id);
      if (d.local.products.length === before) throw new KassaError("Taom topilmadi");
      d.stoplist = d.stoplist.filter((x) => x !== c.payload.id);
      return;
    }
    case "product.stop": {
      if (!m.products.some((x) => x.id === c.payload.id)) throw new KassaError("Taom topilmadi");
      const on = d.stoplist.includes(c.payload.id);
      if (c.payload.stopped && !on) d.stoplist.push(c.payload.id);
      if (!c.payload.stopped && on) d.stoplist = d.stoplist.filter((x) => x !== c.payload.id);
      return;
    }
    case "category.save": {
      const p = c.payload;
      if (!p.name?.trim()) throw new KassaError("Bo‘lim nomi bo‘sh");
      const ex = p.id ? d.local.categories.find((x) => x.id === p.id) : undefined;
      if (p.id && !ex) throw new KassaError("Bo‘lim topilmadi");
      if (ex) { ex.name = p.name.trim(); ex.print = p.print; return; }
      d.local.categories.push({ id: "loc-" + uid(), name: p.name.trim(), sortOrder: 1000 + d.local.categories.length, source: "local", print: p.print });
      return;
    }
    case "category.delete": {
      const before = d.local.categories.length;
      d.local.categories = d.local.categories.filter((x) => x.id !== c.payload.id);
      if (d.local.categories.length === before) throw new KassaError("Bo‘lim topilmadi");
      d.local.products = d.local.products.filter((x) => x.categoryId !== c.payload.id);
      return;
    }
    default:
      throw new KassaError("Noma'lum buyruq");
  }
}

/** Bir necha kunlik hisobotlarni bittaga qo‘shadi (ilovada davr hisoboti uchun) */
export function mergeDays(days: DayDoc[]): { report: Report; hourly: HourCell[]; items: ItemRow[] } {
  const r: Report = {
    from: days[0]?.report.from ?? "", to: days[days.length - 1]?.report.to ?? "", revenue: 0, orders: 0, checks: 0, avgCheck: 0,
    service: 0, discount: 0, cancelled: 0, byMethod: {}, byWaiter: [], byCashier: [], byType: {}, products: [], cashIn: 0,
    cashOut: 0, cashInDrawer: 0, debtNew: 0, debtPaid: {}, transactions: [],
  };
  const add = (a: Record<string, number>, b: Record<string, number>) => { for (const [k, v] of Object.entries(b)) a[k] = (a[k] ?? 0) + v; };
  const W = new Map<string, Report["byWaiter"][number]>();
  const C = new Map<string, Report["byCashier"][number]>();
  const P = new Map<string, Report["products"][number]>();
  const hourly: HourCell[] = Array.from({ length: 24 }, () => ({ sum: 0, orders: 0 }));
  const I = new Map<string, ItemRow>();
  for (const { report: x, hourly: h, items } of days) {
    for (const k of ["revenue", "orders", "checks", "service", "discount", "cancelled", "cashIn", "cashOut", "cashInDrawer", "debtNew"] as const) r[k] += x[k];
    add(r.byMethod, x.byMethod);
    add(r.debtPaid, x.debtPaid);
    for (const [t, v] of Object.entries(x.byType)) { const e = r.byType[t] ?? { count: 0, sum: 0 }; e.count += v.count; e.sum += v.sum; r.byType[t] = e; }
    for (const w of x.byWaiter) { const e = W.get(w.name) ?? { name: w.name, orders: 0, sum: 0 }; e.orders += w.orders; e.sum += w.sum; W.set(w.name, e); }
    for (const c of x.byCashier) { const e = C.get(c.name) ?? { name: c.name, checks: 0, sum: 0, byMethod: {} }; e.checks += c.checks; e.sum += c.sum; add(e.byMethod, c.byMethod); C.set(c.name, e); }
    for (const p of x.products) { const e = P.get(p.name) ?? { name: p.name, qty: 0, sum: 0 }; e.qty += p.qty; e.sum += p.sum; P.set(p.name, e); }
    r.transactions.push(...x.transactions);
    h.forEach((c, i) => { hourly[i].sum += c.sum; hourly[i].orders += c.orders; });
    for (const it of items) {
      const e = I.get(it.name) ?? { name: it.name, qty: 0, sum: 0, hours: Array(24).fill(0) };
      e.qty += it.qty; e.sum += it.sum; it.hours.forEach((q, i) => (e.hours[i] += q));
      I.set(it.name, e);
    }
  }
  r.avgCheck = r.checks ? Math.round(r.revenue / r.checks) : 0;
  r.byWaiter = [...W.values()].sort((a, b) => b.sum - a.sum);
  r.byCashier = [...C.values()].sort((a, b) => b.sum - a.sum);
  r.products = [...P.values()].sort((a, b) => b.sum - a.sum);
  r.transactions.sort((a, b) => b.at.localeCompare(a.at));
  return { report: r, hourly, items: [...I.values()].sort((a, b) => b.sum - a.sum) };
}
