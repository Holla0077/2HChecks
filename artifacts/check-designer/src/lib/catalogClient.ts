import type { CheckType } from "./checkTypes";
import type { TemplateBank } from "./templateRegistry";

import type { TemplateAuthorization } from "./templateConfig";

export type TemplateInput = {
  name: string;
  description: string;
  checkType: CheckType;
  bank: TemplateBank;
  enabled: boolean;
  version?: number;
  authorization?: TemplateAuthorization;
  basisId?: string;
  artwork?: string;
  thumbnail?: string;
};
export type BuiltInStatus = { id: string; enabled: boolean; deleted: false; builtInOverride: true };
export type CatalogTemplate = TemplateInput & { id: string; deleted: boolean };
export type CatalogRecord = CatalogTemplate | BuiltInStatus;
export const isBuiltInStatus = (row: CatalogRecord): row is BuiltInStatus => "builtInOverride" in row;
export type CatalogService = {
  read(): Promise<CatalogRecord[]>;
  isLocked(): Promise<boolean>;
  unlock(): Promise<boolean>;
  lock(): Promise<void>;
  list(): Promise<CatalogRecord[]>;
  save(id: string | null, input: TemplateInput): Promise<CatalogTemplate>;
  setBuiltInEnabled(id: string, enabled: boolean): Promise<void>;
  remove(id: string): Promise<void>;
};
