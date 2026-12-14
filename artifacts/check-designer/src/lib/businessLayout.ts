export const FIELD_DEFAULTS = {
  payeeName: { label: "Payee", sample: "Jordan Lee", x: 36, y: 118, size: 11, bold: false },
  amountNumeric: { label: "Amount", sample: "125.00", x: 568, y: 111, size: 14, bold: true },
  amountWords: { label: "Amount in words", sample: "One hundred twenty-five and 00/100", x: 36, y: 135, size: 11, bold: false },
  date: { label: "Date", sample: "11/28/2026", x: 496, y: 73, size: 10, bold: false },
  memoDefault: { label: "Memo", sample: "Sample payment", x: 76, y: 200, size: 11, bold: false },
};
export type LayoutField = keyof typeof FIELD_DEFAULTS;
export type FieldStyle = { x: number; y: number; size: number; bold: boolean; visible: boolean };
export type BusinessLayout = Record<LayoutField, FieldStyle>;
export const FIELD_IDS = Object.keys(FIELD_DEFAULTS) as LayoutField[];
const STORAGE_KEY = "2hchecks.businessLayout.v1";

export function defaultLayout(): BusinessLayout {
  const field = (key: LayoutField): FieldStyle => {
    const { x, y, size, bold } = FIELD_DEFAULTS[key];
    return { x, y, size, bold, visible: true };
  };
  return {
    payeeName: field("payeeName"), amountNumeric: field("amountNumeric"),
    amountWords: field("amountWords"), date: field("date"), memoDefault: field("memoDefault"),
  };
}

export function clampPosition(x: number, y: number) {
  return { x: Math.min(594, Math.max(18, x)), y: Math.min(204, Math.max(18, y)) };
}

export function loadBusinessLayout(): BusinessLayout | null {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (!data || !FIELD_IDS.every(key => {
      const f = data[key];
      if (!f || !Number.isFinite(f.x) || !Number.isFinite(f.y)) return false;
      const p = clampPosition(f.x, f.y);
      return p.x === f.x && p.y === f.y && Number.isFinite(f.size) && f.size >= 8 &&
        f.size <= 22 && typeof f.bold === "boolean" && typeof f.visible === "boolean";
    })) return null;
    return data;
  } catch { return null; }
}

export function saveBusinessLayout(layout: BusinessLayout) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
}
