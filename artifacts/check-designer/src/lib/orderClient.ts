import type { SavedOrder } from "./checkTypes";
import type { OrderChange } from "../platform/contracts";
import { applicationServices } from "../platform/services";

let orders: SavedOrder[] = [];
let pending: Promise<unknown> = Promise.resolve();

export async function initializeOrders() {
  orders = await applicationServices().orders.load();
}

function change<T>(apply: () => Promise<T>): Promise<T> {
  const next = pending.then(apply);
  pending = next.catch(() => {});
  return next;
}

export function getSavedOrders(): SavedOrder[] {
  return orders;
}

export function applyOrderChange(apply: () => Promise<OrderChange>): Promise<boolean> {
  return change(async () => {
    const result = await apply();
    if (result.orders) orders = result.orders;
    return result.allowed;
  });
}

export function persistOrder(row: SavedOrder): Promise<boolean> {
  return applyOrderChange(() => applicationServices().orders.save(row));
}

export function deleteOrder(id: string): Promise<void> {
  return change(async () => {
    orders = await applicationServices().orders.remove(id);
  });
}

export function clearOrders(): Promise<boolean> {
  return applyOrderChange(() => applicationServices().orders.clear());
}
