import { applicationServices } from "@/platform/services";
import { useEffect, useState, type FormEvent } from "react";
import { Copy, KeyRound, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PdfPreview } from "@/components/PdfPreview";
import { isBuiltInStatus, type CatalogService, type CatalogTemplate, type TemplateInput } from "@/lib/catalogClient";
import { createEmptyCheckData, type CheckType } from "@/lib/checkTypes";
import { generateCheckPdf } from "@/lib/pdfGenerator";
import { openCheckPdf, type PdfDocument } from "@/lib/pdfRaster";
import { BUILTIN_TEMPLATES, builtInEnabled, catalogTemplate, replaceCatalog, TEMPLATE_BANKS, TEMPLATE_CATEGORIES, type TemplateBank } from "@/lib/templateRegistry";

const empty: TemplateInput = { name: "", description: "", checkType: "personal", bank: "other", enabled: false, version: 1, authorization: "pending" };
const selectClass = "h-9 w-full rounded-md border border-input bg-card px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function readImage(file: File): Promise<string> {
  if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 1024 * 1024) {
    return Promise.reject(new Error("Choose a PNG or JPEG image no larger than 1 MB."));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const url = String(reader.result);
      const image = new Image();
      image.src = url;
      try {
        await image.decode();
        if (image.naturalWidth * image.naturalHeight > 16_000_000) throw new Error("Choose an image under 16 megapixels.");
        resolve(url);
      } catch (error) { reject(error); }
    };
    reader.onerror = () => reject(new Error("The image could not be read."));
    reader.readAsDataURL(file);
  });
}

export default function TemplateManager() {
  const service = applicationServices().catalog;
  return <div className="workspace-page">
    <header className="workspace-page-header"><h1>Template Manager</h1><p>Maintain authorized check designs and library metadata.</p></header>
    {service ? <Manager service={service} /> : <Card><CardContent className="pt-4">Template Manager is available in the CHEQBUK Windows desktop app.</CardContent></Card>}
  </div>;
}

