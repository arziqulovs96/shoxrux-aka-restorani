import { describe, expect, it } from "vitest";
import { handle, memoryStorage } from "../server/core";
import * as L from "../src/shared/logic";
import { dayDoc, dayKey, liveDoc, menuDoc } from "../src/shared/owner";

const deps = () => ({ storage: memoryStorage(), verify: async (t: string) => (t === "ok" ? { uid: "1", email: "e@x.uz", name: "Egasi" } : null) });
const q = (s = "") => new URLSearchParams(s);

describe("server yadrosi", () => {
  it("tokensiz kirish yo‘q", async () => {
    const r = await handle("GET", "/owner/live", q(), null, null, deps());
    expect(r.status).toBe(401);
    expect((await handle("GET", "/owner/live", q(), "Bearer yomon", null, deps())).status).toBe(401);
  });
  it("kassa yuboradi → egasi ko‘radi → buyruq → kassa oladi → tasdiq", async () => {
    const D = deps();
    const d = L.emptyData();
    L.applyMenuSeed(d);
    const key = dayKey(new Date());
    const sync = (acks: { id: string; ok: boolean; error?: string }[] = []) =>
      handle("POST", "/kassa/sync", q(), "Bearer ok", { days: [dayDoc(d, key)], live: liveDoc(d, "1"), menu: menuDoc(d), acks }, D);
    expect((await sync()).body).toEqual({ commands: [] });
    const days = await handle("GET", "/owner/days", q(`from=${key}&to=${key}`), "Bearer ok", null, D);
    expect((days.body as { days: unknown[] }).days).toHaveLength(1);
    const p = L.menu(d).products[0];
    const bad = await handle("POST", "/owner/cmd", q(), "Bearer ok", { cmd: { type: "product.save", payload: { id: p.id, categoryId: p.categoryId, name: "", price: 5 } } }, D);
    expect(bad.status).toBe(400);
    const c = await handle("POST", "/owner/cmd", q(), "Bearer ok", { cmd: { type: "product.stop", payload: { id: p.id, stopped: true } } }, D);
    expect(c.status).toBe(200);
    const got = (await sync()).body as { commands: { id: string; by: string }[] };
    expect(got.commands).toHaveLength(1);
    expect(got.commands[0].by).toBe("Egasi");
    expect(((await sync([{ id: got.commands[0].id, ok: true }])).body as { commands: unknown[] }).commands).toHaveLength(0);
    const list = (await handle("GET", "/owner/cmds", q(), "Bearer ok", null, D)).body as { commands: { status: string }[] };
    expect(list.commands[0].status).toBe("done");
    expect((await handle("GET", "/owner/days", q("from=2026-1-1&to=x"), "Bearer ok", null, D)).status).toBe(400);
  });
});
