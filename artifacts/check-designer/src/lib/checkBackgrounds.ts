export const CHECK_BACKGROUNDS = {
  white: { label: "Plain White", color: "#FFFFFF" },
  blue: { label: "Classic Blue", color: "#E8F4FD" },
  green: { label: "Classic Green", color: "#E8F5E9" },
  gray: { label: "Light Gray", color: "#F0F2F4" },
  beige: { label: "Beige", color: "#F5ECD9" },
  minimal: { label: "Minimal", color: "#FFFFFF" },
  custom: { label: "Custom Background", color: "#FFFFFF" },
} as const;
export type CheckBackground = keyof typeof CHECK_BACKGROUNDS;
export type BackgroundColor = `#${string}`;
export const DEFAULT_BACKGROUND = "white";

export function isCheckBackground(value: string | null | undefined): value is CheckBackground {
  return typeof value === "string" && Object.hasOwn(CHECK_BACKGROUNDS, value);
}

export function normalizeColor(value: string | undefined, fallback: BackgroundColor = "#E8F4FD"): BackgroundColor {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() as BackgroundColor : fallback;
}

export function inferBackground(value: string | undefined): CheckBackground {
  const color = normalizeColor(value);
  return (Object.keys(CHECK_BACKGROUNDS) as CheckBackground[])
    .find(id => id !== "custom" && CHECK_BACKGROUNDS[id].color === color) ?? "custom";
}

export function backgroundFill(style: CheckBackground | undefined, color: string | undefined): BackgroundColor {
  return isCheckBackground(style) && style !== "custom" ? CHECK_BACKGROUNDS[style].color : normalizeColor(color);
}
