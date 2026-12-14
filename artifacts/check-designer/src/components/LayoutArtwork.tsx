import type { PointerEvent } from "react";
import type { CheckData } from "@/lib/checkTypes";
import { HEIGHT, WIDTH, type CheckLayout, type LayoutItem } from "@/lib/checkLayout";

export function LayoutArtwork({ items, layout, data, number = 1001, selected, accent, onGrab }: {
  items: LayoutItem[]; layout: CheckLayout; data?: CheckData; number?: number; selected?: string; accent?: string;
  onGrab?: (event: PointerEvent<SVGGElement>, item: LayoutItem) => void;
}) {
  return <svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} overflow="hidden">
    {items.map(item => {
      const f = layout[item.id];
      if (!f.visible) return null;
      const active = selected === item.id;
      const ink = active ? "#1d4ed8" : item.zone === "warning" ? "#842c38" : accent ?? "#25334a";
      return <g key={item.id} transform={`translate(${f.x} ${f.y})`}
        data-layout-item={item.id} className={onGrab ? "cursor-grab" : undefined} onPointerDown={event => onGrab?.(event, item)}>
        {item.kind === "text" && <text fill={ink} fontSize={item.zone === "micr" ? 16 : f.size} fontWeight={f.bold ? 700 : 400}
          fontFamily={item.zone === "micr" ? "'MICR E13B', monospace" : "Times New Roman, serif"} textAnchor={item.align}
          stroke={active ? "#dbeafe" : undefined} strokeWidth="4" paintOrder="stroke">{data ? item.value({ data, number }) : item.sample}</text>}
        {item.kind === "line" && <>
          {onGrab && <line x2={item.width} stroke="transparent" strokeWidth="10" />}
          <line x2={item.width} stroke={active ? ink : "#7b879a"} strokeWidth={active ? 1.5 : 0.7} />
        </>}
        {item.kind === "box" && <rect width={item.width} height={item.height} fill={onGrab ? "transparent" : "none"} stroke={active ? ink : "#7b879a"} strokeWidth="0.8" />}
        {item.kind === "image" && (data
          ? data[item.field] && <image href={data[item.field]} width={item.width} height={item.height} />
          : <><rect width={item.width} height={item.height} rx="2" fill={active ? "#dbeafe" : "#edf2f7"} stroke={active ? ink : "#9aa8ba"} strokeDasharray="3 2" />
            <text x={item.width / 2} y={item.height / 2 + 3} textAnchor="middle" fill={ink} fontSize="8">{item.label}</text></>)}
      </g>;
    })}
  </svg>;
}
