// Kassa ↔ egasi ilovasi: savdoni saytga yuborish va ilovadan kelgan menyu o‘zgarishlarini qo‘llash.
// Login — saytning admin akkaunti (Firebase). Parol saqlanmaydi, faqat shifrlangan "refresh token".
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { app, nativeImage, net, safeStorage } from "electron";
import { dayDoc, dayKey, liveDoc, menuDoc, applyCmd, type CmdRecord, type SyncRequest, type SyncResponse } from "../src/shared/owner";
import type { Data, Order } from "../src/shared/types";

// Firebase veb kaliti ochiq (saytning o‘zida ham bor) — maxfiy emas. Avval saytdan olinadi.
const FALLBACK_KEY = "AIzaSyBgiLCtA_3G54xywcr94hf6meJksdkQ6r8";
let apiKeyCache = "";
async function apiKey() {
  if (apiKeyCache) return apiKeyCache;
  try {
    const r = await net.fetch(`${deps.apiUrl().replace(/\/+$/, "")}/public/app-config`);
    const j = (await r.json()) as { firebaseApiKey?: string };
    if (r.ok && j.firebaseApiKey) apiKeyCache = j.firebaseApiKey;
  } catch { /* internet yo‘q */ }
  return apiKeyCache || FALLBACK_KEY;
}
const errText = (e: unknown) => (typeof e === "string" ? e : (e as { message?: string } | undefined)?.message);
const AUTH_URL = process.env.KASSA_AUTH_URL ?? "https://identitytoolkit.googleapis.com/v1";
const TOKEN_URL = process.env.KASSA_TOKEN_URL ?? "https://securetoken.googleapis.com/v1";
const BACKFILL_DAYS = 60;

export interface CloudDeps {
  get(): Data;
  mutate<T>(fn: (d: Data) => T): T;
  ordersBetween(from: string, to: string): Order[];
  imagesDir(): string;
  apiUrl(): string;
}

export interface CloudStatus {
  connected: boolean;
  email: string;
  lastSync: string | null;
  error: string | null;
  syncing: boolean;
  applied: number;
}

interface Saved { email: string; token: string; enc: boolean; backfilled: string | null }

let deps: CloudDeps;
let saved: Saved | null = null;
let idToken: { v: string; exp: number } | null = null;
let menuHash = "";
let pendingAcks: { id: string; ok: boolean; error?: string }[] = [];
const status: CloudStatus = { connected: false, email: "", lastSync: null, error: null, syncing: false, applied: 0 };
let onChange: (s: CloudStatus) => void = () => {};
let timer: NodeJS.Timeout | null = null;
let poke: NodeJS.Timeout | null = null;

const file = () => path.join(app.getPath("userData"), "bulut.json");

function persist() {
  if (!saved) { try { fs.unlinkSync(file()); } catch { /* yo‘q */ } return; }
  fs.writeFileSync(file(), JSON.stringify(saved));
}
function seal(t: string): { token: string; enc: boolean } {
  if (safeStorage.isEncryptionAvailable()) return { token: safeStorage.encryptString(t).toString("base64"), enc: true };
  return { token: Buffer.from(t).toString("base64"), enc: false };
}
function unseal(s: Saved) {
  const b = Buffer.from(s.token, "base64");
  return s.enc ? safeStorage.decryptString(b) : b.toString("utf8");
}
function emit() { onChange({ ...status }); }

const FB_ERR: Record<string, string> = {
  INVALID_LOGIN_CREDENTIALS: "Email yoki parol noto‘g‘ri",
  INVALID_PASSWORD: "Parol noto‘g‘ri",
  EMAIL_NOT_FOUND: "Bunday email topilmadi",
  USER_DISABLED: "Akkaunt o‘chirilgan",
  TOO_MANY_ATTEMPTS_TRY_LATER: "Ko‘p urinish — birozdan keyin qayta urinib ko‘ring",
  TOKEN_EXPIRED: "Login muddati tugagan — qayta kiring",
  INVALID_REFRESH_TOKEN: "Login muddati tugagan — qayta kiring",
};
const fbMsg = (j: { error?: { message?: string } }) => {
  const m = j?.error?.message ?? "";
  return FB_ERR[m.split(" ")[0]] ?? (m || "Kirishda xato");
};
const netMsg = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  return /net::|fetch failed|ENOTFOUND|ECONN|ETIMEDOUT/i.test(m) ? "Internet yo‘q — keyinroq o‘zi yuboradi" : m;
};

