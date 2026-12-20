// Kassa dasturining umumiy turlari (main va oyna ikkalasi ham ishlatadi)

export type Role = "admin" | "kassir" | "ofitsiant";
export type OrderType = "zal" | "olib" | "yetkaz";
/** "karta" — eski versiyadan qolgan nom (Terminal deb ko‘rsatiladi) */
export type PayMethod = "naqd" | "terminal" | "qr" | "click" | "payme" | "qarz" | "karta";

export interface Staff {
  id: string;
  name: string;
  role: Role;
  pin: string;
  active: boolean;
}

export interface Hall {
  id: string;
  name: string;
  tables: number;
}

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
  /** "site" — sayt admin panelidan; "local" — faqat kassada qo‘shilgan */
  source: "site" | "local";
  /** "Tasdiqlash"da qayerga chek chiqadi: hech qayerga / shashlikxona / oshxona */
  print?: "none" | "shashlik" | "kitchen";
}

export interface Product {
  id: string;
  categoryId: string;
  name: string;
  price: number;
  /** Rasm manzili (sayt) yoki kassa papkasidagi fayl */
  image: string | null;
  sortOrder: number;
  source: "site" | "local";
  /** Birlik: dona, porsiya, kg ... */
  unit: string;
}

export interface Line {
  id: string;
  productId: string;
  name: string;
  price: number;
  qty: number;
  /** Oshxonaga yuborilgan miqdor */
  sent: number;
  note: string;
}

export interface Payment {
  method: PayMethod;
  amount: number;
}

export interface Check {
  id: string;
  name: string;
  lines: Line[];
  paid: boolean;
  payments: Payment[];
  paidAt: string | null;
  total: number;
  /** To‘lovni qabul qilgan kassir */
  paidBy?: string;
}

export interface Order {
  id: string;
  no: number;
  type: OrderType;
  hallId: string | null;
  table: number | null;
  waiterId: string;
  waiterName: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  status: "open" | "paid" | "cancelled";
  serviceRate: number;
  discount: number;
  checks: Check[];
  customer: { name: string; phone: string; address: string };
  cancelReason: string;
  /** Buyurtmaga izoh (masalan, "2-qavatga") */
  note?: string;
}

export interface Debt {
  id: string;
  orderId: string;
  orderNo: number;
  amount: number;
  customerName: string;
  phone: string;
  reason: string;
  createdAt: string;
  cashierName: string;
  paidAt: string | null;
  paidMethod: PayMethod | null;
  paidBy: string;
}

export interface CashEntry {
  id: string;
  type: "kirim" | "chiqim";
  amount: number;
  note: string;
  at: string;
  staffName: string;
}

export interface Settings {
  restaurantName: string;
  address: string;
  phone: string;
  serviceRate: number;
  /** Xizmat haqi olib ketish/yetkazishda ham olinadimi */
  serviceOnTakeaway: boolean;
  apiUrl: string;
  receiptFooter: string;
  receiptPrinter: string;
  kitchenPrinter: string;
  paperWidth: 58 | 80;
  printOnPay: boolean;
  printKitchen: boolean;
  zoom: number;
  halls: Hall[];
  /** Kirish ekrani foni: "photo:zal", "color:#123456", "grad:a,b" yoki rasm manzili */
  startBackground: string;
  /** Chek ostidagi katta yozuv (telefonlar va h.k.) */
  receiptNote: string;
  /** Shashlikxona printeri */
  shashlikPrinter: string;
  /** Menyuni saytdan olish (o‘chiq — menyu faqat kassada) */
  siteSync: boolean;
  /** Ekran klaviaturasi (sensorli kassa uchun) */
  osk?: boolean;
  /** Maxfiy kod: qaysi bo‘limlar kod bilan ochiladi (kod ekranga yuborilmaydi) */
  lock: { code: string; settings: boolean; reports: boolean };
  /** Chek ko‘rinishi (Sozlamalar → Chek) */
  receipt: ReceiptCfg;
}

/** Chekda nima chiqishi — har biri yoqib/o‘chiriladi */
export type ReceiptField =
  | "name" | "address" | "phone" | "orderNo" | "opened" | "closed" | "type" | "table" | "waiter" | "cashier"
  | "customer" | "orderNote" | "lineNotes" | "colHeader" | "unitPrice" | "subtotal" | "payments" | "change" | "unpaidMark" | "footer" | "note";

export interface QrSlot { on: boolean; url: string; text: string }

export interface ReceiptCfg {
  fields: Record<ReceiptField, boolean>;
  /** Shrift o‘lchamlari (px, 80 mm qog‘oz uchun; 58 mm da avtomatik kichrayadi) */
  titleSize: number;
  bodySize: number;
  totalSize: number;
  footerSize: number;
  /** Logotip (oq-qora rasm, data URL) — bo‘sh bo‘lsa chiqmaydi */
  logo: string;
  logoWidth: number; // qog‘oz kengligining foizi
  /** Eski bitta QR (1.4) — Telegram'ga ko‘chiriladi */
  qr?: boolean;
  qrUrl?: string;
  qrText?: string;
  qrSize: number; // mm
  /** Chek oxiridagi QR kodlar — har biri alohida yoqiladi */
  qrTelegram: QrSlot;
  qrInstagram: QrSlot;
  /** Oshxona/shashlik cheki */
  kitchenSize: number;
  kitchenWaiter: boolean;
  kitchenTime: boolean;
}

export interface Data {
  version: 1;
  settings: Settings;
  staff: Staff[];
  site: { categories: Category[]; products: Product[]; syncedAt: string | null; error: string | null };
  local: { categories: Category[]; products: Product[] };
  /** Kassaga mahalliy narx (saytdagidan farqli bo‘lsa) */
  priceOverrides: Record<string, number>;
  stoplist: string[];
  orders: Order[];
  cash: CashEntry[];
  debts: Debt[];
  /** Oxirgi kirganlar (kirish ekranida "Yaqinda") */
  recent: string[];
  counter: number;
  /** Qaysi standart menyu o‘rnatilgan (Zim-Zim menyusi) */
  menuSeed?: number;
  /** Menyuga internetdan rasmlar qo‘shilgan versiya */
  menuImages?: number;
}

/** Oynaga yuboriladigan holat (PIN kodlarsiz) */
export interface PublicState extends Omit<Data, "staff"> {
  staff: Omit<Staff, "pin">[];
  appVersion: string;
  /** "dostlik" — Do‘stlik oshxonasi; "generic" — boshqa restoranlar uchun */
  brand: "dostlik" | "generic";
}

export interface UpdateState {
  phase: "idle" | "checking" | "available" | "downloading" | "ready" | "none" | "error";
  version?: string;
  notes?: string;
  percent?: number;
  transferred?: number;
  total?: number;
  speed?: number;
  error?: string;
}

export interface PrinterInfo {
  name: string;
  displayName: string;
  isDefault: boolean;
}
