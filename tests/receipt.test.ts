import { describe, expect, it } from "vitest";
import { emptyData, normalize } from "../src/shared/logic";
import { kitchenHtml, qrSvg, receiptHtml, sampleOrder } from "../src/shared/receipt";

describe("chek muharriri", () => {
  it("standart chekda hamma maydonlar bor, Telegram QR bor", () => {
    const d = emptyData();
    const o = sampleOrder();
    const h = receiptHtml(d, o, o.checks, true);
    for (const s of ["Buyurtma raqami", "Ofitsiant", "Kassir", "Narxi", "Naqd", "yaxshi pishsin"]) expect(h).toContain(s);
    expect(h.match(/<svg/g)).toHaveLength(1);
  });
  it("1.4 dagi QR Telegram'ga ko‘chadi", () => {
    const d = normalize({ settings: { receipt: { qr: true, qrUrl: "https://t.me/x", qrText: "Bot" } } } as never);
    expect(d.settings.receipt.qrTelegram).toEqual({ on: true, url: "https://t.me/x", text: "Bot" });
    expect(d.settings.receipt.qrInstagram.on).toBe(false);
  });
  it("o‘chirilgan maydonlar chiqmaydi", () => {
    const d = emptyData();
    const f = d.settings.receipt.fields;
    f.waiter = false; f.cashier = false; f.unitPrice = false; f.payments = false; f.lineNotes = false;
    const o = sampleOrder();
    const h = receiptHtml(d, o, o.checks, true);
    for (const s of ["Ofitsiant", "Kassir", "Narxi", "Naqd", "yaxshi pishsin"]) expect(h).not.toContain(s);
    expect(h).toContain("Jami:");
  });
  it("QR kod va o‘lcham", () => {
    const d = emptyData();
    Object.assign(d.settings.receipt, { qrSize: 30, qrTelegram: { on: true, url: "https://t.me/cafe_dostlik_bot", text: "Botimiz" }, qrInstagram: { on: true, url: "https://instagram.com/dostlik", text: "Instagram" } });
    const o = sampleOrder();
    const h = receiptHtml(d, o, o.checks, true);
    expect(h.match(/<svg/g)).toHaveLength(2);
    expect(h).toContain('width="30mm"');
    expect(h).toContain("Botimiz");
    d.settings.receipt.qrTelegram.on = false;
    expect(receiptHtml(d, o, o.checks, true).match(/<svg/g)).toHaveLength(1);
    d.settings.receipt.qrInstagram.url = "";
    expect(receiptHtml(d, o, o.checks, true)).not.toContain("<svg");
    expect(qrSvg("Do‘stlik — o‘zbekcha", 20)).toContain("<path");
  });
  it("oshxona chekida ofitsiant/vaqt o‘chadi", () => {
    const d = emptyData();
    d.settings.receipt.kitchenWaiter = false;
    const o = sampleOrder();
    expect(kitchenHtml(d, o, o.checks[0].lines)).not.toContain("Dilshod");
  });
  it("eski sozlamalarga yangi chek maydonlari qo‘shiladi", () => {
    const d = normalize({ settings: { restaurantName: "X", receipt: { fields: { waiter: false } } } } as never);
    expect(d.settings.receipt.fields.waiter).toBe(false);
    expect(d.settings.receipt.fields.cashier).toBe(true);
    expect(d.settings.receipt.bodySize).toBe(12.5);
  });
});
