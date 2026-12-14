import type { BackgroundColor, CheckBackground } from "./checkBackgrounds";
/* ────────────────────────────────────────────────────────────────────────────
   Check data types and interfaces
   ──────────────────────────────────────────────────────────────────────────── */

export type CheckType = "personal" | "business" | "cashier";
export type PrintMode = "blank" | "background";
export type { BackgroundColor } from "./checkBackgrounds";

export interface CheckData {
  id: string;
  accountHolderName: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  bankName: string;
  bankAddress?: string;
  routingNumber: string;
  accountNumber: string;
  startingCheckNumber: number;
  checkType: CheckType;
  memoDefault?: string;
  logoDataUrl?: string;
  signatureDataUrl?: string;
  quantity: number;
  createdAt: string;
  templateId: string;
  printMode?: PrintMode;
  backgroundColor?: BackgroundColor;
  backgroundStyle?: CheckBackground;
  backgroundImage?: string;
  customMicrFormat?: string;
  payeeName?: string;
  amountNumeric?: string;
  amountWords?: string;
  date?: string;
  customFractionalRouting?: string;
  fieldOffsets?: FieldOffsets;
  phone?: string;
  fax?: string;
  payeeAddress?: string;
  bankLogoDataUrl?: string;
  checksPerPage?: "1-top" | "2-top-middle" | "3-per-page" | "1-middle";
}

export interface FieldOffsets {
  payeeLine?: { x: number; y: number };
  amountBox?: { x: number; y: number };
  amountWords?: { x: number; y: number };
  bankName?: { x: number; y: number };
  memoLine?: { x: number; y: number };
  signatureLine?: { x: number; y: number };
  dateLine?: { x: number; y: number };
}

export interface SavedOrder {
  id: string;
  checkData: CheckData;
  orderDate: string;
  updatedAt?: string;
  status: "draft" | "printed" | "exported";
}

export { CHECK_TEMPLATES } from "./templateRegistry";
export type { CheckTemplate } from "./templateRegistry";

/* ────────────────────────────────────────────────────────────────────────────
   Default empty check data
   ──────────────────────────────────────────────────────────────────────────── */

export function createEmptyCheckData(): CheckData {
  return {
    id: crypto.randomUUID(),
    accountHolderName: "",
    address: "",
    city: "",
    state: "",
    zip: "",
    bankName: "",
    bankAddress: "",
    routingNumber: "",
    accountNumber: "",
    startingCheckNumber: 1001,
    checkType: "business",
    memoDefault: "",
    logoDataUrl: undefined,
    signatureDataUrl: undefined,
    quantity: 1,
    createdAt: new Date().toISOString(),
    templateId: "business-3up",
  };
}

export { getSavedOrders, deleteOrder } from "./orderClient";

import { getSavedOrders, persistOrder } from "./orderClient";

export function saveOrder(checkData: CheckData, status: SavedOrder["status"] = "draft"): Promise<boolean> {
  return persistOrder({ id: checkData.id, checkData, orderDate: checkData.createdAt, status });
}

export function updateOrder(orderId: string, checkData: CheckData): Promise<boolean> {
  const previous = getSavedOrders().find(order => order.id === orderId);
  if (!previous) return Promise.resolve(false);
  return persistOrder({ ...previous, checkData, updatedAt: new Date().toISOString() });
}
