import { useEffect, useMemo, useState } from "react";
import { call, onCloud, type CloudStatus } from "../api";
import type { Ctx } from "../App";
import { appNameOf, logoOf } from "../brand";
import credits from "../../public/menu/manbalar.json";
import { DEFAULT_RECEIPT, menu, num, uid } from "../shared/logic";
import { kitchenHtml, qrSvg, receiptHtml, sampleOrder } from "../shared/receipt";
import type { Hall, PrinterInfo, Product, ReceiptCfg, ReceiptField, Role, Settings as S, UpdateState } from "../shared/types";
import { Icon, Modal, ROLE, hhmm, useToast } from "../ui";

const TABS = [
  { id: "general", label: "Umumiy", icon: "gear" },
  { id: "halls", label: "Zallar va stollar", icon: "table" },
  { id: "staff", label: "Xodimlar", icon: "user" },
  { id: "products", label: "Mahsulotlar", icon: "list" },
  { id: "receipt", label: "Chek", icon: "receipt" },
  { id: "printers", label: "Printerlar", icon: "printer" },
  { id: "owner", label: "Egasi ilovasi", icon: "phone" },
  { id: "update", label: "Yangilanish", icon: "download" },
  { id: "diag", label: "Tizim holati", icon: "chart" },
] as const;

export function Settings({ ctx, upd, onUpdate }: { ctx: Ctx; upd: UpdateState; onUpdate: () => void }) {
  const [tab, setTab] = useState<string>("general");
  return (
    <div className="settings">
      <aside className="side">
        {TABS.filter((t) => t.id !== "owner" || ctx.s.brand !== "generic").map((t) => (
          <button key={t.id} className={`side-btn ${tab === t.id ? "on" : ""}`} onClick={() => setTab(t.id)}>
            <Icon name={t.icon} size={19} /> {t.label}
          </button>
        ))}
      </aside>
      <div className="settings-body">
        {tab === "general" && <General ctx={ctx} />}
        {tab === "halls" && <Halls ctx={ctx} />}
        {tab === "staff" && <StaffTab ctx={ctx} />}
        {tab === "products" && <Products ctx={ctx} />}
        {tab === "receipt" && <ReceiptEditor ctx={ctx} />}
        {tab === "printers" && <Printers ctx={ctx} />}
        {tab === "owner" && <OwnerTab />}
        {tab === "update" && <UpdateTab ctx={ctx} upd={upd} onUpdate={onUpdate} />}
        {tab === "diag" && <Diag />}
      </div>
    </div>
  );
}

function useSave() {
  const toast = useToast();
  return (patch: Partial<S>, msg = "Saqlandi") => call("settings:save", patch).then(() => toast(msg)).catch((e) => toast(e.message, "err"));
}

function General({ ctx }: { ctx: Ctx }) {
  const st = ctx.s.settings;
  const save = useSave();
  const generic = ctx.s.brand === "generic";
  const [f, setF] = useState({ restaurantName: st.restaurantName, osk: st.osk !== false, serviceRate: st.serviceRate, serviceOnTakeaway: st.serviceOnTakeaway, apiUrl: st.apiUrl, siteSync: st.siteSync, lock: st.lock });
  const [cc, setCc] = useState({ old: "", code: "" });
  const toast = useToast();
  const changeCode = () => call("lock:setCode", cc.old, cc.code).then(() => { toast("Kod o‘zgartirildi"); setCc({ old: "", code: "" }); }).catch((e) => toast(e.message, "err"));
  return (
    <div className="card form">
      <h2>Umumiy sozlamalar</h2>
      <div className="grid2">
        <label className="full"><span className="lbl">Restoran nomi (dastur tepasida va chekda)</span><input className="input" value={f.restaurantName} onChange={(e) => setF({ ...f, restaurantName: e.target.value })} /></label>
        <label><span className="lbl">Xizmat haqi, %</span><input className="input" type="number" min={0} max={50} value={f.serviceRate} onChange={(e) => setF({ ...f, serviceRate: Number(e.target.value) })} /></label>
        <label className="check-row"><input type="checkbox" checked={f.serviceOnTakeaway} onChange={(e) => setF({ ...f, serviceOnTakeaway: e.target.checked })} /> Olib ketish va yetkazishda ham xizmat haqi olinsin</label>
        <label className="check-row full"><input type="checkbox" checked={f.osk} onChange={(e) => setF({ ...f, osk: e.target.checked })} /> Ekran klaviaturasi (sensorli ekranda matn yozish uchun)</label>
        {!generic && <label className="check-row full"><input type="checkbox" checked={f.siteSync} onChange={(e) => setF({ ...f, siteSync: e.target.checked })} /> Menyuni saytdan ham olish (odatda o‘chiq — menyu faqat kassada)</label>}
        {!generic && <label className="full"><span className="lbl">Sayt manzili</span><input className="input" value={f.apiUrl} onChange={(e) => setF({ ...f, apiUrl: e.target.value })} /></label>}
      </div>
      <h3>Maxfiy kod</h3>
      <p className="muted small">Belgilangan bo‘limlar faqat kod bilan ochiladi — har safar kirganda so‘raladi.</p>
      <div className="toggles">
        <label className={`tgl ${f.lock.settings ? "on" : ""}`}><input type="checkbox" checked={f.lock.settings} onChange={(e) => setF({ ...f, lock: { ...f.lock, settings: e.target.checked } })} /> Sozlamalar (menyu, narxlar)</label>
        <label className={`tgl ${f.lock.reports ? "on" : ""}`}><input type="checkbox" checked={f.lock.reports} onChange={(e) => setF({ ...f, lock: { ...f.lock, reports: e.target.checked } })} /> Hisobotlar (savdo)</label>
      </div>
      <div className="grid2 code-change">
        <label><span className="lbl">Hozirgi kod</span><input className="input" type="password" inputMode="numeric" maxLength={4} value={cc.old} onChange={(e) => setCc({ ...cc, old: e.target.value.replace(/\D/g, "") })} /></label>
        <label><span className="lbl">Yangi kod (4 raqam)</span><input className="input" type="password" inputMode="numeric" maxLength={4} value={cc.code} onChange={(e) => setCc({ ...cc, code: e.target.value.replace(/\D/g, "") })} /></label>
        <div className="full"><button className="btn" disabled={cc.old.length !== 4 || cc.code.length !== 4} onClick={changeCode}>Kodni o‘zgartirish</button></div>
      </div>
      <p className="muted small">Taom va narxlar — Mahsulotlar bo‘limida, chekdagi yozuvlar — Chek bo‘limida.</p>
      <div className="form-foot"><button className="btn primary" onClick={() => save(f)}>Saqlash</button></div>
    </div>
  );
}

