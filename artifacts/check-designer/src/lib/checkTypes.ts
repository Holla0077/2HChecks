/* Check data types and interfaces */

export type CheckType = "personal" | "business" | "payroll" | "voucher";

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
  layout: "single" | "3-per-page" | "voucher";
}

export const CHECK_TEMPLATES: CheckTemplate[] = [
  {
    id: "business-3up",
    name: "Business Check (3-per-page)",
    description: "Standard business checks, 3 to a page. Ideal for accounts payable.",
    checkType: "business",
    layout: "3-per-page",
  },
  {
    id: "voucher",
    name: "Voucher Check",
    description: "Check with attached voucher stub for detailed payment records.",
    checkType: "business",
    layout: "voucher",
  },
  {
    id: "personal-wallet",
    name: "Personal Wallet Check",
    description: "Standard personal wallet-size checks for everyday use.",
    checkType: "personal",
    layout: "single",
  },
  {
    id: "payroll",
    name: "Payroll Check",
    description: "Payroll checks with employee pay stub attached.",
    checkType: "payroll",
    layout: "voucher",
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
    checkType: "personal",
    memoDefault: "",
    logoDataUrl: undefined,
    signatureDataUrl: undefined,
    quantity: 1,
    createdAt: new Date().toISOString(),
    templateId: "personal-wallet",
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
