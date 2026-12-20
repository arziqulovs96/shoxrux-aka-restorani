// Ma'lumotlar bazasi (SQLite): har o‘zgarishda faqat o‘zgargan qatorlar yoziladi — buyurtmalar
// ko‘payib ketsa ham kassa sekinlashmaydi. Xotirada faqat ochiq va oxirgi 24 soatdagi buyurtmalar turadi.
import Database from "better-sqlite3";
import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import { applyMenuImages, applyMenuSeed, normalize } from "../src/shared/logic";
import type { CashEntry, Data, Debt, Order } from "../src/shared/types";

const dir = () => app.getPath("userData");
const dbFile = () => path.join(dir(), "kassa.db");
const oldJson = () => path.join(dir(), "kassa-data.json");
const backups = () => path.join(dir(), "zaxira");
const archive = () => path.join(dir(), "arxiv");

const KV_KEYS = ["version", "settings", "staff", "site", "local", "priceOverrides", "stoplist", "counter", "recent", "menuSeed", "menuImages"] as const;
const KEEP_MS = 24 * 3600_000;

let db: Database.Database;
let data: Data;
/** Oxirgi yozilgan holat (o‘zgarganini topish uchun) */
const last = { kv: new Map<string, string>(), orders: new Map<string, string>(), cash: new Map<string, string>(), debts: new Map<string, string>() };
let st: Record<string, Database.Statement>;

