import { CHECK_DIMENSIONS } from "./templateConfig";
import type { CheckTemplate } from "./templateRegistry";
import type { CheckData, CheckType } from "./checkTypes";
import { generateMicrLine, getMicrFontLine } from "./micrGenerator";
import { loadBusinessLayout } from "./businessLayout";

export const WIDTH = CHECK_DIMENSIONS.width;
export const HEIGHT = CHECK_DIMENSIONS.height;
export const TYPES: Record<CheckType, string> = { personal: "Personal check", business: "Business check", cashier: "Cashier’s check" };
type Alignment = "start" | "middle" | "end";
type Zone = "body" | "micr" | "microprint" | "warning";
type Common = { id: string; label: string; x: number; y: number; zone?: Zone };
type Context = { data: CheckData; number: number };
export type LayoutItem = Common & (
  | { kind: "text"; value: (c: Context) => string; sample: string; size: number; bold: boolean; align: Alignment }
  | { kind: "image"; field: "logoDataUrl" | "bankLogoDataUrl" | "signatureDataUrl"; width: number; height: number }
  | { kind: "line" | "box"; width: number; height: number }
);
export type Position = { x: number; y: number; visible: boolean; size: number; bold: boolean };
export type CheckLayout = Record<string, Position>;

const text = (id: string, label: string, sample: string, x: number, y: number, size = 11, bold = false, align: Alignment = "start", value: LayoutItemText["value"] = () => sample, zone?: Zone): LayoutItem =>
  ({ id, label, sample, x, y, size, bold, align, value, zone, kind: "text" });
type LayoutItemText = Extract<LayoutItem, { kind: "text" }>;
const field = (id: keyof CheckData & string, label: string, sample: string, x: number, y: number, size = 11, bold = false, align: Alignment = "start") =>
  text(id, label, sample, x, y, size, bold, align, ({ data }) => String(data[id] ?? ""));
const line = (id: string, label: string, x: number, y: number, width: number): LayoutItem =>
  ({ id, label, kind: "line", x, y, width, height: 0 });
const image = (id: string, label: string, field: Extract<LayoutItem, { kind: "image" }>["field"], x: number, y: number, width: number, height: number): LayoutItem =>
  ({ id, label, kind: "image", field, x, y, width, height });
const microprint = "AUTHORIZED CHECK  •  VOID IF ALTERED  •  ORIGINAL DOCUMENT  •  ".repeat(3);
const securityWarning = "ORIGINAL DOCUMENT — CONTAINS SECURITY FEATURES — DO NOT DUPLICATE OR ALTER";

