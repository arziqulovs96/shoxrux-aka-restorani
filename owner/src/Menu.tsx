import { useCallback, useEffect, useMemo, useState } from "react";
import type { Cmd, CmdRecord, MenuDoc } from "../../src/shared/owner";
import { api } from "./api";
import { ago, ErrorBox, Icon, Loading, Sheet, som, toast } from "./ui";

type Prod = MenuDoc["products"][number];
type Cat = MenuDoc["categories"][number];
const PRINT: Record<Cat["print"], string> = { none: "Chek chiqmaydi", shashlik: "Shashlikxona printeri", kitchen: "Oshxona printeri" };

const img = (p: Prod) => p.thumb || (p.image && (p.image.startsWith("menu/") || p.image.startsWith("https://")) ? p.image : null);

/** Telefondagi rasmni kichraytiradi (≤ 900 px, JPEG) */
function shrink(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, 900 / Math.max(im.width, im.height));
      const c = document.createElement("canvas");
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(im.src);
      let q = 0.82, out = c.toDataURL("image/jpeg", q);
      while (out.length > 420_000 && q > 0.4) { q -= 0.1; out = c.toDataURL("image/jpeg", q); }
      res(out);
    };
    im.onerror = () => rej(new Error("Rasmni ochib bo‘lmadi"));
    im.src = URL.createObjectURL(file);
  });
}

