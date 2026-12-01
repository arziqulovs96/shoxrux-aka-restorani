// Chek matnlari (HTML) — printerga ham, ekrandagi ko‘rinishga ham.
// Kenglik qog‘ozga moslashadi (100%), shuning uchun 58 mm va 80 mm printerda ham kesilmaydi.
import { checkTotals, num, type Report } from "./logic";
import qrcode from "qrcode-generator";
import type { Check, Data, Order } from "./types";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const dt = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const METHOD_LABEL: Record<string, string> = {
  naqd: "Naqd", terminal: "Terminal", karta: "Terminal", qr: "QR kod", click: "Click", payme: "Payme", qarz: "Qarzga",
};
const TYPE: Record<string, string> = { zal: "Zalda", olib: "Olib ketish", yetkaz: "Yetkazib berish" };

type D = Pick<Data, "settings">;

/** UTF-8 matndan QR kod (SVG, chek printerida aniq chiqishi uchun to‘rtburchaklar bilan) */
export function qrSvg(text: string, sizeMm: number) {
  const q = qrcode(0, "M");
  q.addData(unescape(encodeURIComponent(text)), "Byte");
  q.make();
  const n = q.getModuleCount();
  let path = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${n + 4} ${n + 4}" width="${sizeMm}mm" height="${sizeMm}mm" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}

function page(d: D, body: string) {
  const width = d.settings.paperWidth;
  const r = d.settings.receipt;
  const small = width === 58;
  const k = small ? 0.86 : 1; // 58 mm da shriftlar biroz kichrayadi
  const px = (v: number) => `${Math.round(v * k * 10) / 10}px`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  @page { margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { width: 100%; padding: 1mm ${small ? "1.5mm" : "3mm"} 8mm; font: ${px(r.bodySize)}/1.3 "Segoe UI", Arial, sans-serif; color: #000; }
  .c { text-align: center; } .b { font-weight: 700; } .r { text-align: right; }
  .logo { display: block; margin: 0 auto 1mm; width: ${r.logoWidth}%; filter: grayscale(1) contrast(1.4); }
  .title { font-size: ${px(r.titleSize)}; font-weight: 900; text-transform: uppercase; text-align: center; letter-spacing: .02em; line-height: 1.15; margin: 1mm 0 1.5mm; }
  .sub { font-size: ${px(r.bodySize * 0.88)}; text-align: center; }
  .kv { display: flex; justify-content: space-between; gap: 6px; }
  .kv span:first-child { white-space: nowrap; }
  .kv span:last-child { text-align: right; word-break: break-word; }
  hr { border: 0; border-top: 1px dashed #000; margin: 1.5mm 0; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: ${px(r.bodySize * (small ? 0.92 : 1))}; }
  th { font-size: ${px(r.bodySize * 0.88)}; font-weight: 700; text-align: right; padding-bottom: 1mm; border-bottom: 1px solid #000; }
  th:first-child, td:first-child { text-align: left; }
  td { vertical-align: top; text-align: right; padding: 0.8mm 0 0.8mm 1mm; word-break: break-word; }
  td:not(:first-child), th:not(:first-child) { white-space: nowrap; }
  col.n { width: auto; } col.q { width: ${small ? 8 : 10}%; } col.p { width: ${small ? 22 : 19}%; } col.s { width: ${small ? 26 : 21}%; }
  .note { font-size: ${px(r.bodySize * 0.84)}; font-style: italic; }
  .total { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; font-size: ${px(r.totalSize)}; font-weight: 900; margin: 1.5mm 0; white-space: nowrap; }
  .foot { font-size: ${px(r.footerSize)}; font-weight: 900; text-transform: uppercase; text-align: center; line-height: 1.25; margin-top: 2mm; word-break: break-word; }
  .foot2 { font-size: ${px(r.bodySize)}; font-weight: 700; text-align: center; margin-top: 1mm; word-break: break-word; }
  .qrs { display: flex; justify-content: center; gap: ${small ? 3 : 6}mm; margin-top: 2mm; }
  .qr { text-align: center; } .qr svg { display: block; margin: 0 auto; } .qr div { font-size: ${px(r.bodySize * 0.88)}; font-weight: 700; }
  .big { font-size: ${px(r.kitchenSize * 1.2)}; font-weight: 900; }
  .kitem { display: flex; justify-content: space-between; gap: 8px; font-size: ${px(r.kitchenSize)}; font-weight: 800; margin: 1mm 0; }
  </style></head><body>${body}</body></html>`;
}

const kv = (a: string, b: string, cls = "") => `<div class="kv ${cls}"><span>${a}</span><span>${b}</span></div>`;

function head(d: D, o: Order, checks: Check[], final: boolean) {
  const s = d.settings;
  const f = s.receipt.fields;
  const hall = s.halls.find((h) => h.id === o.hallId)?.name ?? "";
  const paidAt = checks.map((c) => c.paidAt).filter(Boolean).sort().pop();
  const cashier = checks.map((c) => c.paidBy).filter(Boolean).pop();
  let h = s.receipt.logo ? `<img class="logo" src="${s.receipt.logo}">` : "";
  if (f.name) h += `<div class="title">${esc(s.restaurantName)}</div>`;
  if (f.address && s.address) h += `<div class="sub">${esc(s.address)}</div>`;
  if (f.phone && s.phone) h += `<div class="sub">${esc(s.phone)}</div>`;
  h += "<hr>";
  if (f.orderNo) h += kv("Buyurtma raqami", `<b>${o.no}</b>`);
  if (f.opened) h += kv("Ochilgan", dt(o.createdAt));
  if (f.closed) h += kv(final ? "Yopilgan" : "Sana", dt(final && paidAt ? paidAt : new Date().toISOString()));
  if (f.type) h += kv("Buyurtma turi", TYPE[o.type]);
  if (f.table && o.type === "zal") h += kv("Stol", `${esc(hall)} · ${o.table}`);
  if (f.waiter) h += kv("Ofitsiant", esc(o.waiterName));
  if (f.cashier && final && cashier) h += kv("Kassir", esc(cashier));
  if (f.customer) {
    if (o.customer.name) h += kv("Mijoz", esc(o.customer.name));
    if (o.customer.phone) h += kv("Telefon", esc(o.customer.phone));
    if (o.customer.address) h += kv("Manzil", esc(o.customer.address));
  }
  if (f.orderNote && o.note) h += kv("Izoh", esc(o.note));
  return h;
}

/** Mijoz cheki. final=false — "hisob" (to‘lovdan oldin), true — to‘lov cheki */
export function receiptHtml(d: D, o: Order, checks: Check[], final: boolean, change = 0) {
  const r = d.settings.receipt;
  const f = r.fields;
  let body = head(d, o, checks, final);
  let grand = 0;
  for (const c of checks) {
    if (o.checks.length > 1) body += `<hr><div class="b">${esc(c.name)}</div>`;
    body += f.unitPrice
      ? `<table><colgroup><col class="n"><col class="q"><col class="p"><col class="s"></colgroup>${f.colHeader ? "<tr><th>Taom</th><th>Soni</th><th>Narxi</th><th>Summa</th></tr>" : ""}`
      : `<table><colgroup><col class="n"><col class="q"><col class="s"></colgroup>${f.colHeader ? "<tr><th>Taom</th><th>Soni</th><th>Summa</th></tr>" : ""}`;
    for (const l of c.lines) {
      const note = f.lineNotes && l.note ? `<div class="note">${esc(l.note)}</div>` : "";
      body += `<tr><td>${esc(l.name)}${note}</td><td>${l.qty}</td>${f.unitPrice ? `<td>${num(l.price)}</td>` : ""}<td>${num(l.qty * l.price)}</td></tr>`;
    }
    body += `</table>`;
    const t = checkTotals(o, c);
    const total = c.paid ? c.total : t.total;
    grand += total;
    body += "<hr>";
    if (f.subtotal && (t.service || t.discount)) body += kv("Mahsulotlar", num(t.sub));
    if (t.service) body += kv(`Xizmat haqi ${o.serviceRate}%`, num(t.service));
    if (t.discount) body += kv(`Chegirma ${o.discount}%`, `−${num(t.discount)}`);
    if (final && f.payments) for (const p of c.payments) body += kv(METHOD_LABEL[p.method] ?? p.method, num(p.amount));
  }
  body += `<div class="total"><span>Jami:</span><span>${num(grand)} UZS</span></div>`;
  if (final && f.change && change > 0) body += kv("Qaytim", `<b>${num(change)} UZS</b>`);
  if (!final && f.unpaidMark) body += `<div class="c b">To‘lanmagan hisob</div>`;
  body += tail(d);
  return page(d, body);
}

function tail(d: D) {
  const r = d.settings.receipt;
  let t = "";
  if (r.fields.footer && d.settings.receiptFooter) t += `<div class="foot">${esc(d.settings.receiptFooter)}</div>`;
  if (r.fields.note && d.settings.receiptNote) t += `<div class="foot2">${esc(d.settings.receiptNote)}</div>`;
  const slots = [r.qrTelegram, r.qrInstagram].filter((q) => q?.on && q.url.trim());
  if (slots.length) {
    // ikkitasi yonma-yon — 58 mm qog‘ozda ham sig‘sin
    const size = Math.min(r.qrSize, d.settings.paperWidth === 58 ? (slots.length > 1 ? 21 : 34) : (slots.length > 1 ? 30 : 45));
    let html = "";
    for (const q of slots) {
      let svg = "";
      // "instagram.com/..." → "https://instagram.com/..." (telefon kamerasi havola deb tanishi uchun)
      const url = /^[\w-]+(\.[\w-]+)+(\/|$)/.test(q.url.trim()) ? `https://${q.url.trim()}` : q.url.trim();
      try { svg = qrSvg(url, size); } catch { svg = ""; }
      if (svg) html += `<div class="qr">${svg}${q.text ? `<div>${esc(q.text)}</div>` : ""}</div>`;
    }
    if (html) t += `<div class="qrs">${html}</div>`;
  }
  return t;
}

/** Oshxona cheki — faqat yangi qo‘shilgan taomlar, narxsiz, katta harf */
export function kitchenHtml(d: D, o: Order, items: { name: string; qty: number; note: string }[], station = "OSHXONA") {
  const r = d.settings.receipt;
  const where = o.type === "zal"
    ? `${esc(d.settings.halls.find((h) => h.id === o.hallId)?.name ?? "")} · ${o.table}-STOL`
    : TYPE[o.type].toUpperCase();
  const meta = [`№${o.no}`, r.kitchenWaiter ? esc(o.waiterName) : "", r.kitchenTime ? dt(new Date().toISOString()) : ""].filter(Boolean).join(" · ");
  let body = `<div class="c b">${esc(station)}</div><div class="c big">${where}</div><div class="c">${meta}</div>`;
  if (o.note) body += `<div class="c b">${esc(o.note)}</div>`;
  body += "<hr>";
  for (const i of items) {
    body += `<div class="kitem"><span>${esc(i.name)}</span><span>× ${i.qty}</span></div>${i.note ? `<div class="note">${esc(i.note)}</div>` : ""}`;
  }
  return page(d, body + "<hr>");
}

/** Z-hisobot (smena / kun yakuni) */
export function reportHtml(d: D, r: Report, title: string) {
  const M = (rec: Record<string, number>) => Object.entries(rec).map(([m, v]) => kv(METHOD_LABEL[m] ?? m, num(v))).join("");
  let body = `<div class="title">${esc(d.settings.restaurantName)}</div><div class="c b">${esc(title)}</div>
  <div class="sub">${dt(r.from)} — ${dt(r.to)}</div><hr>`;
  body += `<div class="b">Buyurtma turlari bo‘yicha</div>`;
  for (const [t, v] of Object.entries(r.byType)) body += kv(`${TYPE[t]} (${v.count})`, num(v.sum));
  body += kv(`Jami (${r.orders})`, num(r.revenue), "b");
  body += kv("O‘rtacha chek", num(r.avgCheck)) + kv("Xizmat haqi", num(r.service)) + kv("Chegirmalar", num(r.discount)) + kv("Bekor qilingan", String(r.cancelled));
  body += `<hr><div class="b">To‘lov turlari</div>${M(r.byMethod)}`;
  for (const c of r.byCashier) body += `<hr><div class="b">Kassir: ${esc(c.name)}</div>${M(c.byMethod)}${kv("Jami tushum", num(c.sum), "b")}`;
  if (Object.keys(r.debtPaid).length) body += `<hr><div class="b">Qaytarilgan qarzlar</div>${M(r.debtPaid)}`;
  body += `<hr>${kv("Kassaga kirim", num(r.cashIn))}${kv("Kassadan chiqim", num(r.cashOut))}`;
  body += `<div class="total"><span>Kassada naqd:</span><span>${num(r.cashInDrawer)}</span></div>`;
  if (r.byWaiter.length) {
    body += "<hr><div class='b'>Ofitsiantlar</div>";
    for (const w of r.byWaiter) body += kv(`${esc(w.name)} (${w.orders})`, num(w.sum));
  }
  if (r.products.length) {
    body += `<hr><table><colgroup><col class="n"><col class="q"><col class="s"></colgroup><tr><th>Taom</th><th>Soni</th><th>Summa</th></tr>`;
    for (const p of r.products) body += `<tr><td>${esc(p.name)}</td><td>${p.qty}</td><td>${num(p.sum)}</td></tr>`;
    body += "</table>";
  }
  return page(d, body);
}

export function testHtml(d: D) {
  const w = d.settings.paperWidth;
  return page(d, `<div class="title">SINOV CHEKI</div><div class="c">${esc(d.settings.restaurantName)}</div><hr>
  <div style="border:2px solid #000;padding:2mm;text-align:center;font-weight:700">Shu ramka to‘liq chiqsa — chek kengligi to‘g‘ri (${w} mm)</div>
  <div class="kv b" style="margin-top:2mm"><span>|← chap</span><span>o‘ng →|</span></div><hr>
  <div class="c">${dt(new Date().toISOString())}</div>`);
}

/** Chek muharriridagi namuna buyurtma */
export function sampleOrder(): Order {
  const now = new Date().toISOString();
  const lines = [
    { id: "1", productId: "a", name: "Osh", price: 45000, qty: 2, sent: 2, note: "" },
    { id: "2", productId: "b", name: "Qo‘y go‘shtidan shashlik", price: 22000, qty: 4, sent: 4, note: "yaxshi pishsin" },
    { id: "3", productId: "c", name: "Non", price: 5000, qty: 2, sent: 2, note: "" },
    { id: "4", productId: "d", name: "Choy (choynak)", price: 8000, qty: 1, sent: 1, note: "" },
  ];
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
  return {
    id: "namuna", no: 1234, type: "zal", hallId: "zal", table: 5, waiterId: "w", waiterName: "Dilshod",
    createdAt: new Date(Date.now() - 45 * 60_000).toISOString(), updatedAt: now, closedAt: now, status: "paid",
    serviceRate: 0, discount: 0, customer: { name: "", phone: "", address: "" }, cancelReason: "", note: "",
    checks: [{ id: "c", name: "Chek 1", lines, paid: true, payments: [{ method: "naqd", amount: total }], paidAt: now, total, paidBy: "Shoxrux" }],
  } as Order;
}
