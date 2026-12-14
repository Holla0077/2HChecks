import { isBuiltInStatus, type CatalogRecord, type CatalogTemplate } from "./catalogClient";
import { DEFAULT_TEMPLATE_CONFIGURATION, type TemplateConfiguration } from "./templateConfig";
import type { CheckType } from "./checkTypes";

export const TEMPLATE_CATEGORIES = {
  personal: { label: "Personal Checks", builder: "/builder/personal", defaultId: "personal-standard", slots: [540, 288, 36] },
  business: { label: "Business Checks", builder: "/builder/business", defaultId: "business-3up", slots: [540, 288, 36] },
  cashier: { label: "Cashier’s Checks", builder: "/builder/cashier", defaultId: "cashier", slots: [270] },
} as const;
export const TEMPLATE_BANKS = {
  chase: "Chase",
  "wells-fargo": "Wells Fargo",
  regions: "Regions Bank",
  "bank-of-america": "Bank of America",
  citibank: "Citibank",
  "us-bank": "U.S. Bank",
  other: "Other Banks",
} as const;
export type TemplateBank = keyof typeof TEMPLATE_BANKS;
export const DEFAULT_TEMPLATE_BANK: TemplateBank = "other";

export type TemplateVariant = {
  accent: string;
  fields: Readonly<Record<string, { x?: number; y?: number; size?: number; bold?: boolean }>>;
};
export type CheckTemplate = TemplateConfiguration & {
  id: string;
  name: string;
  description: string;
  checkType: CheckType;
  bank: TemplateBank;
  design?: TemplateVariant;
  custom?: boolean;
};

// Only a release maintainer authorized by the app owner may add catalog entries.
// Layout Studio adjusts installed designs locally and cannot add catalog entries.
// Designs use named layout items and a shared palette. An entry without a design
// preserves the original category artwork and its existing saved layout.
const builtInEntries: readonly (Omit<CheckTemplate, keyof TemplateConfiguration | "bank"> & { active?: boolean })[] = [
  { id: "personal-standard", name: "Personal Check", description: "Traditional layout with a compact payer block and signature line.", checkType: "personal" },
  {
    active: false, id: "personal-ledger", name: "Personal Ledger", description: "Prominent payer details and a left-aligned bank block below the payment fields.", checkType: "personal",
    design: { accent: "#285c53", fields: { accountHolderName: { y: 31, size: 17 }, address: { y: 48 }, "payer-city": { y: 61 }, bankName: { x: 26, y: 151 }, bankAddress: { x: 26, y: 164 }, "payee-line": { y: 114 }, payeeName: { y: 110 } } },
  },
  { id: "business-3up", name: "Business Check", description: "Classic business layout with space for branding and payment details.", checkType: "business" },
  {
    active: false, id: "business-heritage", name: "Business Heritage", description: "A slate-blue design with an emphasized company name and lower memo and signature blocks.", checkType: "business",
    design: { accent: "#405785", fields: { accountHolderName: { y: 35, size: 16 }, bankName: { x: 360, y: 35, size: 14 }, bankAddress: { x: 360, y: 50 }, memoDefault: { y: 189 }, "memo-label": { y: 189 }, "memo-line": { y: 192 }, "signature-line": { y: 197 }, "signature-label": { y: 209 } } },
  },
  { id: "cashier", name: "Classic Cashier’s Check", description: "Centered bank heading and one cashier’s check per page.", checkType: "cashier" },
  {
    active: false, id: "cashier-archive", name: "Archive Cashier’s Check", description: "An indigo design with a bold bank heading and a repositioned remitter block.", checkType: "cashier",
    design: { accent: "#604e78", fields: { bankName: { y: 34, size: 20 }, bankAddress: { y: 49 }, "cashier-title": { y: 87, size: 14 }, accountHolderName: { y: 149 }, "bank-rule": { y: 63 } } },
  },
];

export const BUILTIN_TEMPLATES: readonly CheckTemplate[] = builtInEntries.map(entry => ({
  ...DEFAULT_TEMPLATE_CONFIGURATION,
  bank: DEFAULT_TEMPLATE_BANK,
  ...entry,
}));

let customTemplates: CatalogTemplate[] = [];

let builtInOverrides = new Map<string, boolean>();

export function replaceCatalog(records: CatalogRecord[]) {
  customTemplates = records.filter((record): record is CatalogTemplate => !isBuiltInStatus(record));
  builtInOverrides = new Map(records.filter(isBuiltInStatus).map(record => [record.id, record.enabled]));
}

export function builtInEnabled(id: string): boolean {
  return builtInOverrides.get(id) ?? templatesById.get(id)?.active ?? false;
}

export function catalogTemplate(record: CatalogTemplate): CheckTemplate {
  const basis = record.basisId ? BUILTIN_TEMPLATES.find(template => template.id === record.basisId && template.checkType === record.checkType) : undefined;
  return {
    ...DEFAULT_TEMPLATE_CONFIGURATION,
    version: record.version ?? DEFAULT_TEMPLATE_CONFIGURATION.version,
    authorization: record.authorization ?? DEFAULT_TEMPLATE_CONFIGURATION.authorization,
    active: record.enabled && !record.deleted,
    id: record.id, name: record.name, description: record.description, checkType: record.checkType, bank: record.bank,
    custom: true, design: basis ? basis.design : { accent: "#25334a", fields: {} }, artwork: record.artwork ?? null, thumbnail: record.thumbnail ?? null,
  };
}

export function availableTemplates(): CheckTemplate[] {
  return [...BUILTIN_TEMPLATES.map(template => currentBuiltIn(template)), ...customTemplates.map(catalogTemplate)]
    .filter(template => template.active && template.authorization === "authorized");
}

// Compatibility export for callers that only need the built-in defaults.
export const CHECK_TEMPLATES = BUILTIN_TEMPLATES;

export function templatesForBank(type: CheckType, bank: TemplateBank): CheckTemplate[] {
  return availableTemplates().filter(template =>
    template.checkType === type && (template.bank ?? DEFAULT_TEMPLATE_BANK) === bank
  );
}

const templatesById = new Map(BUILTIN_TEMPLATES.map(template => [template.id, template]));

function currentBuiltIn(template: CheckTemplate): CheckTemplate {
  return { ...template, active: builtInEnabled(template.id) };
}

export function findTemplate(id: string | null | undefined): CheckTemplate | undefined {
  if (!id) return undefined;
  const builtin = templatesById.get(id);
  if (builtin) return currentBuiltIn(builtin);
  const custom = customTemplates.find(record => record.id === id);
  return custom ? catalogTemplate(custom) : undefined;
}

export function resolveTemplate(id: string | null | undefined, type: CheckType): CheckTemplate {
  const template = findTemplate(id);
  return template?.checkType === type ? template : findTemplate(TEMPLATE_CATEGORIES[type].defaultId)!;
}

export function builderUrl(template: CheckTemplate): string {
  return TEMPLATE_CATEGORIES[template.checkType].builder + "?template=" + encodeURIComponent(template.id);
}