/** Menyu boshqaruvi: narx, nom, rasm, vaqtincha o‘chirish, o‘chirish, chek yo‘nalishi */
export function Menu(_: { canEdit: boolean }) {
  const [m, setM] = useState<MenuDoc | null | undefined>(undefined);
  const [err, setErr] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Prod | "new" | null>(null);
  const [cats, setCats] = useState(false);
  const [cmds, setCmds] = useState<CmdRecord[]>([]);
  const pending = cmds.filter((c) => c.status === "new");

  const load = useCallback(() => {
    setErr("");
    Promise.all([api.menu(), api.cmds()]).then(([a, b]) => { setM(a); setCmds(b); }).catch((e) => setErr(e.message));
  }, []);
  useEffect(load, [load]);
  // kassa qabul qilguncha holatni kuzatish
  useEffect(() => {
    if (!pending.length) return;
    const t = setInterval(() => {
      api.cmds().then((b) => {
        const done = b.filter((c) => pending.some((p) => p.id === c.id) && c.status !== "new");
        for (const c of done) if (c.status === "error") toast(`Kassa qabul qilmadi: ${c.error}`, "err");
        if (done.length) { toast("Kassa o‘zgarishlarni qabul qildi"); api.menu().then(setM).catch(() => {}); }
        setCmds(b);
      }).catch(() => {});
    }, 8000);
    return () => clearInterval(t);
  }, [pending.length]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Buyruq yuboriladi va ekranda darhol ko‘rinadi */
  const send = async (cmd: Cmd, local: (d: MenuDoc) => MenuDoc) => {
    const c = await api.send(cmd);
    setCmds((l) => [c, ...l]);
    setM((d) => (d ? local(structuredClone(d)) : d));
    toast("Yuborildi — kassa 2 daqiqa ichida qabul qiladi");
  };

  const list = useMemo(() => (m?.products ?? []).filter((p) => (cat === "all" || (cat === "stop" ? p.stopped : p.categoryId === cat)) && (!q || p.name.toLowerCase().includes(q.toLowerCase()))), [m, cat, q]);
  const stopped = (m?.products ?? []).filter((p) => p.stopped).length;

  if (err) return <div className="page"><ErrorBox error={err} retry={load} /></div>;
  if (m === undefined) return <div className="page"><Loading /></div>;
  if (!m) return <div className="page"><div className="empty">Kassa hali menyuni yubormagan. Kassada Sozlamalar → Egasi ilovasi bo‘limidan ulang.</div></div>;

  const toggleStop = (p: Prod) =>
    send({ type: "product.stop", payload: { id: p.id, stopped: !p.stopped } }, (d) => { d.products.find((x) => x.id === p.id)!.stopped = !p.stopped; return d; }).catch((e) => toast(e.message, "err"));

  return (
    <div className="page">
      <div className="title-row">
        <h1 className="page-title">Menyu</h1>
        <button className="btn sm" onClick={() => setCats(true)}><Icon name="folder" size={18} /> Bo‘limlar</button>
      </div>
      {pending.length > 0 && <div className="pending"><span className="spin" /> {pending.length} ta o‘zgarish kassaga yetib borishi kutilmoqda</div>}
      <label className="search"><Icon name="search" size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Taom qidirish" /></label>
      <div className="chips scroll">
        <button className={`chip ${cat === "all" ? "on" : ""}`} onClick={() => setCat("all")}>Hammasi ({m.products.length})</button>
        {stopped > 0 && <button className={`chip warn ${cat === "stop" ? "on" : ""}`} onClick={() => setCat("stop")}>Sotuvda yo‘q ({stopped})</button>}
        {m.categories.map((c) => <button key={c.id} className={`chip ${cat === c.id ? "on" : ""}`} onClick={() => setCat(c.id)}>{c.name}</button>)}
      </div>
      <div className="plist">
        {list.map((p) => (
          <div key={p.id} className={`pitem ${p.stopped ? "stopped" : ""}`}>
            <button className="pmain" onClick={() => setEdit(p)}>
              {img(p) ? <img src={img(p)!} alt="" loading="lazy" /> : <span className="noimg">{p.name.slice(0, 1)}</span>}
              <span><b>{p.name}</b><small>{som(p.price)} so‘m{p.stopped ? " · vaqtincha yo‘q" : ""}</small></span>
            </button>
            <label className="switch" aria-label="Sotuvda">
              <input type="checkbox" checked={!p.stopped} onChange={() => toggleStop(p)} />
              <i />
            </label>
          </div>
        ))}
        {!list.length && <div className="empty">Topilmadi</div>}
      </div>
      <p className="muted small c">Kassa menyuni yangilagan: {ago(m.updatedAt)} · Tugma — sotuvda bor/yo‘q</p>
      <button className="fab" onClick={() => setEdit("new")} aria-label="Yangi taom"><Icon name="plus" size={28} /></button>

      {edit && <EditProduct menu={m} p={edit === "new" ? null : edit} defCat={cat !== "all" && cat !== "stop" ? cat : m.categories[0]?.id} onClose={() => setEdit(null)} send={send} />}
      {cats && <Categories menu={m} onClose={() => setCats(false)} send={send} />}
    </div>
  );
}

type Send = (cmd: Cmd, local: (d: MenuDoc) => MenuDoc) => Promise<void>;

function EditProduct({ menu, p, defCat, onClose, send }: { menu: MenuDoc; p: Prod | null; defCat?: string; onClose: () => void; send: Send }) {
  const [f, setF] = useState({ name: p?.name ?? "", price: p ? String(p.price) : "", categoryId: p?.categoryId ?? defCat ?? "", unit: p?.unit ?? "" });
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const preview = photo ?? (p ? img(p) : null);
  const price = Number(f.price.replace(/\s/g, ""));
  const save = async () => {
    if (!f.name.trim()) return toast("Nomini yozing", "err");
    if (!(price > 0)) return toast("Narxini yozing", "err");
    if (!f.categoryId) return toast("Bo‘limni tanlang", "err");
    setBusy(true);
    try {
      await send(
        { type: "product.save", payload: { id: p?.id, categoryId: f.categoryId, name: f.name.trim(), price, unit: f.unit, ...(photo ? { photo } : {}) } },
        (d) => {
          const v = { categoryId: f.categoryId, name: f.name.trim(), price, unit: f.unit, ...(photo ? { thumb: photo } : {}) };
          const ex = p && d.products.find((x) => x.id === p.id);
          if (ex) Object.assign(ex, v);
          else d.products.push({ id: "yangi-" + Date.now(), image: null, stopped: false, ...v });
          return d;
        },
      );
      onClose();
    } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await send({ type: "product.delete", payload: { id: p!.id } }, (d) => ({ ...d, products: d.products.filter((x) => x.id !== p!.id) }));
      onClose();
    } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  };
  return (
    <Sheet title={p ? "Taomni tahrirlash" : "Yangi taom"} onClose={onClose}>
      <label className="photo">
        {preview ? <img src={preview} alt="" /> : <span><Icon name="camera" size={34} />Rasm qo‘shish</span>}
        <input type="file" accept="image/*" hidden onChange={(e) => { const x = e.target.files?.[0]; if (x) shrink(x).then(setPhoto).catch((er) => toast(er.message, "err")); }} />
        {preview && <em><Icon name="camera" size={16} /> Rasmni almashtirish</em>}
      </label>
      <label className="field"><span>Nomi</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="field"><span>Narxi, so‘m</span><input inputMode="numeric" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value.replace(/[^\d]/g, "") })} /></label>
      {price > 0 && <p className="muted small">{som(price)} so‘m</p>}
      <div className="field"><span>Bo‘lim</span>
        <div className="cat-pick">
          {menu.categories.map((c) => <button key={c.id} type="button" className={`chip ${f.categoryId === c.id ? "on" : ""}`} onClick={() => setF({ ...f, categoryId: c.id })}>{c.name}</button>)}
        </div>
      </div>
      <button className="btn primary wide" disabled={busy} onClick={save}>{busy ? "Yuborilmoqda…" : "Saqlash"}</button>
      {p && (!del
        ? <button className="btn danger-text wide" onClick={() => setDel(true)}><Icon name="trash" size={18} /> Menyudan o‘chirish</button>
        : <div className="confirm-del"><p>«{p.name}» menyudan butunlay o‘chiriladi. Vaqtincha olib qo‘yish uchun ro‘yxatdagi tugmani o‘chiring.</p>
            <div><button className="btn" onClick={() => setDel(false)}>Bekor</button><button className="btn danger" disabled={busy} onClick={remove}>O‘chirish</button></div></div>)}
    </Sheet>
  );
}

