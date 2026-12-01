// Ekran klaviaturasi — sensorli kassada jismoniy klaviatura bo‘lmasa matn kiritish uchun.
// Har qanday matn maydoniga bosilganda pastdan chiqadi.
import { useEffect, useRef, useState } from "react";
import { call, onState } from "./api";

type Field = HTMLInputElement | HTMLTextAreaElement;
const TEXT = new Set(["text", "email", "password", "search", "number", "tel", "url", ""]);
const isField = (el: EventTarget | null): el is Field =>
  (el instanceof HTMLInputElement && TEXT.has(el.type) && !el.readOnly && !el.disabled && el.dataset.osk !== "off") ||
  (el instanceof HTMLTextAreaElement && !el.readOnly && !el.disabled);

const ROWS = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "⌫"],
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p", "ʻ"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l", "-", "@"],
  ["⇧", "z", "x", "c", "v", "b", "n", "m", ",", ".", "_"],
];

function setValue(el: Field, v: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function type(el: Field, key: string) {
  let start: number | null = null, end: number | null = null;
  try { start = el.selectionStart; end = el.selectionEnd; } catch { /* email/number — tanlash yo‘q */ }
  const v = el.value;
  if (start === null || end === null) {
    setValue(el, key === "⌫" ? v.slice(0, -1) : v + key);
    return;
  }
  if (key === "⌫") {
    if (start === end && start === 0) return;
    const a = start === end ? start - 1 : start;
    setValue(el, v.slice(0, a) + v.slice(end));
    el.setSelectionRange(a, a);
  } else {
    setValue(el, v.slice(0, start) + key + v.slice(end));
    el.setSelectionRange(start + key.length, start + key.length);
  }
}

export function Keyboard() {
  const [on, setOn] = useState(true);
  const [field, setField] = useState<Field | null>(null);
  const [shift, setShift] = useState(false);
  const hide = useRef<number | null>(null);

  useEffect(() => {
    call<{ settings: { osk?: boolean } }>("state:get").then((s) => setOn(s.settings.osk !== false)).catch(() => {});
    return onState((s) => setOn((s as unknown as { settings: { osk?: boolean } }).settings.osk !== false));
  }, []);

  useEffect(() => {
    const fin = (e: FocusEvent) => {
      if (hide.current) { clearTimeout(hide.current); hide.current = null; }
      if (isField(e.target)) {
        setField(e.target);
        const el = e.target;
        setTimeout(() => {
          const r = el.getBoundingClientRect();
          if (r.bottom > window.innerHeight - 300) el.scrollIntoView({ block: "center", behavior: "smooth" });
        }, 50);
      }
    };
    const fout = () => { hide.current = window.setTimeout(() => { if (!isField(document.activeElement)) setField(null); }, 120); };
    document.addEventListener("focusin", fin);
    document.addEventListener("focusout", fout);
    return () => { document.removeEventListener("focusin", fin); document.removeEventListener("focusout", fout); };
  }, []);

  // maydon ekrandan yo‘qolsa (masalan, oyna yopilsa) klaviatura ham yopiladi
  useEffect(() => {
    if (!field) return;
    const t = setInterval(() => { if (!document.contains(field) || field.offsetParent === null) setField(null); }, 400);
    return () => clearInterval(t);
  }, [field]);

  useEffect(() => {
    const open = on && !!field;
    document.documentElement.classList.toggle("osk-open", open);
  }, [on, field]);

  if (!on || !field || !document.contains(field)) return null;
  const press = (k: string) => {
    if (k === "⇧") return setShift(!shift);
    type(field, shift && k.length === 1 ? k.toUpperCase() : k);
    if (shift) setShift(false);
  };
  const enter = () => {
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    if (field instanceof HTMLInputElement) field.form?.requestSubmit?.();
  };
  // tugma bosilganda maydondan fokus ketmasin
  const keep = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault();
  return (
    <div className="osk" onMouseDown={keep} onPointerDown={keep}>
      {ROWS.map((r, i) => (
        <div key={i} className="osk-row">
          {r.map((k) => (
            <button key={k} className={`osk-k ${k === "⌫" || k === "⇧" ? "wide" : ""} ${k === "⇧" && shift ? "on" : ""}`} onClick={() => press(k)}>
              {shift && k.length === 1 ? k.toUpperCase() : k}
            </button>
          ))}
        </div>
      ))}
      <div className="osk-row">
        <button className="osk-k" onClick={() => press("‘")}>‘</button>
        <button className="osk-k" onClick={() => press("/")}>/</button>
        <button className="osk-k" onClick={() => press(":")}>:</button>
        <button className="osk-k" onClick={() => press("+")}>+</button>
        <button className="osk-k space" onClick={() => press(" ")}>Bo‘sh joy</button>
        <button className="osk-k wide" onClick={enter}>Enter</button>
        <button className="osk-k wide done" onClick={() => { field.blur(); setField(null); }}>Yopish ✓</button>
      </div>
    </div>
  );
}
