// Mahalliy sinov serveri: API + Firebase login o‘xshatmasi + egasi ilovasi (owner/dist).
// Ishlatish: PORT=8787 DEV_USER=egasi@test.uz:parol123 npx tsx server/dev.ts
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { handle, memoryStorage } from "./core";

const PORT = Number(process.env.PORT ?? 8787);
const [EMAIL, PASS] = (process.env.DEV_USER ?? "egasi@test.uz:parol123").split(":");
const storage = memoryStorage();
const tokens = new Map<string, string>(); // idToken -> email
const refresh = new Map<string, string>();
const rnd = () => Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
const DIST = path.resolve(__dirname, "../owner/dist");
const MIME: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".webmanifest": "application/manifest+json" };

function issue(email: string) {
  const id = rnd(), rt = rnd();
  tokens.set(id, email);
  refresh.set(rt, email);
  return { idToken: id, refreshToken: rt, expiresIn: "3600", email, localId: "u1" };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-headers", "authorization, content-type");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = Buffer.concat(chunks).toString("utf8");
  const send = (status: number, body: unknown) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  let body: unknown = null;
  try { body = raw ? JSON.parse(raw) : null; } catch { /* forma */ }

  if (url.pathname === "/identity/v1/accounts:signInWithPassword") {
    const b = body as { email: string; password: string };
    if (b?.email === EMAIL && b.password === PASS) return send(200, issue(EMAIL));
    return send(400, { error: { message: "INVALID_LOGIN_CREDENTIALS" } });
  }
  if (url.pathname === "/identity/v1/token") {
    const rt = new URLSearchParams(raw).get("refresh_token") ?? (body as { refresh_token?: string })?.refresh_token ?? "";
    const email = refresh.get(rt);
    if (!email) return send(400, { error: { message: "INVALID_REFRESH_TOKEN" } });
    const t = issue(email);
    return send(200, { id_token: t.idToken, refresh_token: rt, expires_in: "3600" });
  }
  if (url.pathname === "/api/public/app-config") return send(200, { firebaseApiKey: "dev-kalit" });
  if (url.pathname.startsWith("/api/")) {
    const r = await handle(req.method ?? "GET", url.pathname.slice(4), url.searchParams, req.headers.authorization ?? null, body, {
      storage,
      verify: async (t) => (tokens.has(t) ? { uid: "u1", email: tokens.get(t)!, name: "Egasi" } : null),
    });
    return send(r.status, r.body);
  }
  if (url.pathname === "/__cmds") return send(200, storage.cmds);
  if (url.pathname.startsWith("/egasi")) {
    let f = path.join(DIST, url.pathname.slice("/egasi".length));
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, "index.html");
    res.writeHead(200, { "content-type": MIME[path.extname(f)] ?? "application/octet-stream" });
    return fs.createReadStream(f).pipe(res);
  }
  send(404, { error: "Topilmadi" });
});
server.listen(PORT, () => console.log(`sinov serveri: http://localhost:${PORT}  (login ${EMAIL})`));
