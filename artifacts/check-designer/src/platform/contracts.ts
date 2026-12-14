import type { CatalogService } from "../lib/catalogClient";
import type { SavedOrder } from "../lib/checkTypes";
import type { PdfDocument } from "../lib/pdfRaster";

export type OrderChange = { allowed: boolean; orders?: SavedOrder[] };

export interface OrderRepository {
  load(): Promise<SavedOrder[]>;
  save(order: SavedOrder): Promise<OrderChange>;
  remove(id: string): Promise<SavedOrder[]>;
  clear(): Promise<OrderChange>;
}

export interface DocumentOutput {
  print(id: string, pdf: PdfDocument, signal: AbortSignal): Promise<OrderChange>;
  exportPdf(id: string, bytes: Uint8Array): Promise<OrderChange>;
}

export interface ApplicationServices {
  orders: OrderRepository;
  catalog?: CatalogService;
  output?: DocumentOutput;
  checkForUpdates?: () => Promise<void>;
  backup?: () => Promise<boolean>;
}