function Manager({ service }: { service: CatalogService }) {
  const [locked, setLocked] = useState(true);
  const [rows, setRows] = useState<CatalogTemplate[]>([]);
  const [filter, setFilter] = useState({ query: "", category: "", bank: "", status: "" });
  const [draft, setDraft] = useState<TemplateInput | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [specimen, setSpecimen] = useState<TemplateInput | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const [active, all] = await Promise.all([service.list(), service.read()]);
    replaceCatalog(all);
    setRows(active.filter((record): record is CatalogTemplate => !isBuiltInStatus(record)));
  }

  useEffect(() => {
    service.isLocked().then(async value => {
      if (!value) await refresh();
      setLocked(value);
    }).catch(error => setError(String(error.message ?? error)));
  }, [service]);

  async function perform(action: () => Promise<void>) {
    setError("");
    setBusy(true);
    try { await action(); }
    catch (error) { setError(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  }

  function start(input: TemplateInput, id: string | null = null) {
    setDraft(input);
    setEditing(id);
    setSpecimen(null);
    setError("");
  }
  const builtIns = BUILTIN_TEMPLATES.map(template => ({ ...template, basisId: template.id, bank: template.bank ?? "other" as const, enabled: builtInEnabled(template.id), builtIn: true as const }));
  const library = [...rows.map(row => ({ ...row, builtIn: false as const })), ...builtIns].filter(row =>
    (!filter.category || row.checkType === filter.category) && (!filter.bank || (row.checkType !== "business" && row.bank === filter.bank)) &&
    (!filter.status || row.enabled === (filter.status === "enabled")) &&
    [row.name, row.description, TEMPLATE_BANKS[row.bank]].some(value => value.toLowerCase().includes(filter.query.trim().toLowerCase())));

  if (locked) return <Card>
    <CardHeader><CardTitle>Owner access required</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      <p className="text-sm text-muted-foreground">Select your CHEQBUK owner key to unlock catalog changes for this session.</p>
      <Button disabled={busy} onClick={() => void perform(async () => { if (await service.unlock()) { await refresh(); setLocked(false); } })}><KeyRound /> Unlock manager</Button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </CardContent>
  </Card>;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    void perform(async () => {
      await service.save(editing, draft);
      await refresh();
      setDraft(null);
    });
  }

  return <div className="space-y-4">
    <div className="flex flex-wrap justify-between gap-2">
      <Button disabled={busy} onClick={() => start({ ...empty })}><Plus /> New template</Button>
      <Button variant="outline" disabled={busy} onClick={() => void perform(async () => {
        await service.lock(); setLocked(true); setRows([]); setDraft(null); setSpecimen(null);
      })}>Lock manager</Button>
    </div>
    {error && <p role="alert" className="rounded-md border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
    {draft && <Card>
      <CardHeader><CardTitle>{editing ? "Edit template" : "New template"}</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={save} className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-sm">Template name<Input required maxLength={80} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
          <label className="space-y-1 text-sm">Description<Input maxLength={300} value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} /></label>
          <label className="space-y-1 text-sm">Check category<select className={selectClass} value={draft.checkType} onChange={e => setDraft({ ...draft, checkType: e.target.value as CheckType })}>
            {Object.entries(TEMPLATE_CATEGORIES).map(([id, category]) => <option key={id} value={id}>{category.label}</option>)}
          </select></label>
          {draft.checkType !== "business" && <label className="space-y-1 text-sm">Bank<select className={selectClass} value={draft.bank} onChange={e => setDraft({ ...draft, bank: e.target.value as TemplateBank })}>
            {Object.entries(TEMPLATE_BANKS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select></label>}
          <p className="text-sm text-muted-foreground">Upload approved design artwork and thumbnails. Keep customer signatures in their individual orders.</p>
          {(["artwork", "thumbnail"] as const).map(key => <div key={key} className="space-y-2">
            <label className="block text-sm">{key === "artwork" ? "Authorized design artwork" : "Thumbnail"}
              <Input type="file" accept="image/png,image/jpeg" disabled={busy} onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void perform(async () => {
                  const value = await readImage(file);
                  setDraft(current => current ? { ...current, [key]: value } : current);
                });
              }} />
            </label>
            {draft[key] && <div className="flex items-center gap-2">
              <img alt={key === "artwork" ? "Uploaded artwork" : "Uploaded thumbnail"} src={draft[key]} className="h-14 max-w-40 rounded border object-contain" />
              <Button type="button" variant="ghost" size="sm" onClick={() => setDraft({ ...draft, [key]: undefined })}>Remove</Button>
            </div>}
          </div>)}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">Template version<Input type="number" min={1} step={1} required value={draft.version ?? 1}
              onChange={e => setDraft({ ...draft, version: e.target.valueAsNumber })} /></label>
            <label className="space-y-1 text-sm">Authorization<select className="block w-full rounded-md border bg-background px-3 py-2"
              value={draft.authorization ?? "authorized"} onChange={e => setDraft({ ...draft, authorization: e.target.value === "authorized" ? "authorized" : "pending" })}>
              <option value="pending">Pending approval</option><option value="authorized">Owner authorized</option>
            </select></label>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.enabled}
            onChange={e => setDraft({ ...draft, enabled: e.target.checked })} /> Enable for the customer library when authorized</label>
          <div className="flex flex-wrap justify-end gap-2 md:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setSpecimen(draft)}>Preview specimen</Button>
            <Button type="submit" disabled={busy}>Save template</Button>
          </div>
        </form>
      </CardContent>
    </Card>}
    {specimen && <Specimen input={specimen} close={() => setSpecimen(null)} />}
    <Card>
      <CardHeader><CardTitle>Template library</CardTitle><p className="text-sm text-muted-foreground">Duplicate a built-in design to edit its metadata or artwork.</p></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr]">
          <label className="flex items-center gap-2"><Search className="size-4 shrink-0 text-muted-foreground" /><Input aria-label="Search templates"
            placeholder="Search templates" value={filter.query} onChange={e => setFilter({ ...filter, query: e.target.value })} /></label>
          <select aria-label="Filter by category" className={selectClass} value={filter.category} onChange={e => setFilter({ ...filter, category: e.target.value })}>
            <option value="">All categories</option>{Object.entries(TEMPLATE_CATEGORIES).map(([id, category]) => <option key={id} value={id}>{category.label}</option>)}
          </select>
          <select aria-label="Filter by bank" className={selectClass} value={filter.bank} onChange={e => setFilter({ ...filter, bank: e.target.value })}>
            <option value="">All banks</option>{Object.entries(TEMPLATE_BANKS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <select aria-label="Filter by status" className={selectClass} value={filter.status} onChange={e => setFilter({ ...filter, status: e.target.value })}>
            <option value="">All statuses</option><option value="enabled">Enabled</option><option value="disabled">Disabled</option>
          </select>
        </div>
        {library.length === 0 && <p className="text-sm text-muted-foreground">No templates match these filters.</p>}
        <ul className="divide-y">
          {library.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-semibold break-words">{row.name}</p>
              <p className="text-xs text-muted-foreground">{TEMPLATE_CATEGORIES[row.checkType].label} · {row.checkType !== "business" && <> {TEMPLATE_BANKS[row.bank]} · </>}{(row.builtIn ? "Built-in · " : "") + (row.enabled ? "Enabled" : "Disabled")} · v{row.version ?? 1} · {row.authorization === "pending" ? "Pending approval" : "Authorized"}</p>
            </div>
            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setSpecimen({ ...row, artwork: row.artwork ?? undefined, thumbnail: row.thumbnail ?? undefined })}>Preview</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => start({ ...row, name: row.name.slice(0, 75) + " copy", enabled: false, version: 1, authorization: "pending", artwork: row.artwork ?? undefined, thumbnail: row.thumbnail ?? undefined })}><Copy /> Duplicate</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void perform(async () => {
                if (row.builtIn) await service.setBuiltInEnabled(row.id, !row.enabled);
                else await service.save(row.id, { ...row, enabled: !row.enabled });
                await refresh();
              })}>{row.enabled ? "Disable" : "Enable"}</Button>
              {!row.builtIn && <>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => start(row, row.id)}>Edit</Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => {
                  if (window.confirm("Remove this custom template from the library? Existing orders will still be able to use it.")) {
                    void perform(async () => { await service.remove(row.id); await refresh(); if (editing === row.id) setDraft(null); });
                  }
                }}><Trash2 /> Delete</Button>
              </>}
            </div>
          </li>)}
        </ul>
      </CardContent>
    </Card>
  </div>;
}