function Halls({ ctx }: { ctx: Ctx }) {
  const save = useSave();
  const [halls, setHalls] = useState<Hall[]>(ctx.s.settings.halls);
  const busy = new Set(ctx.s.orders.filter((o) => o.status === "open" && o.type === "zal").map((o) => o.hallId));
  const upd = (i: number, p: Partial<Hall>) => setHalls(halls.map((h, j) => (j === i ? { ...h, ...p } : h)));
  const move = (i: number, d: number) => {
    const a = [...halls];
    const j = i + d;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
    setHalls(a);
  };
  return (
    <div className="card form">
      <h2>Zallar va stollar</h2>
      <div className="hall-list">
        {halls.map((h, i) => (
          <div key={h.id} className="hall-row">
            <div className="updown">
              <button onClick={() => move(i, -1)}>▲</button>
              <button onClick={() => move(i, 1)}>▼</button>
            </div>
            <input className="input" value={h.name} onChange={(e) => upd(i, { name: e.target.value })} />
            <div className="stepper">
              <button onClick={() => upd(i, { tables: Math.max(1, h.tables - 1) })}>−</button>
              <b>{h.tables}</b>
              <button onClick={() => upd(i, { tables: Math.min(100, h.tables + 1) })}>+</button>
              <span className="muted">stol</span>
            </div>
            <button className="icon-btn ghost" disabled={busy.has(h.id)} title={busy.has(h.id) ? "Ochiq stol bor" : "O‘chirish"} onClick={() => setHalls(halls.filter((_, j) => j !== i))}><Icon name="trash" size={18} /></button>
          </div>
        ))}
      </div>
      <button className="btn ghost" onClick={() => setHalls([...halls, { id: uid(), name: `Zal ${halls.length + 1}`, tables: 6 }])}><Icon name="plus" size={18} /> Zal qo‘shish</button>
      <div className="form-foot"><button className="btn primary" onClick={() => save({ halls: halls.filter((h) => h.name.trim()) })}>Saqlash</button></div>
    </div>
  );
}

function StaffTab({ ctx }: { ctx: Ctx }) {
  const toast = useToast();
  const [edit, setEdit] = useState<{ id?: string; name: string; role: Role; pin: string; active: boolean } | null>(null);
  const save = () =>
    edit && call("staff:save", edit).then(() => { toast("Saqlandi"); setEdit(null); }).catch((e) => toast(e.message, "err"));
  const del = (id: string) => call("staff:delete", id).then(() => { toast("O‘chirildi"); setEdit(null); }).catch((e) => toast(e.message, "err"));
  return (
    <div className="card form">
      <div className="row-between">
        <h2>Xodimlar</h2>
        <button className="btn primary" onClick={() => setEdit({ name: "", role: "ofitsiant", pin: "", active: true })}><Icon name="plus" size={18} /> Xodim qo‘shish</button>
      </div>
      <p className="muted small">Ofitsiant — buyurtma oladi. Kassir — to‘lov, chegirma, kirim/chiqim, hisobot. Admin — hammasi va sozlamalar.</p>
      <div className="staff-list">
        {ctx.s.staff.map((p) => (
          <button key={p.id} className={`staff-row ${p.active ? "" : "off"}`} onClick={() => setEdit({ id: p.id, name: p.name, role: p.role, pin: "", active: p.active })}>
            <span className="avatar">{p.name.slice(0, 1).toUpperCase()}</span>
            <b>{p.name}</b>
            <span className={`role-chip ${p.role}`}>{ROLE[p.role]}</span>
            {!p.active && <span className="muted">o‘chirilgan</span>}
          </button>
        ))}
      </div>
      {edit && (
        <Modal
          title={edit.id ? "Xodimni tahrirlash" : "Yangi xodim"}
          onClose={() => setEdit(null)}
          width={460}
          footer={
            <>
              {edit.id && <button className="btn danger" onClick={() => del(edit.id!)}>O‘chirish</button>}
              <span className="grow" />
              <button className="btn primary" onClick={save}>Saqlash</button>
            </>
          }
        >
          <label className="lbl">Ismi</label>
          <input className="input" autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
          <label className="lbl">Lavozimi</label>
          <div className="seg">
            {(["ofitsiant", "kassir", "admin"] as Role[]).map((r) => <button key={r} className={edit.role === r ? "on" : ""} onClick={() => setEdit({ ...edit, role: r })}>{ROLE[r]}</button>)}
          </div>
          <label className="lbl">{edit.id ? "Yangi PIN (o‘zgartirmasangiz bo‘sh qoldiring)" : "PIN kod (4 raqam)"}</label>
          <input className="input pin-input" inputMode="numeric" maxLength={4} value={edit.pin} onChange={(e) => setEdit({ ...edit, pin: e.target.value.replace(/\D/g, "").slice(0, 4) })} placeholder="••••" />
          {edit.id && (
            <label className="check-row"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Faol (kirish ekranida ko‘rinadi)</label>
          )}
        </Modal>
      )}
    </div>
  );
}

