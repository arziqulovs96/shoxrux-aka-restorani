// Egasi ilovasi serveri yadrosi — saqlash va kirish tekshiruvi tashqaridan beriladi.
// Saytda (Netlify, Firebase Admin) ham, sinov serverida ham aynan shu kod ishlaydi.
import type { Cmd, CmdRecord, DayDoc, LiveDoc, MenuDoc, SyncRequest, SyncResponse } from "../src/shared/owner";

export interface Storage {
  putDays(docs: DayDoc[]): Promise<void>;
  getDays(from: string, to: string): Promise<DayDoc[]>;
  putLive(doc: LiveDoc): Promise<void>;
  getLive(): Promise<LiveDoc | null>;
  putMenu(doc: MenuDoc): Promise<void>;
  getMenu(): Promise<MenuDoc | null>;
  addCmd(rec: CmdRecord): Promise<void>;
  listCmds(opts: { status?: CmdRecord["status"]; limit: number }): Promise<CmdRecord[]>;
  updateCmd(id: string, patch: Partial<CmdRecord>): Promise<void>;
}

export interface User { uid: string; email: string; name: string }
export interface Deps {
  storage: Storage;
  /** Firebase ID token → admin foydalanuvchi (admin bo‘lmasa null) */
  verify(token: string): Promise<User | null>;
  now?: () => Date;
}

export interface Res { status: number; body: unknown }
const ok = (body: unknown): Res => ({ status: 200, body });
const err = (status: number, error: string): Res => ({ status, body: { error } });

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PHOTO_MAX = 450_000; // ~330 KB rasm (base64)

function checkCmd(c: unknown): Cmd | string {
  if (!c || typeof c !== "object") return "Buyruq yo‘q";
  const x = c as { type?: string; payload?: Record<string, unknown> };
  const p = x.payload ?? {};
  const str = (v: unknown, max = 120) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
  switch (x.type) {
    case "product.save":
      if (!str(p.name) || typeof p.price !== "number" || !(p.price > 0) || p.price > 100_000_000 || !str(p.categoryId, 80)) return "Taom ma'lumoti noto‘g‘ri";
      if (p.photo !== undefined && (typeof p.photo !== "string" || !p.photo.startsWith("data:image/") || p.photo.length > PHOTO_MAX)) return "Rasm juda katta yoki noto‘g‘ri";
      return { type: x.type, payload: { id: p.id ? String(p.id) : undefined, categoryId: String(p.categoryId), name: String(p.name).trim(), price: Math.round(p.price), unit: typeof p.unit === "string" ? p.unit.slice(0, 20) : undefined, photo: p.photo as string | undefined } };
    case "product.delete":
    case "category.delete":
      if (!str(p.id, 80)) return "ID yo‘q";
      return { type: x.type, payload: { id: String(p.id) } } as Cmd;
    case "product.stop":
      if (!str(p.id, 80) || typeof p.stopped !== "boolean") return "Noto‘g‘ri";
      return { type: x.type, payload: { id: String(p.id), stopped: p.stopped } };
    case "category.save":
      if (!str(p.name) || !["none", "shashlik", "kitchen"].includes(String(p.print))) return "Bo‘lim ma'lumoti noto‘g‘ri";
      return { type: x.type, payload: { id: p.id ? String(p.id) : undefined, name: String(p.name).trim(), print: p.print as "none" | "shashlik" | "kitchen" } };
    default:
      return "Noma'lum buyruq";
  }
}

const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** path — "/kassa/sync", "/owner/days" va h.k. (api prefiksisiz) */
export async function handle(method: string, path: string, query: URLSearchParams, auth: string | null, body: unknown, deps: Deps): Promise<Res> {
  const now = deps.now ?? (() => new Date());
  const token = auth?.startsWith("Bearer ") ? auth.slice(7) : "";
  const user = token ? await deps.verify(token).catch(() => null) : null;
  if (!user) return err(401, "Kirish kerak (admin login)");
  const s = deps.storage;

  if (method === "POST" && path === "/kassa/sync") {
    const b = body as SyncRequest;
    if (!b || !Array.isArray(b.days) || !b.live) return err(400, "Noto‘g‘ri so‘rov");
    const days = b.days.filter((d) => d && DAY.test(d.day)).slice(0, 7);
    if (days.length) await s.putDays(days);
    await s.putLive({ ...b.live, updatedAt: now().toISOString() });
    if (b.menu) await s.putMenu(b.menu);
    for (const a of (b.acks ?? []).slice(0, 100)) {
      await s.updateCmd(String(a.id), { status: a.ok ? "done" : "error", error: a.ok ? undefined : String(a.error ?? "").slice(0, 200), doneAt: now().toISOString() });
    }
    const commands = (await s.listCmds({ status: "new", limit: 50 })).sort((x, y) => x.at.localeCompare(y.at));
    return ok({ commands } satisfies SyncResponse);
  }

  if (method === "GET" && path === "/owner/days") {
    const from = query.get("from") ?? "", to = query.get("to") ?? "";
    if (!DAY.test(from) || !DAY.test(to) || from > to) return err(400, "Sana noto‘g‘ri");
    const days = await s.getDays(from, to);
    return ok({ days: days.sort((a, b) => a.day.localeCompare(b.day)) });
  }
  if (method === "GET" && path === "/owner/live") return ok({ live: await s.getLive() });
  if (method === "GET" && path === "/owner/menu") return ok({ menu: await s.getMenu() });
  if (method === "GET" && path === "/owner/cmds") return ok({ commands: await s.listCmds({ limit: 30 }) });
  if (method === "POST" && path === "/owner/cmd") {
    const c = checkCmd((body as { cmd?: unknown })?.cmd);
    if (typeof c === "string") return err(400, c);
    const rec = { ...c, id: rid(), at: now().toISOString(), by: user.name || user.email, status: "new" } as CmdRecord;
    await s.addCmd(rec);
    const { payload, ...rest } = rec;
    return ok({ command: { ...rest, payload: { ...payload, photo: undefined } } });
  }
  return err(404, "Topilmadi");
}

/** Sinov va mahalliy ishlatish uchun xotiradagi saqlash */
export function memoryStorage(): Storage & { cmds: CmdRecord[] } {
  const days = new Map<string, DayDoc>();
  let live: LiveDoc | null = null, menu: MenuDoc | null = null;
  const cmds: CmdRecord[] = [];
  return {
    cmds,
    async putDays(docs) { for (const d of docs) days.set(d.day, d); },
    async getDays(from, to) { return [...days.values()].filter((d) => d.day >= from && d.day <= to); },
    async putLive(d) { live = d; },
    async getLive() { return live; },
    async putMenu(m) { menu = m; },
    async getMenu() { return menu; },
    async addCmd(r) { cmds.push(r); },
    async listCmds({ status, limit }) { return cmds.filter((c) => !status || c.status === status).slice(-limit).reverse(); },
    async updateCmd(id, patch) { const c = cmds.find((x) => x.id === id); if (c) Object.assign(c, patch); },
  };
}
