import { useRef, useState } from "react";
import { Move, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LayoutArtwork } from "@/components/LayoutArtwork";
import type { CheckType } from "@/lib/checkTypes";
import { availableTemplates, resolveTemplate, type CheckTemplate } from "@/lib/templateRegistry";
import { TYPES, defaultCheckLayout, layoutItemsForTemplate, loadLayout, moveItem, saveLayout, type CheckLayout, type LayoutItem, type Position } from "@/lib/checkLayout";

export default function LayoutStudio() {
  const [type, setType] = useState<CheckType>("business");
  const [designId, setDesignId] = useState<string>();
  const template = resolveTemplate(designId, type);
  return <Studio key={template.id} template={template} onTypeChange={next => { setType(next); setDesignId(undefined); }} onDesignChange={setDesignId} />;
}

export function Studio({ template, onTypeChange, onDesignChange, adjustment }: {
  template: CheckTemplate;
  onTypeChange?: (type: CheckType) => void;
  onDesignChange?: (id: string) => void;
  adjustment?: { layout?: CheckLayout; apply: (layout: CheckLayout) => void; cancel: () => void };
}) {
  const type = template.checkType;
  const designId = template.design || template.custom ? template.id : undefined;
  const [items] = useState(() => layoutItemsForTemplate(template));
  const [layout, setLayout] = useState(() => adjustment?.layout ?? loadLayout(type, items, designId) ?? defaultCheckLayout(items));
  const [selected, select] = useState("payeeName");
  const [message, status] = useState("");
  const [dirty, setDirty] = useState(false);
  const [grid, setGrid] = useState(true);
  const canvas = useRef<SVGSVGElement>(null);
  const drag = useRef<{ key: string; pointer: number; x: number; y: number } | null>(null);
  const field = layout[selected];
  const item = items.find(candidate => candidate.id === selected)!;
  function update(key: string, patch: Partial<Position>) {
    setLayout(current => ({ ...current, [key]: { ...current[key], ...patch } }));
    setDirty(true);
    status("Unsaved changes");
  }
  function point(clientX: number, clientY: number) {
    const rect = canvas.current!.getBoundingClientRect();
    return { x: (clientX - rect.left) * 638 / rect.width - 26, y: (clientY - rect.top) * 278 / rect.height - 26 };
  }
  return <section className={adjustment ? "space-y-4" : "workspace-page space-y-4"}>
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-sm font-medium text-primary">{TYPES[type]}</p>
        <h1 className="text-3xl font-semibold tracking-tight">{adjustment ? "Adjust print layout" : "Layout Studio"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Position the fields on your printed checks.</p></div>
      <div className="flex flex-wrap items-center gap-2">
        {onTypeChange && onDesignChange && <><label className="text-sm">Check type <select className="ml-1 rounded-md border bg-background p-2" value={type}
          onChange={e => { if (!dirty || window.confirm("Discard unsaved layout changes?")) onTypeChange(e.target.value as CheckType); }}>
          {Object.entries(TYPES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label className="text-sm">Design <select className="ml-1 rounded-md border bg-background p-2" value={template.id}
          onChange={e => { if (!dirty || window.confirm("Discard unsaved layout changes?")) onDesignChange(e.target.value); }}>
          {availableTemplates().filter(candidate => candidate.checkType === type).map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
        </select></label></>}
        <Button variant="outline" onClick={() => { setLayout(defaultCheckLayout(items)); setDirty(true); status(adjustment ? "Defaults restored. Apply to update the preview." : "Defaults restored. Save to apply."); }}><RotateCcw /> Restore defaults</Button>
        {adjustment ? <>
          <Button variant="outline" onClick={adjustment.cancel}>Cancel</Button>
          <Button disabled={!dirty} onClick={() => adjustment.apply(layout)}>Apply to preview</Button>
        </> : <Button onClick={() => { try { saveLayout(type, layout, designId); setDirty(false); status("Layout saved"); } catch { status("Could not save the layout"); } }}><Save /> Save layout</Button>}
      </div>
    </header>
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_250px]">
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b p-4 text-sm">
          <div className="flex items-center gap-2 font-medium"><Move className="size-4 text-primary" /> Check canvas <span className="font-normal text-muted-foreground">8.50 × 3.50 in</span></div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={grid} onChange={e => setGrid(e.target.checked)} /> Grid</label>
        </div>
        <div className="bg-slate-100 p-3 sm:p-6">
          <svg ref={canvas} className="block h-auto w-full touch-none select-none" viewBox="0 0 638 278" aria-label={TYPES[type] + " layout with inch rulers"}
            onPointerMove={e => { const d = drag.current; if (!d || d.pointer !== e.pointerId) return; const p = point(e.clientX, e.clientY); update(d.key, moveItem(items.find(item => item.id === d.key)!, Math.round((p.x - d.x) * 10) / 10, Math.round((p.y - d.y) * 10) / 10)); }}
            onLostPointerCapture={() => { drag.current = null; }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
            <defs><pattern id="layout-grid" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M18 0H0V18" fill="none" stroke="#e2e8f0" strokeWidth=".7" /></pattern></defs>
            <rect x="26" y="26" width="612" height="252" fill="white" stroke="#94a3b8" />
            {Array.from({ length: 35 }, (_, i) => <g key={i}><path d={`M${26 + i * 18} 25v-${i % 4 === 0 ? 8 : 4}`} stroke="#64748b" />{i % 4 === 0 && <text x={28+i*18} y="12" fontSize="8" fill="#475569">{i/4}</text>}</g>)}
            {Array.from({ length: 15 }, (_, i) => <g key={i}><path d={`M25 ${26+i*18}h-${i % 4 === 0 ? 8 : 4}`} stroke="#64748b" />{i % 4 === 0 && <text x="5" y={30+i*18} fontSize="8" fill="#475569">{i/4}</text>}</g>)}
            <g transform="translate(26 26)">
              {grid && <rect width="612" height="252" fill="url(#layout-grid)" />}
              <rect y="214" width="612" height="38" fill="#edf2f7" />
              <LayoutArtwork accent={template.design?.accent} items={items} layout={layout} selected={selected} onGrab={(e, target: LayoutItem) => {
                if (e.button !== 0) return;
                select(target.id);
                const p = point(e.clientX, e.clientY);
                const position = layout[target.id];
                drag.current = { key: target.id, pointer: e.pointerId, x: p.x - position.x, y: p.y - position.y };
                canvas.current?.setPointerCapture(e.pointerId);
              }} />
            </g>
          </svg>
        </div>
        <div className="border-t px-4 py-3 text-sm text-muted-foreground">Sample data · Positions are measured from the top left. MICR and security text move within the shaded band.</div>
      </section>
      <aside className="space-y-4 rounded-xl border bg-card p-4">
        <h2 className="text-sm font-semibold">Field properties</h2>
        <label className="block text-sm">Field<select className="mt-1 block w-full rounded-md border bg-background p-2" value={selected} onChange={e => select(e.target.value)}>
          {items.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <div className="grid grid-cols-2 gap-3">
          {(["x", "y"] as const).map(axis => <label key={axis} className="text-sm">{axis.toUpperCase()} (in)<input key={selected+axis+field[axis]} type="number" step=".01" defaultValue={(field[axis]/72).toFixed(3)}
            onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
            onBlur={e => { if (!e.currentTarget.value) return; const pt = Number(e.currentTarget.value)*72; if (Number.isFinite(pt)) update(selected, moveItem(item, axis === "x" ? pt : field.x, axis === "y" ? pt : field.y)); }}
            className="mt-1 block w-full rounded-md border bg-background p-2" /></label>)}
        </div>
        {item.kind === "text" && !item.zone && <><label className="block text-sm">Font size<select className="mt-1 block w-full rounded-md border bg-background p-2" value={field.size} onChange={e => update(selected, { size: Number(e.target.value) })}>
          {Array.from({ length:17 }, (_, i) => i+8).map(size => <option key={size} value={size}>{size} pt</option>)}</select></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={field.bold} onChange={e => update(selected, { bold: e.target.checked })} /> Bold</label></>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={field.visible} onChange={e => update(selected, { visible: e.target.checked })} /> Show this field</label>
        <p className="min-h-5 text-sm text-muted-foreground" role="status">{message}</p>
      </aside>
    </div>
  </section>;
}
