import type { CatalogService } from "../lib/catalogClient";
import type { SavedOrder } from "../lib/checkTypes";
import { preparePrintPages } from "./desktopPrint";
import { downloadPdf } from "./browserDownload";
import type { AccountService, ApplicationServices, OrderChange } from "./contracts";

type OrderBridge = {
  migrate(rows: SavedOrder[]): Promise<SavedOrder[]>;
  save(row: SavedOrder): Promise<OrderChange>;
  remove(id: string): Promise<SavedOrder[]>;
  clear(): Promise<OrderChange>;
  backup(): Promise<OrderChange>;
  print(id: string): Promise<OrderChange>;
  export(id: string): Promise<OrderChange>;
};

type DesktopWindow = Window & { cheqbukAccount?: AccountService; ganyaOrders?: OrderBridge; ganyaCatalog?: CatalogService; ganyaUpdates?: { check(): Promise<void> } };
const legacyOrderKey = "check_designer_orders";

export function createDesktopServices(host: DesktopWindow): ApplicationServices | undefined {
  const bridge = host.ganyaOrders;
  if (!bridge) return;
  return {
    orders: {
      async load() {
        const legacy = host.localStorage.getItem(legacyOrderKey);
        const orders = await bridge.migrate(legacy ? JSON.parse(legacy) : []);
        if (legacy !== null) host.localStorage.removeItem(legacyOrderKey);
        return orders;
      },
      save: row => bridge.save(row),
      remove: id => bridge.remove(id),
      clear: () => bridge.clear(),
    },
    catalog: host.ganyaCatalog,
    account: host.cheqbukAccount,
    checkForUpdates: host.ganyaUpdates?.check,
    backup: async () => (await bridge.backup()).allowed,
    output: {
      print: (id, document, signal) => preparePrintPages(document, signal, () => bridge.print(id)),
      async exportPdf(id, bytes) {
        const result = await bridge.export(id);
        if (result.allowed) downloadPdf(bytes, "CHEQBUK-checks.pdf");
        return result;
      },
    },
  };
}
