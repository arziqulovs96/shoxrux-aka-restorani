// Bitta kod — ikki xil dastur: Do‘stlik oshxonasi va boshqa restoranlar (nomi Sozlamalardan)
import emblem from "./assets/emblem.svg";
import plate from "./assets/plate.svg";
import type { PublicState } from "./shared/types";

type S = Pick<PublicState, "brand" | "settings">;
export const isGeneric = (s: S) => s.brand === "generic";
export const logoOf = (s: S) => (isGeneric(s) ? plate : emblem);
export const appNameOf = (s: S) => (isGeneric(s) ? "Restoran Kassa" : "Do‘stlik Kassa");
export const shortNameOf = (s: S) => (isGeneric(s) ? s.settings.restaurantName || "Restoran" : "Do‘stlik");
