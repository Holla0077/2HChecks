/* ────────────────────────────────────────────────────────────────────────────
   Check data types and interfaces
   ──────────────────────────────────────────────────────────────────────────── */

export type CheckType = "personal" | "business" | "cashier";
export type PrintMode = "blank" | "background";
export type BackgroundColor = "#E8F4FD" | "#FFF8E1" | "#E8F5E9";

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

export interface CheckTemplate {
  id: string;
  name: string;
  description: string;
  checkType: CheckType;
  layout: "single" | "3-per-page";
}

export const CHECK_TEMPLATES: CheckTemplate[] = [
  {
    id: "business-3up",
    name: "Business Check",
    description:
      "Standard business checks, 3 per page. Logo top-left, full address block, memo and signature lines. Ideal for accounts payable.",
    checkType: "business",
    layout: "3-per-page",
  },
  {
    id: "cashier",
    name: "Cashier's Check",
    description:
      "Bank-issued cashier's check. Bank name centered as header, authorized signature line, and enhanced security text block. One per page.",
    checkType: "cashier",
    layout: "single",
  },
  {
    id: "personal-standard",
    name: "Personal Check",
    description:
      "Standard personal checks, 3 per page. Name and address top-left, bank name, memo and signature lines.",
    checkType: "personal",
    layout: "3-per-page",
  },
];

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

/* ────────────────────────────────────────────────────────────────────────────
   STORAGE HELPERS (localStorage)
   ──────────────────────────────────────────────────────────────────────────── */

const STORAGE_KEY = "check_designer_orders";

export function getSavedOrders(): SavedOrder[] {
  const data = localStorage.getItem(STORAGE_KEY);
  return data ? JSON.parse(data) : [];
}

export function saveOrder(
  checkData: CheckData,
  status: SavedOrder["status"] = "draft"
): SavedOrder {
  const orders = getSavedOrders();
  const newOrder: SavedOrder = {
    id: checkData.id,
    checkData,
    orderDate: checkData.createdAt,
    status,
  };
  orders.unshift(newOrder);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
  return newOrder;
}

export function updateOrder(
  orderId: string,
  updatedCheckData: CheckData
): void {
  const orders = getSavedOrders();
  const index = orders.findIndex((o) => o.id === orderId);
  if (index !== -1) {
    orders[index] = {
      ...orders[index],
      checkData: updatedCheckData,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
  }
}

export function updateOrderStatus(
  orderId: string,
  status: SavedOrder["status"]
): void {
  const orders = getSavedOrders();
  const index = orders.findIndex((o) => o.id === orderId);
  if (index !== -1) {
    orders[index].status = status;
    orders[index].updatedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
  }
}

export function deleteOrder(orderId: string): void {
  const orders = getSavedOrders().filter((o) => o.id !== orderId);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
}