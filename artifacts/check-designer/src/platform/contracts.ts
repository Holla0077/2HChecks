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

export type AccountStatus = { active: boolean; expiresAt: number | null; plan: string | null; reason?: "replaced" | "offline" };
export type SupportTicket = { email: string; subject: string; message: string };
export interface AccountService {
  status(): Promise<AccountStatus>;
  signOut(): Promise<AccountStatus>;
  activate(token: string): Promise<AccountStatus>;
  importLicense(): Promise<AccountStatus>;
  submitTicket(ticket: SupportTicket): Promise<{ id: string }>;
}

export interface ApplicationServices {
  orders: OrderRepository;
  account?: AccountService;
  catalog?: CatalogService;
  output?: DocumentOutput;
  checkForUpdates?: () => Promise<void>;
  backup?: () => Promise<boolean>;
}
