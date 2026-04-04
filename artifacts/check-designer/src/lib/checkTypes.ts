/* Check data types and interfaces */

export type CheckType = "personal" | "business" | "cashier";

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
}

export interface SavedOrder {
  id: string;
  checkData: CheckData;
  orderDate: string;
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
    description: "Standard business checks, 3 per page. Logo top-left, full address block, memo and signature lines. Ideal for accounts payable.",
    checkType: "business",
    layout: "3-per-page",
  },
  {
    id: "cashier",
    name: "Cashier's Check",
    description: "Bank-issued cashier's check. Bank name centered as header, authorized signature line, and enhanced security text block. One per page.",
    checkType: "cashier",
    layout: "single",
  },
  {
    id: "personal-standard",
    name: "Personal Check",
    description: "Standard personal checks, 3 per page. Name and address top-left, bank name, memo and signature lines.",
    checkType: "personal",
    layout: "3-per-page",
  },
];

/* Default empty check data */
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

/* Local storage helpers */
const ORDERS_KEY = "check_designer_orders";

export function getSavedOrders(): SavedOrder[] {
  try {
    const raw = localStorage.getItem(ORDERS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as SavedOrder[];
  } catch {
    return [];
  }
}

export function saveOrder(checkData: CheckData, status: SavedOrder["status"] = "draft"): SavedOrder {
  const orders = getSavedOrders();
  const order: SavedOrder = {
    id: crypto.randomUUID(),
    checkData,
    orderDate: new Date().toISOString(),
    status,
  };
  orders.unshift(order);
  localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
  return order;
}

export function updateOrderStatus(orderId: string, status: SavedOrder["status"]): void {
  const orders = getSavedOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx !== -1) {
    orders[idx].status = status;
    localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
  }
}

export function deleteOrder(orderId: string): void {
  const orders = getSavedOrders().filter((o) => o.id !== orderId);
  localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
}
