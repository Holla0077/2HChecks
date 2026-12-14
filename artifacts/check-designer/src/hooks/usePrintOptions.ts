import { useState } from "react";
import { CHECK_BACKGROUNDS, inferBackground, isCheckBackground, normalizeColor, type BackgroundColor, type CheckBackground } from "../lib/checkBackgrounds";

export type { BackgroundColor } from "../lib/checkBackgrounds";
export type PrintMode = "blank" | "background";

export function usePrintOptions(requestedBackground?: string | null) {
  const initial = isCheckBackground(requestedBackground) ? requestedBackground : "blue";
  const [printMode, setPrintMode] = useState<PrintMode>(isCheckBackground(requestedBackground) ? "background" : "blank");
  const [backgroundStyle, setBackgroundStyle] = useState<CheckBackground>(initial);
  const [backgroundColor, setBackgroundColor] = useState<BackgroundColor>(CHECK_BACKGROUNDS[initial].color);
  const [backgroundImage, setBackgroundImage] = useState<string>();

  function selectBackground(style: CheckBackground) {
    setBackgroundStyle(style);
    setBackgroundColor(CHECK_BACKGROUNDS[style].color);
  }

  function restoreBackground(style: CheckBackground | undefined, color: string | undefined, image: string | undefined) {
    setBackgroundStyle(isCheckBackground(style) ? style : inferBackground(color));
    setBackgroundColor(normalizeColor(color));
    setBackgroundImage(image);
  }

  return { printMode, setPrintMode, backgroundStyle, selectBackground, backgroundColor, setBackgroundColor,
    backgroundImage: backgroundStyle === "custom" ? backgroundImage : undefined, setBackgroundImage, restoreBackground };
}
