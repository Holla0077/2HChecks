import type { ApplicationServices } from "./contracts";
import type { SavedOrder } from "../lib/checkTypes";

export function createBrowserServices(confirm: (message: string) => boolean): ApplicationServices {
  let orders: SavedOrder[] = [];
  return {
    orders: {
      async load() { return orders; },
      async save(row) {
        if (!confirm("Confirm that you have the account holder’s permission to process this order.")) return { allowed: false };
        const existing = orders.find(order => order.id === row.id);
        orders = existing
          ? orders.map(order => order.id === row.id ? { ...row, status: order.status } : order)
          : [row, ...orders];
        return { allowed: true, orders };
      },
      async remove(id) {
        orders = orders.filter(order => order.id !== id);
        return orders;
      },
      async clear() {
        if (!confirm("Clear all orders in this browser session?")) return { allowed: false };
        orders = [];
        return { allowed: true, orders };
      },
    },
  };
}