export function layoutItems(type: CheckType): LayoutItem[] {
  const business = type === "business";
  const cashier = type === "cashier";
  const payerX = cashier ? 24 : business ? 36 : 18;
  const payerY = cashier ? 146 : business ? 36 : 26;
  const dateY = business ? 73 : cashier ? 78 : 66;
  const payeeX = business ? 36 : cashier ? 94 : 83;
  const payeeY = business ? 118 : cashier ? 106 : 106;
  const wordsY = business ? 135 : 126;
  const memoY = business ? 200 : cashier ? 193 : 190;
  const amountX = business ? 504 : 472;
  const signatureX = business ? 396 : 318;
  return [
    image("payer-logo", "Payer logo", "logoDataUrl", 18, cashier ? 57 : 66, 70, 24),
    image("bank-logo", "Bank logo", "bankLogoDataUrl", cashier ? 115 : 230, 22, 62, 28),
    image("signature", "Signature image", "signatureDataUrl", signatureX + 8, memoY - 29, 140, 26),
    field("accountHolderName", cashier ? "Remitter / purchaser" : "Payer name", "Harbor Office Supply", payerX, payerY, cashier ? 11 : 14, true),
    field("address", "Payer street address", "125 Example Avenue", payerX, payerY + 14),
    text("payer-city", "Payer city, state and ZIP", "Example City, NY 10001", payerX, payerY + 27, 10, false, "start",
      ({ data }) => [data.city, [data.state, data.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")),
    field("phone", "Phone", "555-0100", payerX, payerY + 38, 9),
    field("fax", "Fax", "555-0101", payerX + 115, payerY + 38, 9),
    field("bankName", "Bank name", "Sample Bank", type === "personal" ? 18 : 306, cashier ? 28 : business ? 36 : 152, cashier ? 18 : 13, true, type === "personal" ? "start" : "middle"),
    field("bankAddress", "Bank address", "10 Example Plaza", type === "personal" ? 18 : 306, cashier ? 46 : business ? 50 : 165, 10, false, type === "personal" ? "start" : "middle"),
    text("check-number", "Check number", "No. 1001", 576, cashier ? 28 : business ? 36 : 26, 14, true, "end",
      ({ number }) => (cashier ? "No. " : "") + String(number).padStart(cashier ? 6 : 4, "0")),
    text("fractional-routing", "Fractional routing", "00-0000 / 0", 576, 50, 9, false, "end", ({ data }) => {
      const r = data.routingNumber;
      return data.customFractionalRouting?.trim() || (r.length >= 9 ? r.slice(0, 2) + "-" + r.slice(2, 8) + " / " + r.slice(8) : "");
    }),
    line("date-line", "Date line", 496, dateY + 4, 80),
    line("payee-line", "Payee line", payeeX, payeeY + 2, 468 - payeeX),
    line("words-line", "Amount in words line", business ? 36 : 18, wordsY + 2, business ? 432 : 450),
    line("memo-line", "Memo line", 76, memoY + 2, 224),
    line("signature-line", "Signature line", signatureX, memoY + 2, 576 - signatureX),
    { id: "amount-box", label: "Amount box", kind: "box", x: amountX, y: 101, width: 576 - amountX, height: 21 },
    text("date-label", "Date label", "Date", 460, dateY, 10),
    text("payee-label", "Payee label", "Pay to the order of", business ? 36 : 18, payeeY - 12, 10),
    text("currency", "Currency symbol", "$", amountX + 4, 116, 13, true),
    text("dollars-label", "Dollars label", "Dollars", 474, wordsY, 10),
    text("memo-label", "Memo label", "Memo", business ? 36 : 18, memoY, 10),
    text("signature-label", "Signature label", "Authorized Signature", signatureX + 10, memoY + 12, 9),
    field("date", "Date value", "11/28/2026", 496, dateY, 10),
    field("payeeName", "Payee name", "Jordan Lee", payeeX, payeeY),
    field("payeeAddress", "Payee address", "42 Example Lane", 250, 155, 9),
    field("amountNumeric", "Numeric amount", "125.00", 568, 116, 14, true, "end"),
    field("amountWords", "Amount in words", "One hundred twenty-five and 00/100", business ? 36 : 18, wordsY),
    field("memoDefault", "Memo value", "Sample payment", 76, memoY),
    ...(cashier ? [
      text("cashier-title", "Cashier’s check title", "CASHIER'S CHECK", 306, 91, 16, true, "middle"),
      text("cashier-notice", "Bank notice", "Contact the issuing bank for replacement terms.", 320, 158, 8),
      line("bank-rule", "Bank header rule", 18, 66, 558),
    ] : []),
    text("microprint", "Microprint strip", microprint, 18, 224, 3.5, false, "start", undefined, "microprint"),
    text("micr", "MICR line", "A000000000A 000000 C001001C", type === "personal" ? 30 : 306, 240, 16, false, type === "personal" ? "start" : "middle",
      ({ data, number }) => getMicrFontLine(data.customMicrFormat || generateMicrLine(data.routingNumber, data.accountNumber, number)), "micr"),
    text("security-warning", "Security footer", securityWarning, 306, 249, 4, false, "middle", undefined, "warning"),
  ];
}

export function layoutItemsForTemplate(template: CheckTemplate): LayoutItem[] {
  return layoutItems(template.checkType).map(item => {
    const changes = template.design?.fields[item.id];
    if (!changes) return item;
    if (item.kind === "text") return { ...item, ...changes };
    return { ...item, x: changes.x ?? item.x, y: changes.y ?? item.y };
  });
}

export function moveItem(item: LayoutItem, x: number, y: number) {
  const width = item.kind === "text" ? 0 : item.width;
  const height = item.kind === "text" ? 0 : item.height;
  const [minY, maxY] = item.zone === "micr" ? [235, 243] : item.zone === "microprint" ? [218, 226] :
    item.zone === "warning" ? [245, 250] : [item.kind === "text" ? 8 : 0, 214 - height];
  return { x: Math.min(606 - width, Math.max(6, x)), y: Math.min(maxY, Math.max(minY, y)) };
}

export function defaultCheckLayout(items: LayoutItem[]): CheckLayout {
  return Object.fromEntries(items.map(item => [item.id, {
    ...moveItem(item, item.x, item.y), visible: true, size: item.kind === "text" ? item.size : 11, bold: item.kind === "text" && item.bold,
  }]));
}

const storageKey = (type: CheckType, designId?: string) => "2hchecks.layout.v2." + (designId ?? type);
export function loadLayout(type: CheckType, items: LayoutItem[], designId?: string): CheckLayout | null {
  const base = defaultCheckLayout(items);
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(type, designId)) ?? "null");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      for (const item of items) {
        const f = saved[item.id];
        if (!f || !Number.isFinite(f.x) || !Number.isFinite(f.y)) continue;
        base[item.id] = { ...base[item.id], ...moveItem(item, f.x, f.y),
          visible: f.visible !== false,
          size: Number.isFinite(f.size) ? Math.max(3.5, Math.min(24, f.size)) : base[item.id].size,
          bold: typeof f.bold === "boolean" ? f.bold : base[item.id].bold };
      }
      return base;
    }
    const previous = type === "business" && !designId ? loadBusinessLayout() : null;
    if (previous) return { ...base, ...previous };
  } catch { /* Use the built-in layout if storage is unavailable. */ }
  return null;
}

export function saveLayout(type: CheckType, layout: CheckLayout, designId?: string) {
  localStorage.setItem(storageKey(type, designId), JSON.stringify(layout));
}
