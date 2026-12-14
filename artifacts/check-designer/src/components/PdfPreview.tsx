import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { rasterizePdfPage, type PdfDocument } from "@/lib/pdfRaster";

export function PdfPreview({ document }: { document: PdfDocument }) {
  const [page, setPage] = useState(1);
  const [render, setRender] = useState<{ page: number; url: string } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    setRender(null);
    setError("");
    rasterizePdfPage(document, page, 2, controller.signal).then(image => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(image);
      setRender({ page, url });
    }).catch(error => {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : String(error));
    });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [document, page]);

  return <section className="rounded-xl border bg-card overflow-hidden" aria-label="PDF preview">
    <div className="flex items-center justify-between gap-3 border-b px-4 py-2">
      <span className="text-sm font-semibold">PDF document</span>
      <div className="flex items-center gap-2">
        <Button size="icon" variant="ghost" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft /></Button>
        <span className="text-sm tabular-nums" aria-live="polite">Page {page} of {document.numPages}</span>
        <Button size="icon" variant="ghost" aria-label="Next page" disabled={page >= document.numPages} onClick={() => setPage(page + 1)}><ChevronRight /></Button>
      </div>
    </div>
    <div className="bg-muted/70 p-3 sm:p-5">
      {error ? <p className="p-4 text-sm text-destructive" role="alert">Could not display this PDF page. {error}</p>
        : render?.page === page ? <img src={render.url} alt={`Generated PDF page ${page} of ${document.numPages}`}
          className="mx-auto block w-full max-w-[816px] border bg-white shadow-sm" />
        : <p className="p-4 text-sm text-muted-foreground" role="status">Rendering PDF page…</p>}
    </div>
  </section>;
}