function Products({ ctx }: { ctx: Ctx }) {
  const { s } = ctx;
  const toast = useToast();
  const { categories, products } = useMemo(() => menu(s), [s.site, s.local, s.priceOverrides]);
  const [edit, setEdit] = useState<(Partial<Product> & { categoryId: string; name: string; price: number }) | null>(null);
  const [price, setPrice] = useState<{ p: Product; v: string } | null>(null);
  const [cat, setCat] = useState<{ id?: string; name: string; print?: "none" | "shashlik" | "kitchen" } | null>(null);
  const [q, setQ] = useState("");
  const run = (p: Promise<unknown>, ok: string, after?: () => void) => p.then(() => { toast(ok); after?.(); }).catch((e) => toast(e.message, "err"));
  const pick = () => call<string | null>("image:pick").then((img) => img && edit && setEdit({ ...edit, image: img }));

  return (
    <div className="card form">
      <div className="row-between">
        <h2>Mahsulotlar</h2>
        <div className="row-gap">
          <button className="btn ghost" onClick={() => setCat({ name: "" })}><Icon name="folder" size={18} /> Bo‘lim qo‘shish</button>
          <button className="btn primary" onClick={() => setEdit({ categoryId: categories[0]?.id ?? "", name: "", price: 0, image: null, unit: "" })} disabled={!categories.length}><Icon name="plus" size={18} /> Mahsulot qo‘shish</button>
        </div>
      </div>
      <p className="muted small">Menyu faqat kassada. Taom nomi, narxi yoki rasmini o‘zgartirish uchun "Tahrirlash"ni bosing. Bo‘lim yonidagi ✎ belgisi orqali uning cheki qayerdan chiqishini tanlaysiz (masalan, Shashlik → Shashlikxona).</p>
      <div className="search sm"><Icon name="search" size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Qidirish" /></div>
      {categories.map((c) => {
        const list = products.filter((p) => p.categoryId === c.id && (!q || p.name.toLowerCase().includes(q.toLowerCase())));
        if (q && !list.length) return null;
        return (
          <section key={c.id} className="prod-sec">
            <h3>
              {c.name} {c.source === "site" && <span className="src site">Sayt</span>}
              {c.print === "shashlik" && <span className="src local">→ Shashlikxona</span>}
              {c.print === "kitchen" && <span className="src local">→ Oshxona</span>}
              {c.source === "local" && (
                <>
                  <button className="icon-btn ghost sm" onClick={() => setCat({ id: c.id, name: c.name, print: c.print ?? "none" })}><Icon name="note" size={15} /></button>
                  <button className="icon-btn ghost sm" onClick={() => run(call("local:deleteCategory", c.id), "Bo‘lim o‘chirildi")}><Icon name="trash" size={15} /></button>
                </>
              )}
            </h3>
            {list.map((p) => (
              <div key={p.id} className="prod-row">
                <img src={p.image || logoOf(ctx.s)} alt="" className={p.image ? "" : "ph"} />
                <b>{p.name}</b>
                <span className="grow" />
                {s.priceOverrides[p.id] && <span className="muted small">kassa narxi</span>}
                <b className="price">{num(p.price)}</b>
                {p.source === "local" ? (
                  <button className="btn sm ghost" onClick={() => setEdit({ ...p })}>Tahrirlash</button>
                ) : (
                  <button className="btn sm ghost" onClick={() => setPrice({ p, v: String(s.priceOverrides[p.id] ?? "") })}>Kassa narxi</button>
                )}
              </div>
            ))}
            {!list.length && <p className="muted small">Bo‘sh</p>}
          </section>
        );
      })}

      {cat && (
        <Modal title={cat.id ? "Bo‘lim nomi" : "Yangi bo‘lim (faqat kassada)"} onClose={() => setCat(null)} width={420}
          footer={<button className="btn primary" onClick={() => run(call("local:saveCategory", cat), "Saqlandi", () => setCat(null))}>Saqlash</button>}>
          <input className="input" autoFocus value={cat.name} onChange={(e) => setCat({ ...cat, name: e.target.value })} placeholder="Masalan: Ichimliklar" />
          <label className="lbl">"Tasdiqlash"da chek qayerdan chiqsin</label>
          <div className="seg">
            {([["none", "Hech qayerda"], ["shashlik", "Shashlikxona"], ["kitchen", "Oshxona"]] as const).map(([v, l]) => (
              <button key={v} className={(cat.print ?? "none") === v ? "on" : ""} onClick={() => setCat({ ...cat, print: v })}>{l}</button>
            ))}
          </div>
        </Modal>
      )}
      {price && (
        <Modal title={`Kassa narxi — ${price.p.name}`} onClose={() => setPrice(null)} width={420}
          footer={
            <>
              <button className="btn ghost" onClick={() => run(call("price:override", price.p.id, null), "Sayt narxiga qaytarildi", () => setPrice(null))}>Sayt narxi</button>
              <button className="btn primary" onClick={() => run(call("price:override", price.p.id, Number(price.v)), "Saqlandi", () => setPrice(null))}>Saqlash</button>
            </>
          }>
          <p className="muted small">Bo‘sh qoldirsangiz yoki “Sayt narxi”ni bossangiz, saytdagi narx ishlatiladi.</p>
          <input className="input" type="number" autoFocus value={price.v} onChange={(e) => setPrice({ ...price, v: e.target.value })} />
        </Modal>
      )}
      {edit && (
        <Modal title={edit.id ? "Mahsulotni tahrirlash" : "Yangi mahsulot"} onClose={() => setEdit(null)} width={520}
          footer={
            <>
              {edit.id && <button className="btn danger" onClick={() => run(call("local:deleteProduct", edit.id), "O‘chirildi", () => setEdit(null))}>O‘chirish</button>}
              <span className="grow" />
              <button className="btn primary" onClick={() => run(call("local:saveProduct", edit), "Saqlandi", () => setEdit(null))}>Saqlash</button>
            </>
          }>
          <div className="prod-edit">
            <button className="img-pick" onClick={pick}>
              {edit.image ? <img src={edit.image} alt="" /> : <><Icon name="image" size={30} /><span>Rasm tanlash</span></>}
            </button>
            <div className="grow">
              <label className="lbl">Nomi</label>
              <input className="input" autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Masalan: Coca-Cola 1 l" />
              <div className="grid2">
                <label><span className="lbl">Narxi (so‘m)</span><input className="input" type="number" value={edit.price || ""} onChange={(e) => setEdit({ ...edit, price: Number(e.target.value) })} /></label>
                <label><span className="lbl">Birligi</span><input className="input" value={edit.unit ?? ""} onChange={(e) => setEdit({ ...edit, unit: e.target.value })} placeholder="dona, kg, porsiya" /></label>
              </div>
              <label className="lbl">Bo‘lim</label>
              <select className="input" value={edit.categoryId} onChange={(e) => setEdit({ ...edit, categoryId: e.target.value })}>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Printers({ ctx }: { ctx: Ctx }) {
  const st = ctx.s.settings;
  const save = useSave();
  const toast = useToast();
  const [list, setList] = useState<PrinterInfo[] | null>(null);
  const load = () => call<PrinterInfo[]>("printers:list").then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  const test = (w: "receipt" | "kitchen" | "shashlik") => call("print:test", w).then(() => toast("Sinov cheki yuborildi")).catch((e) => toast(e.message, "err"));
  const Sel = ({ value, field }: { value: string; field: "receiptPrinter" | "kitchenPrinter" | "shashlikPrinter" }) => (
    <select className="input" value={value} onChange={(e) => save({ [field]: e.target.value })}>
      <option value="">— Tanlanmagan —</option>
      {list?.map((p) => <option key={p.name} value={p.name}>{p.displayName}{p.isDefault ? " (asosiy)" : ""}</option>)}
      {value && list && !list.some((p) => p.name === value) && <option value={value}>{value} (topilmadi)</option>}
    </select>
  );
  return (
    <div className="card form">
      <div className="row-between">
        <h2>Printerlar</h2>
        <button className="btn ghost" onClick={load}><Icon name="sync" size={18} /> Qayta qidirish</button>
      </div>
      <p className="muted small">Chek printerini kompyuterga ulab, Windows’da drayverini o‘rnating — keyin shu ro‘yxatda chiqadi. {list && !list.length && "Hozircha printer topilmadi."}</p>
      <div className="printer-box">
        <div className="printer-head"><Icon name="printer" /> <b>Mijoz cheki printeri</b></div>
        <Sel value={st.receiptPrinter} field="receiptPrinter" />
        <label className="check-row"><input type="checkbox" checked={st.printOnPay} onChange={(e) => save({ printOnPay: e.target.checked })} /> To‘lovdan keyin chek avtomatik chiqsin</label>
        <button className="btn sm" onClick={() => test("receipt")} disabled={!st.receiptPrinter}>Sinov cheki</button>
      </div>
      <div className="printer-box">
        <div className="printer-head"><Icon name="chef" /> <b>Shashlikxona printeri</b></div>
        <Sel value={st.shashlikPrinter} field="shashlikPrinter" />
        <p className="muted small">"Tasdiqlash" bosilganda faqat Shashlik bo‘limidagi taomlar cheki shu yerdan chiqadi (Sozlamalar → Mahsulotlar → bo‘lim ✎).</p>
        <button className="btn sm" onClick={() => test("shashlik")} disabled={!st.shashlikPrinter}>Sinov cheki</button>
      </div>
      <div className="printer-box">
        <div className="printer-head"><Icon name="chef" /> <b>Oshxona printeri</b></div>
        <Sel value={st.kitchenPrinter} field="kitchenPrinter" />
        <label className="check-row"><input type="checkbox" checked={st.printKitchen} onChange={(e) => save({ printKitchen: e.target.checked })} /> “Oshxonaga” bosilganda oshxona cheki chiqsin</label>
        <button className="btn sm" onClick={() => test("kitchen")} disabled={!st.kitchenPrinter}>Sinov cheki</button>
      </div>
      <label className="lbl">Qog‘oz kengligi</label>
      <div className="seg">
        {([80, 58] as const).map((w) => <button key={w} className={st.paperWidth === w ? "on" : ""} onClick={() => save({ paperWidth: w })}>{w} mm</button>)}
      </div>
    </div>
  );
}

function UpdateTab({ ctx, upd, onUpdate }: { ctx: Ctx; upd: UpdateState; onUpdate: () => void }) {
  const PH: Record<string, string> = {
    idle: "Tekshirilmagan", checking: "Tekshirilmoqda…", available: `Yangi versiya: ${upd.version}`, downloading: `Yuklanmoqda: ${Math.floor(upd.percent ?? 0)}%`,
    ready: `v${upd.version} tayyor — o‘rnatish mumkin`, none: "Eng so‘nggi versiya o‘rnatilgan", error: "Xatolik",
  };
  return (
    <div className="card form">
      <h2>Yangilanish va ma'lumotlar</h2>
      <div className="ver-box">
        <img src={logoOf(ctx.s)} alt="" />
        <div>
          <b>{appNameOf(ctx.s)} v{ctx.s.appVersion}</b>
          <span className="muted">{PH[upd.phase]}{upd.error ? ` — ${upd.error}` : ""}</span>
        </div>
        <span className="grow" />
        <button className="btn primary" onClick={() => { call("update:check"); onUpdate(); }}><Icon name="sync" size={18} /> Yangilanishni tekshirish</button>
      </div>
      <p className="muted small">Dastur ochilganda va har 5 daqiqada o‘zi tekshiradi. Yangi versiya chiqsa, oyna ochilib yuklanish foizi ko‘rinadi.</p>
      <h3>Ma'lumotlar</h3>
      <p className="muted small">Barcha buyurtmalar shu kompyuterda saqlanadi, har kuni zaxira nusxa olinadi (oxirgi 30 kun). Menyu oxirgi marta: {ctx.s.site.syncedAt ? hhmm(ctx.s.site.syncedAt) : "—"}.</p>
      <div className="row-gap">
        <button className="btn ghost" onClick={() => call("app:openData")}><Icon name="folder" size={18} /> Ma'lumotlar papkasini ochish</button>
        <ClearButton />
        <CreditsButton />
        <button className="btn ghost danger" onClick={() => call("app:quit")}><Icon name="power" size={18} /> Dasturdan chiqish</button>
      </div>
    </div>
  );
}

function ClearButton() {
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  return (
    <>
      <button className="btn ghost danger" onClick={() => setAsk(true)}><Icon name="trash" size={18} /> Kassani tozalash</button>
      {ask && (
        <Modal title="Kassani tozalash" onClose={() => setAsk(false)} width={460}
          footer={
            <>
              <button className="btn ghost" onClick={() => setAsk(false)}>Yo‘q</button>
              <button className="btn danger" onClick={() => call("data:clear").then(() => { toast("Kassa tozalandi"); setAsk(false); }).catch((e) => toast(e.message, "err"))}>Ha, tozalash</button>
            </>
          }>
          <p>Barcha buyurtmalar, to‘lovlar, kirim/chiqim, qarzlar va hisobotlar o‘chiriladi, buyurtma raqami 1 dan boshlanadi.</p>
          <p className="muted small" style={{ marginTop: 8 }}>Menyu, xodimlar va sozlamalar qoladi. Bu amalni qaytarib bo‘lmaydi (faqat kunlik zaxira nusxadan).</p>
        </Modal>
      )}
    </>
  );
}

/** Internetdan olingan rasmlar mualliflari (litsenziya talabi) */
function CreditsButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn ghost" onClick={() => setOpen(true)}><Icon name="image" size={18} /> Rasm mualliflari</button>
      {open && (
        <Modal title="Menyu rasmlari mualliflari" onClose={() => setOpen(false)} width={720}>
          <p className="muted small" style={{ marginBottom: 10 }}>Rasmlar erkin litsenziyali manbalardan (Flickr, Wikimedia Commons) olingan va kassa uchun kesilgan.</p>
          <table className="tbl">
            <thead><tr><th>Taom</th><th>Muallif</th><th>Litsenziya</th><th>Manba</th></tr></thead>
            <tbody>
              {(credits as { file: string; for: string; author: string; license: string; source: string; page: string }[]).map((c) => (
                <tr key={c.file}><td>{c.for}</td><td>{c.author || "—"}</td><td>{c.license}</td><td><a href={c.page} target="_blank" rel="noreferrer">{c.source.replace("openverse:", "")}</a></td></tr>
              ))}
            </tbody>
          </table>
        </Modal>
      )}
    </>
  );
}

interface DiagInfo {
  cpu: string; cores: number; ramGb: number; freeGb: number; os: string; orders: number; open: number; dbBytes: number; inMemory: number;
  appMb: number; uptimeMin: number;
  amal: { median: number; max: number; count: number } | null; hisobot: { median: number; max: number; count: number } | null; chop: { median: number; max: number; count: number } | null;
}

/** Kompyuter va dastur tezligi — muammo bo‘lsa shu ekran rasmini dasturchiga yuboring */
function Diag() {
  const [d, setD] = useState<DiagInfo | null>(null);
  useEffect(() => {
    const load = () => call<DiagInfo>("diag:get").then(setD).catch(() => {});
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);
  if (!d) return <div className="card">Yuklanmoqda…</div>;
  const ms = (x: DiagInfo["amal"]) => (x ? `${x.median} ms (eng sekini ${x.max} ms, ${x.count} marta)` : "hali o‘lchanmadi");
  const verdict = !d.amal ? "" : d.amal.median < 30 ? "A'lo — bosilishi bilan bajariladi" : d.amal.median < 100 ? "Yaxshi" : "Sekin — rasmni dasturchiga yuboring";
  return (
    <div className="card form">
      <h2>Tizim holati</h2>
      <p className="muted small">Muammo bo‘lsa, shu ekranni rasmga olib dasturchiga yuboring.</p>
      <h3>Kompyuter</h3>
      <div className="rrow"><span>Protsessor</span><b>{d.cpu} · {d.cores} yadro</b></div>
      <div className="rrow"><span>Operativ xotira (RAM)</span><b>{d.ramGb} GB (bo‘sh: {d.freeGb} GB)</b></div>
      <div className="rrow"><span>Windows</span><b>{d.os}</b></div>
      <h3>Dastur</h3>
      <div className="rrow"><span>Har bosish (taom qo‘shish, + / −)</span><b>{ms(d.amal)}</b></div>
      {verdict && <div className="rrow"><span>Baho</span><b className={d.amal && d.amal.median >= 100 ? "red" : "green"}>{verdict}</b></div>}
      <div className="rrow"><span>Hisobot tayyorlash</span><b>{ms(d.hisobot)}</b></div>
      <div className="rrow"><span>Chek chop etish</span><b>{ms(d.chop)}</b></div>
      <div className="rrow"><span>Dastur egallagan xotira</span><b>{d.appMb} MB</b></div>
      <div className="rrow"><span>Ishlab turibdi</span><b>{d.uptimeMin} daqiqa</b></div>
      <h3>Ma'lumotlar bazasi</h3>
      <div className="rrow"><span>Jami buyurtmalar</span><b>{d.orders} (ochiq: {d.open})</b></div>
      <div className="rrow"><span>Ekranda (oxirgi 24 soat)</span><b>{d.inMemory}</b></div>
      <div className="rrow"><span>Baza hajmi</span><b>{(d.dbBytes / 1048576).toFixed(1)} MB</b></div>
    </div>
  );
}

const FIELD_GROUPS: { title: string; items: [ReceiptField, string][] }[] = [
  { title: "Yuqori qism", items: [["name", "Restoran nomi"], ["address", "Manzil"], ["phone", "Telefon"]] },
  { title: "Buyurtma ma'lumotlari", items: [["orderNo", "Buyurtma raqami"], ["opened", "Ochilgan vaqt"], ["closed", "Yopilgan vaqt"], ["type", "Buyurtma turi"], ["table", "Zal va stol"], ["waiter", "Ofitsiant"], ["cashier", "Kassir"], ["customer", "Mijoz (ism, telefon, manzil)"], ["orderNote", "Buyurtma izohi"]] },
  { title: "Taomlar", items: [["colHeader", "Ustun sarlavhalari"], ["unitPrice", "Bitta narxi ustuni"], ["lineNotes", "Taom izohlari"]] },
  { title: "Pastki qism", items: [["subtotal", "Mahsulotlar summasi"], ["payments", "To‘lov turlari"], ["change", "Qaytim"], ["unpaidMark", "«To‘lanmagan hisob» yozuvi"], ["footer", "Katta yozuv"], ["note", "Qo‘shimcha yozuv"]] },
];

/** Rasmni chek uchun kichraytirib oq-qora qiladi */
function toReceiptLogo(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const w = 384, h = Math.round((img.height / img.width) * w);
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const g = c.getContext("2d")!;
      g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
      g.drawImage(img, 0, 0, w, h);
      const px = g.getImageData(0, 0, w, h);
      for (let i = 0; i < px.data.length; i += 4) {
        const v = px.data[i] * 0.3 + px.data[i + 1] * 0.59 + px.data[i + 2] * 0.11;
        px.data[i] = px.data[i + 1] = px.data[i + 2] = v;
      }
      g.putImageData(px, 0, 0);
      URL.revokeObjectURL(img.src);
      res(c.toDataURL("image/png"));
    };
    img.onerror = () => rej(new Error("Rasm ochilmadi"));
    img.src = URL.createObjectURL(file);
  });
}

