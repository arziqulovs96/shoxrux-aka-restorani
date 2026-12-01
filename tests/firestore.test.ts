// Faqat Firestore emulyatori bor joyda ishlaydi (GitHub Actions: firestore-test.yml)
import { describe, expect, it } from "vitest";
import { handle } from "../server/core";
import { firestoreStorage } from "../server/firestore";
import * as L from "../src/shared/logic";
import { dayDoc, dayKey, liveDoc, menuDoc } from "../src/shared/owner";

const on = !!process.env.FIRESTORE_EMULATOR_HOST;
describe.skipIf(!on)("Firestore saqlash", () => {
  it("to‘liq aylana", async () => {
    const { initializeApp } = await import("firebase-admin/app");
    const { getFirestore } = await import("firebase-admin/firestore");
    const db = getFirestore(initializeApp({ projectId: "demo-kassa" }));
    const deps = { storage: firestoreStorage(db), verify: async () => ({ uid: "1", email: "e", name: "Egasi" }) };
    const d = L.emptyData();
    L.applyMenuSeed(d);
    const o = L.openOrder(d, { type: "zal", hallId: "zal", table: 1 }, { id: "k", name: "K", role: "kassir" });
    const p = L.menu(d).products[0];
    L.addLine(d, o.id, o.checks[0].id, p.id, 3);
    L.pay(d, o.id, o.checks[0].id, [{ method: "naqd", amount: L.orderTotals(o).total }], { id: "k", name: "K", role: "kassir" });
    const key = dayKey(new Date());
    const q = new URLSearchParams();
    const sync = (acks: { id: string; ok: boolean }[] = []) => handle("POST", "/kassa/sync", q, "Bearer x", { days: [dayDoc(d, key)], live: liveDoc(d, "1"), menu: menuDoc(d), acks }, deps);
    expect((await sync()).status).toBe(200);
    const days = (await handle("GET", "/owner/days", new URLSearchParams(`from=${key}&to=${key}`), "Bearer x", null, deps)).body as { days: { report: { revenue: number } }[] };
    expect(days.days[0].report.revenue).toBe(p.price * 3);
    const menu = (await handle("GET", "/owner/menu", q, "Bearer x", null, deps)).body as { menu: { products: unknown[] } };
    expect(menu.menu.products.length).toBe(L.menu(d).products.length);
    const photo = "data:image/jpeg;base64," + "A".repeat(1000);
    await handle("POST", "/owner/cmd", q, "Bearer x", { cmd: { type: "product.save", payload: { id: p.id, categoryId: p.categoryId, name: p.name, price: 5000, photo } } }, deps);
    const got = (await sync()).body as { commands: { id: string; payload: { photo?: string } }[] };
    expect(got.commands).toHaveLength(1);
    expect(got.commands[0].payload.photo).toBe(photo);
    await sync([{ id: got.commands[0].id, ok: true }]);
    const list = (await handle("GET", "/owner/cmds", q, "Bearer x", null, deps)).body as { commands: { status: string; payload: { photo?: string } }[] };
    expect(list.commands[0].status).toBe("done");
    expect(list.commands[0].payload.photo).toBeUndefined();
    expect(((await sync()).body as { commands: unknown[] }).commands).toHaveLength(0);
  }, 30000);
});
