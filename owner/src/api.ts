// Server bilan aloqa: Firebase login (saytning admin akkaunti) + /api/owner/*
import type { CmdRecord, Cmd, DayDoc, LiveDoc, MenuDoc } from "../../src/shared/owner";

const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const AUTH = local ? `${location.origin}/identity/v1` : "https://identitytoolkit.googleapis.com/v1";
const TOKEN = local ? `${location.origin}/identity/v1` : "https://securetoken.googleapis.com/v1";
const API = `${location.origin}/api`;
const STORE = "dostlik-egasi";

// Firebase veb kaliti (ochiq) saytning o‘zidan olinadi
let keyP: Promise<string> | null = null;
function KEY_() {
  keyP ??= fetch(`${API}/public/app-config`).then((r) => r.json()).then((j) => {
    if (!j.firebaseApiKey) throw new Error("Sayt sozlanmagan (Firebase kaliti yo‘q)");
    return j.firebaseApiKey as string;
  }).catch((e) => { keyP = null; throw e instanceof TypeError ? netErr() : e; });
  return keyP;
}
const errText = (e: unknown) => (typeof e === "string" ? e : (e as { message?: string } | undefined)?.message);

interface Session { email: string; refresh: string }
let session: Session | null = (() => { try { return JSON.parse(localStorage.getItem(STORE) ?? "null"); } catch { return null; } })();
let id: { v: string; exp: number } | null = null;
let onLogout: () => void = () => {};

export const currentEmail = () => session?.email ?? null;
export const setLogoutHandler = (f: () => void) => { onLogout = f; };

const ERR: Record<string, string> = {
  INVALID_LOGIN_CREDENTIALS: "Email yoki parol noto‘g‘ri",
  INVALID_PASSWORD: "Parol noto‘g‘ri",
  EMAIL_NOT_FOUND: "Bunday email topilmadi",
  INVALID_EMAIL: "Email noto‘g‘ri yozilgan",
  USER_DISABLED: "Akkaunt o‘chirilgan",
  TOO_MANY_ATTEMPTS_TRY_LATER: "Ko‘p urinish — birozdan keyin urinib ko‘ring",
};
const netErr = () => new Error(navigator.onLine ? "Server bilan aloqa yo‘q" : "Internet yo‘q");

export async function login(email: string, password: string) {
  const r = await fetch(`${AUTH}/accounts:signInWithPassword?key=${await KEY_()}`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password, returnSecureToken: true }),
  }).catch(() => { throw netErr(); });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(ERR[(j.error?.message ?? "").split(" ")[0]] ?? "Kirib bo‘lmadi");
  session = { email: email.trim(), refresh: j.refreshToken };
  id = { v: j.idToken, exp: Date.now() + Number(j.expiresIn ?? 3600) * 1000 };
  localStorage.setItem(STORE, JSON.stringify(session));
  // admin ekanini tekshirish
  await get("/owner/me");
}

export function logout() {
  session = null; id = null;
  localStorage.removeItem(STORE);
  onLogout();
}

async function token(force = false) {
  if (!session) throw new Error("Kirish kerak");
  if (!force && id && id.exp > Date.now() + 60_000) return id.v;
  const r = await fetch(`${TOKEN}/token?key=${await KEY_()}`, {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: session.refresh }).toString(),
  }).catch(() => { throw netErr(); });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { logout(); throw new Error("Qayta kiring"); }
  id = { v: j.id_token, exp: Date.now() + Number(j.expires_in ?? 3600) * 1000 };
  return id.v;
}

async function req<T>(method: string, path: string, body?: unknown, retry = true): Promise<T> {
  const r = await fetch(API + path, {
    method,
    headers: { authorization: `Bearer ${await token()}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => { throw netErr(); });
  if (r.status === 401 && retry) { await token(true); return req(method, path, body, false); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { logout(); throw new Error("Qayta kiring"); }
  if (r.status === 403) {
    const msg = errText(j.error) ?? "Ruxsat yo‘q";
    if (/admin huquqi/i.test(msg)) logout();
    throw new Error(msg);
  }
  if (r.status === 404) throw new Error("Saytda kassa API hali o‘rnatilmagan");
  if (!r.ok) throw new Error(errText(j.error) ?? `Xato ${r.status}`);
  return j as T;
}
const get = <T,>(p: string) => req<T>("GET", p);

export interface Me { email: string; role: string; sales: boolean; menu: boolean; manage: boolean }
export interface AccessUser { uid: string; email: string; name: string; role: string; active: boolean; sales: boolean; menu: boolean; fixed: boolean }

export const api = {
  me: () => get<Me>("/owner/me"),
  access: () => get<{ users: AccessUser[] }>("/owner/access").then((r) => r.users),
  setAccess: (uid: string, patch: { sales?: boolean; menu?: boolean }) => req<{ users: AccessUser[] }>("POST", "/owner/access", { uid, ...patch }).then((r) => r.users),
  days: (from: string, to: string) => get<{ days: DayDoc[] }>(`/owner/days?from=${from}&to=${to}`).then((r) => r.days),
  live: () => get<{ live: LiveDoc | null }>("/owner/live").then((r) => r.live),
  menu: () => get<{ menu: MenuDoc | null }>("/owner/menu").then((r) => r.menu),
  cmds: () => get<{ commands: CmdRecord[] }>("/owner/cmds").then((r) => r.commands),
  send: (cmd: Cmd) => req<{ command: CmdRecord }>("POST", "/owner/cmd", { cmd }).then((r) => r.command),
};