/** Chek muharriri: har bir qatorni yoqish/o‘chirish, shriftlar, logotip, QR — o‘ngda jonli ko‘rinish */
function ReceiptEditor({ ctx }: { ctx: Ctx }) {
  const st = ctx.s.settings;
  const save = useSave();
  const toast = useToast();
  const [t, setT] = useState({ restaurantName: st.restaurantName, address: st.address, phone: st.phone, receiptFooter: st.receiptFooter, receiptNote: st.receiptNote, paperWidth: st.paperWidth });
  const [r, setR] = useState<ReceiptCfg>(st.receipt);
  const [view, setView] = useState<"receipt" | "precheck" | "kitchen">("receipt");
  const set = (p: Partial<ReceiptCfg>) => setR({ ...r, ...p });
  const sample = useMemo(() => sampleOrder(), []);
  const html = useMemo(() => {
    const d = { settings: { ...st, ...t, receipt: r } };
    return view === "kitchen" ? kitchenHtml(d, sample, sample.checks[0].lines, "SHASHLIKXONA") : receiptHtml(d, sample, sample.checks, view === "receipt", 0);
  }, [st, t, r, view, sample]);
  const dirty = JSON.stringify(r) !== JSON.stringify(st.receipt) || (Object.keys(t) as (keyof typeof t)[]).some((k) => t[k] !== st[k]);
  const Size = ({ label, k, min, max }: { label: string; k: "titleSize" | "bodySize" | "totalSize" | "footerSize" | "kitchenSize" | "qrSize" | "logoWidth"; min: number; max: number }) => (
    <div className="size-row">
      <span>{label}</span>
      <button className="btn sm" onClick={() => set({ [k]: Math.max(min, r[k] - 1) })}>−</button>
      <b>{r[k]}</b>
      <button className="btn sm" onClick={() => set({ [k]: Math.min(max, r[k] + 1) })}>+</button>
    </div>
  );
  return (
    <div className="receipt-editor">
      <div className="card form re-left">
        <h2>Chek ko‘rinishi</h2>
        <h3>Yozuvlar</h3>
        <div className="grid2">
          <label><span className="lbl">Restoran nomi</span><input className="input" value={t.restaurantName} onChange={(e) => setT({ ...t, restaurantName: e.target.value })} /></label>
          <label><span className="lbl">Telefon</span><input className="input" value={t.phone} onChange={(e) => setT({ ...t, phone: e.target.value })} /></label>
          <label className="full"><span className="lbl">Manzil</span><input className="input" value={t.address} onChange={(e) => setT({ ...t, address: e.target.value })} /></label>
          <label className="full"><span className="lbl">Katta yozuv (pastda)</span><input className="input" value={t.receiptFooter} onChange={(e) => setT({ ...t, receiptFooter: e.target.value })} placeholder="XARIDINGIZ UCHUN RAXMAT!" /></label>
          <label className="full"><span className="lbl">Qo‘shimcha yozuv</span><input className="input" value={t.receiptNote} onChange={(e) => setT({ ...t, receiptNote: e.target.value })} placeholder="Bizda xizmat haqi yo‘q · +998 __ ___ __ __" /></label>
          <div className="full seg-row"><span className="lbl">Qog‘oz kengligi</span>
            <div className="seg">{([80, 58] as const).map((w) => <button key={w} className={t.paperWidth === w ? "on" : ""} onClick={() => setT({ ...t, paperWidth: w })}>{w} mm</button>)}</div>
          </div>
        </div>
        {FIELD_GROUPS.map((g) => (
          <div key={g.title}>
            <h3>{g.title}</h3>
            <div className="toggles">
              {g.items.map(([k, label]) => (
                <label key={k} className={`tgl ${r.fields[k] ? "on" : ""}`}>
                  <input type="checkbox" checked={r.fields[k]} onChange={(e) => set({ fields: { ...r.fields, [k]: e.target.checked } })} /> {label}
                </label>
              ))}
            </div>
          </div>
        ))}
        <h3>Shrift o‘lchamlari</h3>
        <Size label="Restoran nomi" k="titleSize" min={12} max={34} />
        <Size label="Asosiy matn" k="bodySize" min={9} max={18} />
        <Size label="Jami summa" k="totalSize" min={12} max={34} />
        <Size label="Katta yozuv" k="footerSize" min={10} max={30} />
        <Size label="Oshxona/shashlik cheki" k="kitchenSize" min={12} max={30} />
        <div className="toggles">
          <label className={`tgl ${r.kitchenWaiter ? "on" : ""}`}><input type="checkbox" checked={r.kitchenWaiter} onChange={(e) => set({ kitchenWaiter: e.target.checked })} /> Oshxona chekida ofitsiant</label>
          <label className={`tgl ${r.kitchenTime ? "on" : ""}`}><input type="checkbox" checked={r.kitchenTime} onChange={(e) => set({ kitchenTime: e.target.checked })} /> Oshxona chekida vaqt</label>
        </div>
        <h3>Logotip</h3>
        <div className="logo-row">
          {r.logo ? <img src={r.logo} alt="" /> : <span className="muted small">Logotip yo‘q</span>}
          <label className="btn sm">Rasm tanlash<input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) toReceiptLogo(f).then((logo) => set({ logo })).catch((x) => toast(x.message, "err")); e.target.value = ""; }} /></label>
          {r.logo && <button className="btn sm" onClick={() => set({ logo: "" })}>Olib tashlash</button>}
        </div>
        {r.logo && <Size label="Logotip kengligi, %" k="logoWidth" min={20} max={100} />}
        <h3>QR kodlar (chek oxirida)</h3>
        <p className="muted small">Ikkalasi yoqilsa — yonma-yon chiqadi. Har birini alohida o‘chirish mumkin.</p>
        {([["qrTelegram", "Telegram bot", "https://t.me/cafe_dostlik_bot"], ["qrInstagram", "Instagram sahifa", "https://instagram.com/..."]] as const).map(([k, label, ph]) => (
          <div key={k} className="qr-slot">
            <label className={`tgl ${r[k].on ? "on" : ""}`}><input type="checkbox" checked={r[k].on} onChange={(e) => set({ [k]: { ...r[k], on: e.target.checked } })} /> {label}</label>
            {r[k].on && (
              <div className="grid2">
                <label className="full"><span className="lbl">Havola</span><input className="input" value={r[k].url} onChange={(e) => set({ [k]: { ...r[k], url: e.target.value } })} placeholder={ph} /></label>
                <label className="full"><span className="lbl">QR ostidagi yozuv</span><input className="input" value={r[k].text} onChange={(e) => set({ [k]: { ...r[k], text: e.target.value } })} /></label>
                {!r[k].url.trim() && <p className="full red small">Havolani yozing — aks holda QR chiqmaydi</p>}
              </div>
            )}
          </div>
        ))}
        {(r.qrTelegram.on || r.qrInstagram.on) && <Size label="QR o‘lchami, mm" k="qrSize" min={15} max={45} />}
        <div className="form-foot">
          <button className="btn" onClick={() => setR({ ...DEFAULT_RECEIPT, logo: r.logo, qrTelegram: r.qrTelegram, qrInstagram: r.qrInstagram })}>Standartga qaytarish</button>
          <button className="btn" onClick={() => call("print:sample", view).then(() => toast("Namuna chek printerga yuborildi")).catch((e) => toast(e.message, "err"))} disabled={dirty} title={dirty ? "Avval saqlang" : ""}>Namunani chop etish</button>
          <button className="btn primary" disabled={!dirty} onClick={() => save({ ...t, receipt: r })}>Saqlash</button>
        </div>
      </div>
      <div className="re-right">
        <div className="seg">
          <button className={view === "receipt" ? "on" : ""} onClick={() => setView("receipt")}>To‘lov cheki</button>
          <button className={view === "precheck" ? "on" : ""} onClick={() => setView("precheck")}>Hisob</button>
          <button className={view === "kitchen" ? "on" : ""} onClick={() => setView("kitchen")}>Shashlikxona</button>
        </div>
        <div className={`paper w${t.paperWidth}`}><iframe title="chek" srcDoc={html} onLoad={(e) => { const f = e.currentTarget; f.style.height = "0px"; const h = f.contentDocument?.body.scrollHeight; f.style.height = (h ? h + 4 : 300) + "px"; }} /></div>
        {dirty && <p className="muted small c">O‘zgarishlar hali saqlanmagan</p>}
      </div>
    </div>
  );
}