function Specimen({ input, close }: { input: TemplateInput; close: () => void }) {
  const [ready, setReady] = useState<PdfDocument>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    let task: Awaited<ReturnType<typeof openCheckPdf>> | undefined;
    setReady(undefined);
    setError("");
    (async () => {
      const type = input.checkType;
      const design = catalogTemplate({ ...input, id: "custom-specimen", deleted: false });
      const data = { ...createEmptyCheckData(), checkType: type, templateId: design.id, quantity: 1,
        accountHolderName: "FICTIONAL SPECIMEN", bankName: "Example Bank", payeeName: "Example Recipient",
        routingNumber: "000000000", accountNumber: "00000000", amountNumeric: "0.00", memoDefault: "NOT PAYABLE" };
      const bytes = await generateCheckPdf(data, "background", "#FFFFFF", { template: design, specimen: true });
      if (!active) return;
      task = await openCheckPdf(bytes);
      if (!active) { await task.destroy(); return; }
      const document = await task.promise;
      if (active) setReady(document);
    })().catch(error => { if (active) setError(String(error.message ?? error)); });
    return () => { active = false; void task?.destroy().catch(() => {}); };
  }, [input]);
  return <section aria-label="Specimen preview" className="space-y-2">
    <div className="flex items-center justify-between">
      <h2 className="text-sm font-semibold">Specimen · {input.name || "Untitled"}</h2>
      <Button size="sm" variant="outline" onClick={close}>Close preview</Button>
    </div>
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : ready ? <PdfPreview document={ready} /> : <p role="status">Preparing specimen…</p>}
  </section>;
}