async function post(url: string, body: unknown, form = false) {
  const r = await net.fetch(url, {
    method: "POST",
    headers: { "content-type": form ? "application/x-www-form-urlencoded" : "application/json" },
    body: form ? new URLSearchParams(body as Record<string, string>).toString() : JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, j };
}

async function token(): Promise<string> {
  if (idToken && idToken.exp > Date.now() + 60_000) return idToken.v;
  if (!saved) throw new Error("Ulanmagan");
  const { ok, j } = await post(`${TOKEN_URL}/token?key=${await apiKey()}`, { grant_type: "refresh_token", refresh_token: unseal(saved) }, true);
  if (!ok) {
    const msg = fbMsg(j);
    if (/muddati|o‘chirilgan|topilmadi/.test(msg)) { status.connected = false; }
    throw new Error(msg);
  }
  idToken = { v: j.id_token, exp: Date.now() + Number(j.expires_in ?? 3600) * 1000 };
  if (j.refresh_token && j.refresh_token !== unseal(saved)) { saved = { ...saved, ...seal(j.refresh_token) }; persist(); }
  return idToken.v;
}

export async function login(email: string, password: string) {
  email = email.trim();
  if (!email || !password) throw new Error("Email va parolni kiriting");
  let res: { ok: boolean; j: { idToken?: string; refreshToken?: string; expiresIn?: string; error?: { message?: string } } };
  try {
    res = await post(`${AUTH_URL}/accounts:signInWithPassword?key=${await apiKey()}`, { email, password, returnSecureToken: true });
  } catch (e) {
    throw new Error(netMsg(e));
  }
  if (!res.ok || !res.j.refreshToken) throw new Error(fbMsg(res.j));
  saved = { email, ...seal(res.j.refreshToken), backfilled: null };
  idToken = { v: res.j.idToken!, exp: Date.now() + Number(res.j.expiresIn ?? 3600) * 1000 };
  persist();
  Object.assign(status, { connected: true, email, error: null });
  menuHash = "";
  emit();
  // birinchi yuborish — server haqiqatan qabul qilishini tekshiradi
  await syncNow();
  if (status.error) throw new Error(status.error);
}

export function logout() {
  saved = null;
  idToken = null;
  persist();
  Object.assign(status, { connected: false, email: "", lastSync: null, error: null });
  emit();
}

export function getStatus() { return { ...status }; }

/** Rasm fayllaridan kichik ko‘rinish (ilovada ko‘rsatish uchun) */
const thumbCache = new Map<string, string>();
function thumbs(d: Data) {
  const out: Record<string, string> = {};
  let total = 0;
  for (const p of d.local.products) {
    if (!p.image?.startsWith("kassa-img://")) continue;
    let t = thumbCache.get(p.image);
    if (t === undefined) {
      const f = path.join(deps.imagesDir(), path.basename(p.image));
      const img = nativeImage.createFromPath(f);
      t = img.isEmpty() ? "" : "data:image/jpeg;base64," + img.resize({ width: 200 }).toJPEG(70).toString("base64");
      thumbCache.set(p.image, t);
    }
    if (t && total + t.length < 700_000) { out[p.image] = t; total += t.length; }
  }
  return out;
}

function savePhoto(dataUrl: string) {
  const m = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error("Rasm noto‘g‘ri");
  const buf = Buffer.from(m[2], "base64");
  fs.mkdirSync(deps.imagesDir(), { recursive: true });
  const name = crypto.createHash("sha1").update(buf).digest("hex").slice(0, 16) + "." + (m[1] === "jpg" ? "jpeg" : m[1]).replace("jpeg", "jpg");
  fs.writeFileSync(path.join(deps.imagesDir(), name), buf);
  return `kassa-img://r/${name}`;
}

function dayDocFor(key: string, d: Data) {
  const from = new Date(`${key}T00:00:00`);
  const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
  // 1 kun oldin/keyin — boshqa kunda ochilib shu kuni to‘langan cheklar ham kirsin
  const orders = deps.ordersBetween(new Date(from.getTime() - 86400_000).toISOString(), new Date(to.getTime() + 86400_000).toISOString());
  return dayDoc({ orders, cash: d.cash, debts: d.debts }, key);
}

export async function syncNow() {
  if (!saved || status.syncing) return;
  status.syncing = true;
  emit();
  try {
    const d = deps.get();
    const today = dayKey(new Date());
    const keys = [today, dayKey(new Date(Date.now() - 86400_000))];
    // Eski kunlar asta-sekin (har safar 5 kun) yuboriladi — ilovada o‘tgan oylar ham ko‘rinsin
    let back = saved.backfilled ? new Date(`${saved.backfilled}T12:00:00`) : new Date(Date.now() - 86400_000);
    const limit = Date.now() - BACKFILL_DAYS * 86400_000;
    const older: string[] = [];
    while (older.length < 5 && back.getTime() > limit) {
      back = new Date(back.getTime() - 86400_000);
      older.push(dayKey(back));
    }
    const days = [...keys, ...older].map((k) => dayDocFor(k, d));
    const md = menuDoc(d, thumbs(d));
    const h = crypto.createHash("sha1").update(JSON.stringify({ ...md, updatedAt: "" })).digest("hex");
    const body: SyncRequest = { days, live: liveDoc(d, app.getVersion()), menu: h === menuHash ? null : md, acks: pendingAcks };
    const r = await net.fetch(`${deps.apiUrl().replace(/\/+$/, "")}/kassa/sync`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` },
      body: JSON.stringify(body),
    });
    const j = (await r.json().catch(() => ({}))) as SyncResponse & { error?: unknown };
    if (!r.ok) {
      if (r.status === 403) throw new Error("Bu akkauntda admin huquqi yo‘q");
      throw new Error(r.status === 404 ? "Saytda kassa API hali o‘rnatilmagan" : errText(j.error) ?? `Server xatosi ${r.status}`);
    }
    pendingAcks = [];
    menuHash = h;
    if (older.length) { saved.backfilled = older[older.length - 1]; persist(); }
    if (j.commands?.length) applyCommands(j.commands);
    Object.assign(status, { connected: true, lastSync: new Date().toISOString(), error: null });
  } catch (e) {
    status.error = netMsg(e);
  } finally {
    status.syncing = false;
    emit();
  }
  // buyruq qo‘llangan bo‘lsa — tasdiqni darhol yuborish
  if (pendingAcks.length && !status.error) setTimeout(() => void syncNow(), 1500);
}

function applyCommands(list: CmdRecord[]) {
  for (const c of list) {
    try {
      const cmd = structuredClone(c);
      if (cmd.type === "product.save" && cmd.payload.photo) cmd.payload.photo = savePhoto(cmd.payload.photo);
      deps.mutate((d) => applyCmd(d, cmd));
      pendingAcks.push({ id: c.id, ok: true });
      status.applied++;
    } catch (e) {
      pendingAcks.push({ id: c.id, ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  }
}

/** Sotuvdan keyin tezroq yuborish (20 soniyada bir martadan ko‘p emas) */
export function soon() {
  if (!saved || poke) return;
  poke = setTimeout(() => { poke = null; void syncNow(); }, 20_000);
}

export function init(d: CloudDeps, changed: (s: CloudStatus) => void) {
  deps = d;
  onChange = changed;
  try {
    saved = JSON.parse(fs.readFileSync(file(), "utf8"));
    if (saved) Object.assign(status, { connected: true, email: saved.email });
  } catch { saved = null; }
  if (timer) clearInterval(timer);
  timer = setInterval(() => void syncNow(), 2 * 60_000);
  if (saved) setTimeout(() => void syncNow(), 5000);
}
