import { applicationServices } from "@/platform/services";
import { useEffect, useRef, useState } from "react";
import { useLocation, useParams } from "wouter";
import { ArrowLeft, Download, FileText, Printer, Ruler } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Studio } from "./LayoutStudio";
import type { CheckLayout } from "@/lib/checkLayout";
import { PdfPreview } from "@/components/PdfPreview";
import { getSavedOrders, type SavedOrder } from "@/lib/checkTypes";
import { generateCheckPdf } from "@/lib/pdfGenerator";
import { openCheckPdf, type PdfDocument } from "@/lib/pdfRaster";
import { resolveTemplate } from "@/lib/templateRegistry";
import { applyOrderChange } from "@/lib/orderClient";
import { useToast } from "@/hooks/use-toast";

export default function PrintPreview() {
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const [order, setOrder] = useState<SavedOrder>();
  useEffect(() => {
    const orders = getSavedOrders();
    setOrder(id === "latest" ? orders[0] : orders.find(order => order.id === id));
  }, [id]);
  return order ? <OrderPdf key={id + order.id} order={order} /> : (
    <div className="workspace-page flex flex-col items-center gap-4">
      <FileText className="size-8 text-muted-foreground" />
      <p>Order not found</p>
      <Button onClick={() => navigate("/")} data-testid="button-go-home">Go Home</Button>
    </div>
  );
}

export function OrderPdf({ order, onBack }: { order: SavedOrder; onBack?: () => void }) {
  const [layout, setLayout] = useState<CheckLayout>();
  const [editing, setEditing] = useState(false);
  const [rendered, setRendered] = useState<{ bytes: Uint8Array; document: PdfDocument; layout?: CheckLayout; data: SavedOrder["checkData"] }>();
  const [error, setError] = useState("");
  const [printing, setPrinting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const printController = useRef<AbortController | null>(null);
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const output = applicationServices().output;
  const data = order.checkData;
  const template = resolveTemplate(data.templateId, data.checkType);
  const ready = rendered?.data === data && rendered.layout === layout ? rendered : undefined;
  useEffect(() => {
    setRendered(undefined);
    setError("");
    let disposed = false;
    let task: Awaited<ReturnType<typeof openCheckPdf>> | undefined;
    const prepare = async () => {
      const bytes = await generateCheckPdf(data, data.printMode ?? "blank", data.backgroundColor ?? "#E8F4FD", { layout });
      if (disposed) return;
      task = await openCheckPdf(bytes);
      if (disposed) { await task.destroy(); return; }
      const document = await task.promise;
      if (!disposed) setRendered({ bytes, document, layout, data });
    };
    prepare().catch(reason => { if (!disposed) setError(reason instanceof Error ? reason.message : String(reason)); });
    return () => { disposed = true; printController.current?.abort(); void task?.destroy().catch(() => {}); };
  }, [data, layout]);

  async function download() {
    if (!output || !ready || editing || printing || exporting) return;
    setExporting(true);
    try {
      if (!await applyOrderChange(() => output.exportPdf(order.id, ready.bytes))) return;
      toast({ title: "PDF ready to save" });
    } catch (error) {
      toast({ title: "Could not prepare PDF export", description: "Try again from the CHEQBUK desktop app.", variant: "destructive" });
    } finally {
      setExporting(false);
    }
  }
  async function print() {
    if (!output || !ready || editing || exporting || printController.current) return;
    const controller = new AbortController();
    printController.current = controller;
    setPrinting(true);
    try {
      await applyOrderChange(() => output.print(order.id, ready.document, controller.signal));
    } catch (error) {
      if (!controller.signal.aborted) toast({ title: "Could not prepare the print job", description: "Try again from the CHEQBUK desktop app.", variant: "destructive" });
    } finally {
      printController.current = null;
      if (!controller.signal.aborted) setPrinting(false);
    }
  }
  return <div className="workspace-page workspace-preview">
    <header className="flex flex-wrap items-center gap-3 mb-5">
      <Button variant="ghost" size="icon" aria-label={onBack ? "Back to order form" : "Back to dashboard"} onClick={onBack ?? (() => navigate("/"))} data-testid="button-back"><ArrowLeft /></Button>
      <div className="flex-1">
        <h1 className="text-2xl font-bold" data-testid="text-preview-title">Print Preview</h1>
        <p className="text-sm text-muted-foreground">{[data.accountHolderName, template?.name, `${data.quantity} ${data.quantity === 1 ? "check" : "checks"}`].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={editing || printing || exporting} onClick={() => setEditing(true)}><Ruler /> Adjust layout</Button>
        <Button variant="outline" disabled={!output || !ready || editing || printing || exporting} onClick={print} data-testid="button-print"><Printer />{printing ? "Preparing…" : "Print"}</Button>
        <Button disabled={!output || !ready || editing || printing || exporting} onClick={download} data-testid="button-generate-pdf"><Download />Download PDF</Button>
      </div>
    </header>
    {!output && <p className="mb-4 text-sm text-muted-foreground">Open this order in CHEQBUK for Windows to print or download it.</p>}
    {editing ? <Studio template={template} adjustment={{ layout, apply: next => { setLayout(next); setEditing(false); }, cancel: () => setEditing(false) }} /> : error ? <div className="rounded-lg border border-destructive/30 bg-card p-4 text-sm text-destructive" role="alert">Could not prepare the check PDF. {error}</div>
      : ready ? <PdfPreview document={ready.document} /> : <p className="rounded-lg border bg-card p-4 text-sm" role="status">Preparing the check PDF…</p>}
  </div>;
}