function Categories({ menu, onClose, send }: { menu: MenuDoc; onClose: () => void; send: Send }) {
  const [edit, setEdit] = useState<Cat | "new" | null>(null);
  const [f, setF] = useState<{ name: string; print: Cat["print"] }>({ name: "", print: "none" });
  const open = (c: Cat | "new") => { setEdit(c); setF(c === "new" ? { name: "", print: "none" } : { name: c.name, print: c.print }); };
  const save = () => {
    if (!f.name.trim()) return toast("Nomini yozing", "err");
    const id = edit !== "new" && edit ? edit.id : undefined;
    send({ type: "category.save", payload: { id, name: f.name.trim(), print: f.print } }, (d) => {
      const ex = id && d.categories.find((c) => c.id === id);
      if (ex) Object.assign(ex, f); else d.categories.push({ id: "yangi-" + Date.now(), ...f });
      return d;
    }).then(() => setEdit(null)).catch((e) => toast(e.message, "err"));
  };
  const remove = (c: Cat) => {
    const n = menu.products.filter((p) => p.categoryId === c.id).length;
    if (!confirm(`«${c.name}» bo‘limi${n ? ` va undagi ${n} ta taom` : ""} o‘chirilsinmi?`)) return;
    send({ type: "category.delete", payload: { id: c.id } }, (d) => ({ ...d, categories: d.categories.filter((x) => x.id !== c.id), products: d.products.filter((p) => p.categoryId !== c.id) }))
      .then(() => setEdit(null)).catch((e) => toast(e.message, "err"));
  };
  return (
    <Sheet title="Bo‘limlar" onClose={onClose}>
      {edit ? (
        <>
          <label className="field"><span>Nomi</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <span className="lbl">«Tasdiqlash» bosilganda chek qayerga chiqadi</span>
          <div className="radio">
            {(Object.keys(PRINT) as Cat["print"][]).map((k) => (
              <label key={k} className={f.print === k ? "on" : ""}><input type="radio" checked={f.print === k} onChange={() => setF({ ...f, print: k })} />{PRINT[k]}</label>
            ))}
          </div>
          <button className="btn primary wide" onClick={save}>Saqlash</button>
          {edit !== "new" && <button className="btn danger-text wide" onClick={() => remove(edit)}><Icon name="trash" size={18} /> Bo‘limni o‘chirish</button>}
          <button className="btn wide" onClick={() => setEdit(null)}>Orqaga</button>
        </>
      ) : (
        <>
          <div className="rows">
            {menu.categories.map((c) => (
              <button key={c.id} className="row" onClick={() => open(c)}>
                <span className="name">{c.name}<small className="muted"> · {menu.products.filter((p) => p.categoryId === c.id).length} ta</small></span>
                <span className={`tag ${c.print}`}>{PRINT[c.print]}</span>
              </button>
            ))}
          </div>
          <button className="btn primary wide" onClick={() => open("new")}><Icon name="plus" size={18} /> Yangi bo‘lim</button>
        </>
      )}
    </Sheet>
  );
}