function openDb() {
  fs.mkdirSync(dir(), { recursive: true });
  db = new Database(dbFile());
  db.pragma("journal_mode = WAL");
  db.pragma("synchronous = NORMAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, no INTEGER, status TEXT, type TEXT, created_at TEXT, closed_at TEXT, data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS orders_closed ON orders(closed_at);
    CREATE INDEX IF NOT EXISTS orders_created ON orders(created_at);
    CREATE TABLE IF NOT EXISTS cash (id TEXT PRIMARY KEY, at TEXT, data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS cash_at ON cash(at);
    CREATE TABLE IF NOT EXISTS debts (id TEXT PRIMARY KEY, created_at TEXT, paid_at TEXT, data TEXT NOT NULL);
  `);
  st = {
    kvSet: db.prepare("INSERT INTO kv(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"),
    orderSet: db.prepare(`INSERT INTO orders(id, no, status, type, created_at, closed_at, data) VALUES (@id, @no, @status, @type, @createdAt, @closedAt, @data)
      ON CONFLICT(id) DO UPDATE SET no = excluded.no, status = excluded.status, type = excluded.type, created_at = excluded.created_at, closed_at = excluded.closed_at, data = excluded.data`),
    orderDel: db.prepare("DELETE FROM orders WHERE id = ?"),
    cashSet: db.prepare("INSERT INTO cash(id, at, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET at = excluded.at, data = excluded.data"),
    debtSet: db.prepare("INSERT INTO debts(id, created_at, paid_at, data) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET paid_at = excluded.paid_at, data = excluded.data"),
  };
}

const rowsTo = <T>(rows: { data: string }[]) => rows.map((r) => JSON.parse(r.data) as T);

/** Eski kassa-data.json (1.0–1.2) dan bir martalik ko‘chirish */
function migrateJson(): Data | null {
  const files = [oldJson(), oldJson() + ".tmp"].filter((f) => fs.existsSync(f));
  for (const f of files) {
    try {
      const d = normalize(JSON.parse(fs.readFileSync(f, "utf8")));
      if (fs.existsSync(archive())) {
        for (const a of fs.readdirSync(archive()).filter((x) => x.endsWith(".json"))) {
          try { d.orders.push(...(JSON.parse(fs.readFileSync(path.join(archive(), a), "utf8")) as Order[])); } catch { /* o‘tkazib yuboramiz */ }
        }
      }
      return d;
    } catch {
      /* buzilgan — keyingisi */
    }
  }
  return null;
}

function orderRow(o: Order, v = JSON.stringify(o)) {
  return { id: o.id, no: o.no, status: o.status, type: o.type, createdAt: o.createdAt, closedAt: o.closedAt, data: v };
}

/** Boshqa restoran uchun boshlang‘ich sozlamalar: bo‘sh menyu, o‘z nomi, Do‘stlik'ga oid narsalarsiz */
function genericDefaults(d: Data) {
  d.menuSeed = 99; // Do‘stlik menyusi hech qachon qo‘yilmaydi
  d.menuImages = 99;
  d.settings.restaurantName = "Restoran";
  d.settings.receiptFooter = "XARIDINGIZ UCHUN RAHMAT!";
  d.settings.receiptNote = "";
  d.settings.apiUrl = "";
  d.settings.siteSync = false;
  d.settings.startBackground = "grad:#141e30,#243b55";
  d.settings.receipt = { ...d.settings.receipt, qrTelegram: { on: false, url: "", text: "Telegram" }, qrInstagram: { on: false, url: "", text: "Instagram" } };
}

export function load(brand: "dostlik" | "generic" = "dostlik"): Data {
  openDb();
  const hasData = (db.prepare("SELECT COUNT(*) c FROM kv").get() as { c: number }).c > 0;
  if (!hasData) {
    const old = brand === "generic" ? null : migrateJson();
    const d = old ?? normalize(null);
    if (brand === "generic") genericDefaults(d);
    applyMenuSeed(d);
    applyMenuImages(d);
    db.transaction(() => {
      for (const k of KV_KEYS) st.kvSet.run(k, JSON.stringify(d[k as keyof Data] ?? null));
      for (const o of d.orders) st.orderSet.run(orderRow(o));
      for (const c of d.cash) st.cashSet.run(c.id, c.at, JSON.stringify(c));
      for (const x of d.debts) st.debtSet.run(x.id, x.createdAt, x.paidAt, JSON.stringify(x));
    })();
    if (old) {
      try { fs.renameSync(oldJson(), oldJson() + ".kochirildi"); } catch { /* qoladi */ }
    }
  }
  const kv = Object.fromEntries((db.prepare("SELECT key, value FROM kv").all() as { key: string; value: string }[]).map((r) => [r.key, JSON.parse(r.value)]));
  data = normalize({
    ...kv,
    orders: rowsTo<Order>(db.prepare("SELECT data FROM orders WHERE status = 'open' OR closed_at >= ?").all(new Date(Date.now() - KEEP_MS).toISOString()) as { data: string }[]),
    cash: rowsTo<CashEntry>(db.prepare("SELECT data FROM cash ORDER BY at").all() as { data: string }[]),
    debts: rowsTo<Debt>(db.prepare("SELECT data FROM debts ORDER BY created_at").all() as { data: string }[]),
  } as Partial<Data>);
  remember();
  if (applyMenuSeed(data)) clearTables();
  applyMenuImages(data);
  save();
  backup();
  setInterval(() => { prune(); backup(); }, 30 * 60_000);
  return data;
}

function clearTables() {
  db.exec("DELETE FROM orders; DELETE FROM cash; DELETE FROM debts;");
  last.orders.clear(); last.cash.clear(); last.debts.clear();
}

function remember() {
  for (const k of KV_KEYS) last.kv.set(k, JSON.stringify(data[k as keyof Data] ?? null));
  last.orders = new Map(data.orders.map((o) => [o.id, JSON.stringify(o)]));
  last.cash = new Map(data.cash.map((c) => [c.id, JSON.stringify(c)]));
  last.debts = new Map(data.debts.map((x) => [x.id, JSON.stringify(x)]));
}

export const get = () => data;

/** O‘zgarishdan keyin: faqat o‘zgargan qatorlar bazaga yoziladi */
export function save() {
  db.transaction(() => {
    for (const k of KV_KEYS) {
      const v = JSON.stringify(data[k as keyof Data] ?? null);
      if (last.kv.get(k) !== v) { st.kvSet.run(k, v); last.kv.set(k, v); }
    }
    const seen = new Set<string>();
    for (const o of data.orders) {
      seen.add(o.id);
      const v = JSON.stringify(o);
      if (last.orders.get(o.id) !== v) { st.orderSet.run(orderRow(o, v)); last.orders.set(o.id, v); }
    }
    // xotiradan yo‘qolgan ochiq buyurtma — butunlay o‘chirilgan (bo‘sh stol yoki birlashtirilgan)
    for (const [id, v] of last.orders) {
      if (seen.has(id)) continue;
      if ((JSON.parse(v) as Order).status === "open") st.orderDel.run(id);
      last.orders.delete(id);
    }
    for (const c of data.cash) {
      const v = JSON.stringify(c);
      if (last.cash.get(c.id) !== v) { st.cashSet.run(c.id, c.at, v); last.cash.set(c.id, v); }
    }
    for (const x of data.debts) {
      const v = JSON.stringify(x);
      if (last.debts.get(x.id) !== v) { st.debtSet.run(x.id, x.createdAt, x.paidAt, v); last.debts.set(x.id, v); }
    }
  })();
}

/** "Kassani tozalash" — bazadagi buyurtma, kassa va qarzlar ham o‘chadi */
export function clearAll() {
  clearTables();
  save();
}

export const writeNow = () => { try { save(); } catch { /* yopilishda */ } };

/** 24 soatdan eski yopilgan buyurtmalar xotiradan chiqariladi (bazada qoladi) */
export function prune(now = Date.now()) {
  const limit = now - KEEP_MS;
  const keep = data.orders.filter((o) => o.status === "open" || !o.closedAt || new Date(o.closedAt).getTime() >= limit);
  if (keep.length === data.orders.length) return;
  const keepIds = new Set(keep.map((o) => o.id));
  for (const o of data.orders) if (!keepIds.has(o.id)) last.orders.delete(o.id);
  data.orders = keep;
}

/** Hisobot uchun: oraliqdagi buyurtmalar bazadan (xotiradagi yangilari ustun) */
export function ordersBetween(from: string, to: string): Order[] {
  save();
  const rows = db.prepare(
    "SELECT data FROM orders WHERE status = 'open' OR (closed_at >= ? AND closed_at < ?) OR (created_at >= ? AND created_at < ?)",
  ).all(from, to, from, to) as { data: string }[];
  const mem = new Map(data.orders.map((o) => [o.id, o]));
  return rowsTo<Order>(rows).map((o) => mem.get(o.id) ?? o);
}

export function history(q: { status?: string; text?: string; limit?: number }): Order[] {
  save();
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.status && q.status !== "all") { where.push("status = ?"); args.push(q.status); }
  const t = (q.text ?? "").trim();
  if (t) {
    if (/^\d+$/.test(t)) { where.push("(no = ? OR data LIKE ?)"); args.push(Number(t), `%${t}%`); }
    else { where.push("data LIKE ?"); args.push(`%${t}%`); }
  }
  const rows = db.prepare(`SELECT data FROM orders ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC LIMIT ?`)
    .all(...args, q.limit ?? 300) as { data: string }[];
  return rowsTo<Order>(rows);
}

export function stats() {
  const c = (sql: string) => (db.prepare(sql).get() as { c: number }).c;
  let size = 0;
  for (const f of [dbFile(), dbFile() + "-wal"]) { try { size += fs.statSync(f).size; } catch { /* yo‘q */ } }
  return { orders: c("SELECT COUNT(*) c FROM orders"), open: c("SELECT COUNT(*) c FROM orders WHERE status = 'open'"), dbBytes: size, inMemory: data.orders.length };
}

/** Kuniga bir marta zaxira nusxa (oxirgi 30 kun) */
function backup() {
  const day = new Date().toISOString().slice(0, 10);
  const target = path.join(backups(), `kassa-${day}.db`);
  if (fs.existsSync(target)) return;
  fs.mkdirSync(backups(), { recursive: true });
  db.backup(target).then(() => {
    const all = fs.readdirSync(backups()).filter((f) => f.startsWith("kassa-")).sort();
    for (const f of all.slice(0, Math.max(0, all.length - 30))) fs.rmSync(path.join(backups(), f), { force: true });
  }).catch(() => { /* zaxira ixtiyoriy */ });
}

export function close() {
  try { save(); db.close(); } catch { /* */ }
}

export const paths = { dir, dbFile, backups };
