import { describe, expect, it } from "vitest";
import * as L from "../src/shared/logic";
import { applyCmd, dayDoc, dayKey, liveDoc, menuDoc, mergeDays } from "../src/shared/owner";

const w: L.Actor = { id: "k1", name: "Shoxrux", role: "kassir" };
function sold() {
  const d = L.emptyData();
  L.applyMenuSeed(d);
  const prods = L.menu(d).products;
  const o = L.openOrder(d, { type: "zal", hallId: "zal", table: 2 }, w);
  L.addLine(d, o.id, o.checks[0].id, prods[0].id, 2);
  L.addLine(d, o.id, o.checks[0].id, prods[1].id, 1);
  const total = L.orderTotals(o).total;
  L.pay(d, o.id, o.checks[0].id, [{ method: "naqd", amount: total }], w);
  return { d, prods, total, o };
}

describe("egasi ilovasi ma'lumotlari", () => {
  it("kun hujjati: tushum, soatbay va taom soatbay", () => {
    const { d, prods, total } = sold();
    const doc = dayDoc(d, dayKey(new Date()));
    expect(doc.report.revenue).toBe(total);
    const h = new Date().getHours();
    expect(doc.hourly[h]).toEqual({ sum: total, orders: 1 });
    const it0 = doc.items.find((i) => i.name === prods[0].name)!;
    expect(it0.qty).toBe(2);
    expect(it0.hours[h]).toBe(2);
    expect(dayDoc(d, "2020-01-01").report.revenue).toBe(0);
  });
  it("bir necha kunni qo‘shish", () => {
    const { d, total } = sold();
    const a = dayDoc(d, dayKey(new Date()));
    const m = mergeDays([a, a]);
    expect(m.report.revenue).toBe(total * 2);
    expect(m.report.byMethod.naqd).toBe(total * 2);
    expect(m.items[0].qty).toBe(a.items[0].qty * 2);
    expect(m.report.avgCheck).toBe(total);
  });
  it("jonli holat: ochiq stollar", () => {
    const d = L.emptyData();
    L.applyMenuSeed(d);
    const o = L.openOrder(d, { type: "zal", hallId: "zal", table: 4 }, w);
    L.addLine(d, o.id, o.checks[0].id, L.menu(d).products[0].id, 1);
    const live = liveDoc(d, "1.5.0");
    expect(live.openOrders).toBe(1);
    expect(live.tables[0].where).toBe("ZAL · 4");
    expect(live.openSum).toBe(L.menu(d).products[0].price);
    // xizmat haqi bo‘lsa — kassadagi summa bilan bir xil
    L.setService(d, o.id, 10, w);
    expect(liveDoc(d, "1").openSum).toBe(L.orderTotals(o).total);
    expect(liveDoc(d, "1").openSum).toBe(Math.round(L.menu(d).products[0].price * 1.1));
  });
  it("buyruqlar: narx, vaqtincha o‘chirish, o‘chirish, yangi taom, bo‘lim chek yo‘nalishi", () => {
    const { d, prods } = sold();
    const p = prods[0];
    applyCmd(d, { type: "product.save", payload: { id: p.id, categoryId: p.categoryId, name: "Yangi nom", price: 99000 } });
    expect(L.menu(d).products.find((x) => x.id === p.id)).toMatchObject({ name: "Yangi nom", price: 99000 });
    applyCmd(d, { type: "product.stop", payload: { id: p.id, stopped: true } });
    expect(menuDoc(d).products.find((x) => x.id === p.id)?.stopped).toBe(true);
    applyCmd(d, { type: "product.stop", payload: { id: p.id, stopped: false } });
    expect(d.stoplist).not.toContain(p.id);
    applyCmd(d, { type: "product.save", payload: { categoryId: p.categoryId, name: "Sinov taomi XYZ", price: 70000, photo: "kassa-img://r/x.jpg" } });
    expect(L.menu(d).products.find((x) => x.name === "Sinov taomi XYZ")?.image).toBe("kassa-img://r/x.jpg");
    applyCmd(d, { type: "product.delete", payload: { id: p.id } });
    expect(L.menu(d).products.some((x) => x.id === p.id)).toBe(false);
    expect(() => applyCmd(d, { type: "product.delete", payload: { id: p.id } })).toThrow("topilmadi");
    const cat = L.menu(d).categories[0];
    applyCmd(d, { type: "category.save", payload: { id: cat.id, name: cat.name, print: "kitchen" } });
    expect(menuDoc(d).categories[0].print).toBe("kitchen");
    expect(() => applyCmd(d, { type: "product.save", payload: { categoryId: "yoq", name: "x", price: 1 } })).toThrow();
  });
});