const OWNER_URL = "https://dostlik-res.netlify.app/egasi/";
const APK_URL = "https://github.com/arziqulovs96/shoxrux-aka-restorani/releases/download/ilova/Dostlik-Egasi.apk";

/** Egasi ilovasi bilan bog‘lash: savdo saytga yuboriladi, ilovadagi menyu o‘zgarishlari kassaga keladi */
function OwnerTab() {
  const toast = useToast();
  const [st, setSt] = useState<CloudStatus | null>(null);
  const [f, setF] = useState({ email: "", password: "" });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    call<CloudStatus>("cloud:status").then(setSt).catch(() => {});
    return onCloud(setSt);
  }, []);
  const login = () => {
    setBusy(true);
    call<CloudStatus>("cloud:login", f.email, f.password)
      .then((s) => { setSt(s); setF({ email: "", password: "" }); toast("Ulandi — savdo ilovaga yuborilmoqda"); })
      .catch((e) => toast(e.message, "err"))
      .finally(() => setBusy(false));
  };
  if (!st) return <div className="card">Yuklanmoqda…</div>;
  return (
    <div className="card form">
      <h2>Egasi ilovasi</h2>
      <p className="muted">Kassadagi savdo, hisobotlar va menyu egasining telefonida ko‘rinadi. Ilovada menyuni o‘zgartirsangiz (narx, vaqtincha o‘chirish, yangi taom) — kassaga o‘zi keladi.</p>
      {!st.connected ? (
        <>
          <h3>Ulash</h3>
          <p className="muted small">Saytning admin paneliga kiradigan email va parolni kiriting. Parol kassada saqlanmaydi.</p>
          <div className="grid2">
            <label><span className="lbl">Email</span><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="off" /></label>
            <label><span className="lbl">Parol</span><input className="input" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} onKeyDown={(e) => e.key === "Enter" && login()} /></label>
          </div>
          <div className="form-foot"><button className="btn primary" disabled={busy} onClick={login}>{busy ? "Ulanmoqda…" : "Ulash"}</button></div>
        </>
      ) : (
        <>
          <div className="rrow"><span>Holat</span><b className={st.error ? "red" : "green"}>{st.error ? st.error : st.syncing ? "Yuborilmoqda…" : "Ulangan"}</b></div>
          <div className="rrow"><span>Akkaunt</span><b>{st.email}</b></div>
          <div className="rrow"><span>Oxirgi yuborish</span><b>{st.lastSync ? hhmm(st.lastSync) : "—"}</b></div>
          {st.applied > 0 && <div className="rrow"><span>Ilovadan kelgan o‘zgarishlar</span><b>{st.applied} ta qo‘llandi</b></div>}
          <p className="muted small">Har 2 daqiqada va har to‘lovdan keyin o‘zi yuboradi. Internet bo‘lmasa — kassa odatdagidek ishlayveradi, internet kelganda yuboradi.</p>
          <div className="form-foot">
            <button className="btn" onClick={() => call("cloud:logout").then(() => toast("Uzildi"))}>Uzish</button>
            <button className="btn primary" disabled={st.syncing} onClick={() => call("cloud:sync").catch((e) => toast(e.message, "err"))}>Hozir yuborish</button>
          </div>
        </>
      )}
      <h3>Telefonga o‘rnatish</h3>
      <div className="owner-qr">
        <div><div dangerouslySetInnerHTML={{ __html: qrSvg(APK_URL, 34) }} /><b>Android</b><span className="muted small">Skanerlang → APK’ni o‘rnating</span></div>
        <div><div dangerouslySetInnerHTML={{ __html: qrSvg(OWNER_URL, 34) }} /><b>iPhone</b><span className="muted small">Safari’da oching → «Ulashish» → «Bosh ekranga qo‘shish»</span></div>
      </div>
    </div>
  );
}
