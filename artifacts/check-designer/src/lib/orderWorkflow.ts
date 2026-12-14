import type { CheckBackground } from "./checkBackgrounds";
import type { SavedOrder } from "./checkTypes";

export type OrderWorkflow = {
  templateId: string;
  background?: CheckBackground;
  savedId?: string;
  onBack(): void;
  onSaved(order: SavedOrder): void;
};
