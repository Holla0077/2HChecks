import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { CHECK_BACKGROUNDS, normalizeColor, type CheckBackground } from "@/lib/checkBackgrounds";
import type { usePrintOptions } from "@/hooks/usePrintOptions";

export function PrintModeSelector(options: ReturnType<typeof usePrintOptions>) {
  const { printMode, setPrintMode, backgroundStyle, selectBackground, backgroundColor, setBackgroundColor,
    backgroundImage, setBackgroundImage } = options;
  const id = useId();
  const [error, setError] = useState("");

  function loadImage(file: File) {
    setError("");
    if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 512 * 1024) {
      setError("Choose a PNG or JPEG image no larger than 512 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setError("The background image could not be read.");
    reader.onload = () => {
      if (typeof reader.result === "string") setBackgroundImage(reader.result);
    };
    reader.readAsDataURL(file);
  }

  return <div className="space-y-3">
    <fieldset className="grid gap-2 text-sm">
      <legend className="sr-only">Print mode</legend>
      <label className="flex items-start gap-2">
        <input type="radio" name={id} checked={printMode === "blank"} onChange={() => setPrintMode("blank")} />
        <span>Print on pre-printed check stock <span className="text-muted-foreground">(no background)</span></span>
      </label>
      <label className="flex items-start gap-2">
        <input type="radio" name={id} checked={printMode === "background"} onChange={() => setPrintMode("background")} />
        <span>Print with background</span>
      </label>
    </fieldset>
    {printMode === "background" && <div className="space-y-3 border-t pt-3">
      <label className="block text-sm font-medium">Background
        <select value={backgroundStyle} onChange={e => { selectBackground(e.target.value as CheckBackground); setError(""); }}
          className="mt-1 block w-full rounded-md border border-input bg-card px-3 py-2 text-sm">
          {Object.entries(CHECK_BACKGROUNDS).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
        </select>
      </label>
      {backgroundStyle === "custom" && <div className="space-y-2">
        <label className="flex items-center gap-3 text-sm">
          Background color
          <input type="color" value={backgroundColor} className="h-9 w-14 rounded border"
            onChange={event => setBackgroundColor(normalizeColor(event.target.value))} />
        </label>
        <label className="block text-sm">Background image (optional)
          <input type="file" accept="image/png,image/jpeg" className="mt-1 block w-full text-xs"
            onChange={event => {
              const file = event.target.files?.[0];
              if (file) loadImage(file);
              event.target.value = "";
            }} />
        </label>
        {backgroundImage && <div className="flex items-center gap-3">
          <img src={backgroundImage} alt="Selected background" className="h-12 max-w-32 rounded border object-contain" />
          <Button type="button" variant="outline" size="sm" onClick={() => setBackgroundImage(undefined)}>Remove image</Button>
        </div>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>}
    </div>}
  </div>;
}
