// Firestore (Firebase Admin) bilan saqlash — saytning backendida ishlatiladi.
// Kolleksiyalar: kassa_days/{YYYY-MM-DD}, kassa_meta/live, kassa_meta/menu, kassa_cmds/{id}
import type { Firestore } from "firebase-admin/firestore";
import type { CmdRecord, DayDoc, LiveDoc, MenuDoc } from "../src/shared/owner";
import type { Storage } from "./core";

const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v)); // undefined maydonlarni olib tashlaydi

export function firestoreStorage(db: Firestore): Storage {
  const days = db.collection("kassa_days");
  const meta = db.collection("kassa_meta");
  const cmds = db.collection("kassa_cmds");
  return {
    async putDays(docs) {
      const b = db.batch();
      for (const d of docs) b.set(days.doc(d.day), clean(d));
      await b.commit();
    },
    async getDays(from, to) {
      const s = await days.where("day", ">=", from).where("day", "<=", to).get();
      return s.docs.map((x) => x.data() as DayDoc);
    },
    async putLive(d) { await meta.doc("live").set(clean(d)); },
    async getLive() { const s = await meta.doc("live").get(); return s.exists ? (s.data() as LiveDoc) : null; },
    async putMenu(m) { await meta.doc("menu").set(clean(m)); },
    async getMenu() { const s = await meta.doc("menu").get(); return s.exists ? (s.data() as MenuDoc) : null; },
    async addCmd(r) { await cmds.doc(r.id).set(clean(r)); },
    async listCmds({ status, limit }) {
      const s = status ? await cmds.where("status", "==", status).limit(limit).get() : await cmds.orderBy("at", "desc").limit(limit).get();
      return s.docs.map((x) => {
        const c = x.data() as CmdRecord;
        // ro‘yxatda katta rasmni qaytarmaymiz (kassaga esa kerak — status "new")
        if (!status && c.type === "product.save" && c.payload.photo) c.payload = { ...c.payload, photo: undefined };
        return c;
      });
    },
    async updateCmd(id, patch) {
      const ref = cmds.doc(id);
      const s = await ref.get();
      if (!s.exists) return;
      const c = s.data() as CmdRecord;
      const next = { ...c, ...patch } as CmdRecord;
      // qo‘llangandan keyin rasm bazada saqlanmaydi (kassada bor)
      if (patch.status && patch.status !== "new" && next.type === "product.save" && next.payload.photo) next.payload = { ...next.payload, photo: undefined };
      await ref.set(clean(next));
    },
  };
}
