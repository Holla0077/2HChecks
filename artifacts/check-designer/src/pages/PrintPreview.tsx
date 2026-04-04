import { useState, useEffect } from "react";
import { useLocation, useParams } from "wouter";
import { ArrowLeft, Download, Printer, FileText, Plus, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getSavedOrders, updateOrderStatus, type SavedOrder, CHECK_TEMPLATES } from "@/lib/checkTypes";
import { generateCheckPdf, downloadPdf } from "@/lib/pdfGenerator";
import { generateMicrLine } from "@/lib/micrGenerator";
import { useToast } from "@/hooks/use-toast";

/* ─── Shared MICR bottom strip ─── */
function MicrStrip({ micrLine }: { micrLine: string }) {
  return (
    <div className="border-t border-gray-200 pt-1 mt-1">
      <div className="text-[5px] text-gray-300 overflow-hidden whitespace-nowrap leading-tight">
        {"AUTHORIZED CHECK • VOID IF ALTERED • ORIGINAL DOCUMENT • ".repeat(4)}
      </div>
      <div className="micr-font text-[9px] text-gray-800 tracking-widest leading-tight">
        {micrLine}
      </div>
      <div className="text-center text-[5px] text-red-500 leading-tight">
        ORIGINAL DOCUMENT — CONTAINS SECURITY FEATURES — DO NOT DUPLICATE
      </div>
    </div>
  );
}

/* ─── Shared subtle VOID watermark ─── */
function VoidWatermark() {
  return (
    <div
      className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
      style={{ transform: "rotate(-18deg)", opacity: 0.04 }}
      aria-hidden
    >
      <span style={{ fontSize: "clamp(28px,6vw,52px)", fontWeight: 900, color: "#1a3a6b", letterSpacing: "0.3em", whiteSpace: "nowrap" }}>
        VOID VOID VOID VOID VOID
      </span>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   BUSINESS CHECK PREVIEW  (matches real 3-per-page business check layout)
   ───────────────────────────────────────────────────────────────────────── */
function BusinessCheckPreview({ order, checkNumber }: { order: SavedOrder; checkNumber: number }) {
  const { checkData } = order;
  const micrLine = generateMicrLine(checkData.routingNumber, checkData.accountNumber, checkNumber);
  const today = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const fracRouting = checkData.routingNumber
    ? `${checkData.routingNumber.slice(0, 4)}-${checkData.routingNumber.slice(4, 8)} / ${checkData.routingNumber.slice(8)}`
    : "";

  return (
    <div
      className="relative w-full overflow-hidden border border-gray-400 rounded-sm"
      style={{
        aspectRatio: "8.5 / 3.5",
        fontFamily: "'Arial', sans-serif",
        background: "linear-gradient(135deg, #eef4fb 0%, #e8f0f8 40%, #edf5ed 100%)",
        backgroundImage: `
          linear-gradient(135deg, #eef4fb 0%, #e8f0f8 40%, #edf5ed 100%),
          repeating-linear-gradient(45deg, transparent, transparent 12px, rgba(100,140,200,0.03) 12px, rgba(100,140,200,0.03) 13px),
          repeating-linear-gradient(-45deg, transparent, transparent 12px, rgba(100,140,200,0.03) 12px, rgba(100,140,200,0.03) 13px)
        `,
      }}
      data-testid={`check-preview-${checkNumber}`}
    >
      {/* Left decorative accent bar */}
      <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#1a3a6b]" />

      <VoidWatermark />

      <div className="absolute inset-0 left-3 flex flex-col px-3 py-2 text-[9px]" style={{ fontFamily: "Arial, sans-serif" }}>
        {/* Row 1: Name/logo + check number top-right */}
        <div className="flex items-start justify-between">
          <div className="flex items-start gap-2">
            {checkData.logoDataUrl && (
              <img src={checkData.logoDataUrl} alt="Logo" className="h-7 w-7 object-contain shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-bold text-[11px] text-[#1a3a6b] leading-tight">{checkData.accountHolderName || "Business Name"}</div>
              <div className="text-gray-700 leading-tight">{checkData.address}</div>
              <div className="text-gray-700 leading-tight">{[checkData.city, checkData.state, checkData.zip].filter(Boolean).join(", ")}</div>
            </div>
          </div>
          <div className="text-right shrink-0 ml-2">
            <div className="font-bold text-[11px] text-gray-800">{String(checkNumber).padStart(4, "0")}</div>
            {fracRouting && <div className="text-[7px] text-gray-500">{fracRouting}</div>}
          </div>
        </div>

        {/* Row 2: Date line */}
        <div className="flex justify-end items-end gap-1 mt-1.5">
          <span className="text-[8px] text-gray-500 font-semibold">Date</span>
          <span className="border-b border-gray-500 text-[8px] text-gray-700 min-w-[110px] pb-px">{today}</span>
        </div>

        {/* Row 3: Pay to + amount box */}
        <div className="flex items-end gap-1 mt-1.5">
          <span className="text-[7.5px] text-gray-600 font-semibold whitespace-nowrap">Pay to the<br />order of</span>
          <div className="flex-1 border-b-2 border-gray-600 mb-0" />
          <div className="border-2 border-gray-600 px-1.5 py-px text-[9px] font-bold min-w-[72px] text-center bg-white/60">
            $
          </div>
        </div>

        {/* Row 4: Amount in words */}
        <div className="flex items-end gap-1 mt-1">
          <div className="flex-1 border-b border-gray-500" />
          <span className="text-[8px] text-gray-600 font-semibold whitespace-nowrap">Dollars</span>
        </div>

        {/* Row 5: Bank name */}
        <div className="mt-1.5">
          <div className="font-bold text-[9px] text-[#1a3a6b]">{checkData.bankName || "Bank Name"}</div>
          {checkData.bankAddress && <div className="text-[7px] text-gray-500">{checkData.bankAddress}</div>}
        </div>

        {/* Row 6: Memo + Signature */}
        <div className="flex items-end gap-4 mt-auto mb-0.5">
          <div className="flex items-end gap-1 w-2/5">
            <span className="text-[7px] text-gray-500 font-semibold whitespace-nowrap">Memo</span>
            <span className="flex-1 border-b border-gray-500 pb-px text-[7px] text-gray-600">{checkData.memoDefault || ""}</span>
          </div>
          <div className="flex-1 flex flex-col items-center">
            <div className="w-full border-b border-gray-500" />
            <span className="text-[6px] text-gray-400 mt-0.5">Authorized Signature</span>
          </div>
        </div>

        <MicrStrip micrLine={micrLine} />
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   CASHIER'S CHECK PREVIEW
   ───────────────────────────────────────────────────────────────────────── */
function CashierCheckPreview({ order, checkNumber }: { order: SavedOrder; checkNumber: number }) {
  const { checkData } = order;
  const micrLine = generateMicrLine(checkData.routingNumber, checkData.accountNumber, checkNumber);
  const today = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  return (
    <div
      className="relative w-full overflow-hidden border border-gray-400 rounded-sm"
      style={{
        aspectRatio: "8.5 / 5",
        fontFamily: "'Arial', sans-serif",
        background: "linear-gradient(160deg, #edf3fb 0%, #e6f0fb 50%, #eaf6ee 100%)",
      }}
      data-testid={`check-preview-${checkNumber}`}
    >
      {/* Left + top accent */}
      <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#1a3a6b]" />
      <div className="absolute left-1.5 top-0 right-0 h-[3px] bg-[#1a3a6b]" />

      <VoidWatermark />

      <div className="absolute inset-0 left-3 flex flex-col px-4 py-3 text-[9px]">
        {/* Bank header */}
        <div className="flex items-start justify-between border-b border-[#1a3a6b]/30 pb-2 mb-2">
          <div>
            <div className="font-bold text-[15px] text-[#1a3a6b] leading-tight">{checkData.bankName || "First National Bank"}</div>
            {checkData.bankAddress && <div className="text-[7.5px] text-gray-600">{checkData.bankAddress}</div>}
            <div className="text-[7px] text-gray-500 mt-0.5">Member FDIC · ABA {checkData.routingNumber || "XXXXXXXXX"}</div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[8px] font-bold text-gray-500 tracking-wide">CASHIER'S CHECK</div>
            <div className="font-bold text-[11px] text-gray-700 mt-0.5">No. {String(checkNumber).padStart(6, "0")}</div>
          </div>
        </div>

        {/* Date */}
        <div className="flex items-end gap-1 mb-1.5">
          <span className="text-[8px] text-gray-500 font-semibold">Date</span>
          <span className="border-b border-gray-500 text-[8px] text-gray-700 min-w-[110px] pb-px">{today}</span>
        </div>

        {/* Pay to + amount */}
        <div className="flex items-end gap-1 mb-1">
          <span className="text-[7.5px] text-gray-600 font-semibold whitespace-nowrap">Pay to the<br />order of</span>
          <div className="flex-1 border-b-2 border-gray-600" />
          <div className="border-2 border-gray-600 px-1.5 py-px text-[9px] font-bold min-w-[72px] text-center bg-white/60">$</div>
        </div>

        {/* Amount words */}
        <div className="flex items-end gap-1 mb-1.5">
          <div className="flex-1 border-b border-gray-500" />
          <span className="text-[8px] text-gray-600 font-semibold whitespace-nowrap">Dollars</span>
        </div>

        {/* Remitter */}
        <div className="flex items-end gap-1 mb-1.5">
          <span className="text-[7.5px] text-gray-500 font-semibold whitespace-nowrap">Purchased by (Remitter)</span>
          <div className="flex-1 border-b border-gray-500" />
        </div>

        {/* Security notice */}
        <div className="border border-[#1a3a6b]/20 bg-white/40 rounded px-2 py-1 text-[6.5px] text-gray-500 text-center mb-1.5">
          NON-NEGOTIABLE • PAYABLE IN U.S. FUNDS ONLY • VOID AFTER 90 DAYS<br />
          Issued by authorized bank officer. This document contains security features.
        </div>

        {/* Memo + Signature */}
        <div className="flex items-end gap-4 mt-auto mb-0.5">
          <div className="flex items-end gap-1 w-2/5">
            <span className="text-[7px] text-gray-500 font-semibold whitespace-nowrap">Memo</span>
            <span className="flex-1 border-b border-gray-500 pb-px text-[7px] text-gray-600">{checkData.memoDefault || ""}</span>
          </div>
          <div className="flex-1 flex flex-col items-center">
            <div className="w-full border-b border-gray-500" />
            <span className="text-[6px] text-gray-400 mt-0.5">Authorized Bank Officer Signature</span>
          </div>
        </div>

        <MicrStrip micrLine={micrLine} />
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   PERSONAL CHECK PREVIEW
   ───────────────────────────────────────────────────────────────────────── */
function PersonalCheckPreview({ order, checkNumber }: { order: SavedOrder; checkNumber: number }) {
  const { checkData } = order;
  const micrLine = generateMicrLine(checkData.routingNumber, checkData.accountNumber, checkNumber);
  const today = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const fracRouting = checkData.routingNumber
    ? `${checkData.routingNumber.slice(0, 4)}-${checkData.routingNumber.slice(4, 8)} / ${checkData.routingNumber.slice(8)}`
    : "";

  return (
    <div
      className="relative w-full overflow-hidden border border-gray-400 rounded-sm"
      style={{
        aspectRatio: "8.5 / 3.5",
        fontFamily: "'Arial', sans-serif",
        background: "linear-gradient(120deg, #f0f5ea 0%, #ebf4eb 50%, #e8f3f0 100%)",
      }}
      data-testid={`check-preview-${checkNumber}`}
    >
      {/* Left accent */}
      <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#2d5a1b]" />

      <VoidWatermark />

      <div className="absolute inset-0 left-3 flex flex-col px-3 py-2 text-[9px]">
        {/* Row 1: Name/address + check number */}
        <div className="flex items-start justify-between">
          <div>
            <div className="font-bold text-[11px] text-[#2d5a1b] leading-tight">{checkData.accountHolderName || "Account Holder"}</div>
            <div className="text-gray-700 leading-tight">{checkData.address}</div>
            <div className="text-gray-700 leading-tight">{[checkData.city, checkData.state, checkData.zip].filter(Boolean).join(", ")}</div>
          </div>
          <div className="text-right shrink-0 ml-2">
            <div className="font-bold text-[11px] text-gray-800">{String(checkNumber).padStart(4, "0")}</div>
            {fracRouting && <div className="text-[7px] text-gray-500">{fracRouting}</div>}
          </div>
        </div>

        {/* Date */}
        <div className="flex justify-end items-end gap-1 mt-1.5">
          <span className="text-[8px] text-gray-500 font-semibold">Date</span>
          <span className="border-b border-gray-500 text-[8px] text-gray-700 min-w-[110px] pb-px">{today}</span>
        </div>

        {/* Pay to + amount */}
        <div className="flex items-end gap-1 mt-1.5">
          <span className="text-[7.5px] text-gray-600 font-semibold whitespace-nowrap">Pay to the<br />order of</span>
          <div className="flex-1 border-b-2 border-gray-600" />
          <div className="border-2 border-gray-600 px-1.5 py-px text-[9px] font-bold min-w-[72px] text-center bg-white/60">$</div>
        </div>

        {/* Amount words */}
        <div className="flex items-end gap-1 mt-1">
          <div className="flex-1 border-b border-gray-500" />
          <span className="text-[8px] text-gray-600 font-semibold whitespace-nowrap">Dollars</span>
        </div>

        {/* Bank */}
        <div className="mt-1.5">
          <div className="font-bold text-[9px] text-[#2d5a1b]">{checkData.bankName || "Bank Name"}</div>
          {checkData.bankAddress && <div className="text-[7px] text-gray-500">{checkData.bankAddress}</div>}
        </div>

        {/* Memo + Signature */}
        <div className="flex items-end gap-4 mt-auto mb-0.5">
          <div className="flex items-end gap-1 w-2/5">
            <span className="text-[7px] text-gray-500 font-semibold whitespace-nowrap">Memo</span>
            <span className="flex-1 border-b border-gray-500 pb-px text-[7px] text-gray-600">{checkData.memoDefault || ""}</span>
          </div>
          <div className="flex-1 flex flex-col items-center">
            <div className="w-full border-b border-gray-500" />
            <span className="text-[6px] text-gray-400 mt-0.5">Authorized Signature</span>
          </div>
        </div>

        <MicrStrip micrLine={micrLine} />
      </div>
    </div>
  );
}

/* ─── Route to correct preview component by templateId ─── */
function CheckPreviewCard({ order, checkNumber }: { order: SavedOrder; checkNumber: number }) {
  const { templateId } = order.checkData;
  if (templateId === "cashier") {
    return <CashierCheckPreview order={order} checkNumber={checkNumber} />;
  }
  if (templateId === "personal-standard") {
    return <PersonalCheckPreview order={order} checkNumber={checkNumber} />;
  }
  return <BusinessCheckPreview order={order} checkNumber={checkNumber} />;
}

/* ─────────────────────────────────────────────────────────────────────────
   PRINT PREVIEW PAGE
   ───────────────────────────────────────────────────────────────────────── */
export default function PrintPreview() {
  const params = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [order, setOrder] = useState<SavedOrder | null>(null);
  const [generating, setGenerating] = useState(false);
  const [previewCount, setPreviewCount] = useState(1);

  useEffect(() => {
    const orders = getSavedOrders();
    setOrder(
      params.id === "latest"
        ? (orders[0] ?? null)
        : (orders.find((o) => o.id === params.id) ?? null)
    );
  }, [params.id]);

  if (!order) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 p-6">
        <FileText className="w-12 h-12 text-muted-foreground opacity-30" />
        <p className="text-muted-foreground">Order not found</p>
        <Button onClick={() => setLocation("/")} data-testid="button-go-home">Go Home</Button>
      </div>
    );
  }

  const { checkData } = order;
  const template = CHECK_TEMPLATES.find((t) => t.id === checkData.templateId);

  async function handleGeneratePdf() {
    if (!order) return;
    setGenerating(true);
    try {
      const bytes = await generateCheckPdf(order.checkData);
      const filename = `checks_${checkData.accountHolderName.replace(/\s+/g, "_")}_${checkData.startingCheckNumber}.pdf`;
      downloadPdf(bytes, filename);
      updateOrderStatus(order.id, "exported");
      toast({ title: "PDF downloaded!", description: filename });
    } catch (err) {
      toast({ title: "PDF generation failed", description: String(err), variant: "destructive" });
    } finally {
      setGenerating(false);
    }
  }

  function handlePrint() {
    window.print();
    updateOrderStatus(order!.id, "printed");
  }

  const maxPreview = Math.min(checkData.quantity, 5);
  const previewChecks = Array.from(
    { length: Math.min(previewCount, maxPreview) },
    (_, i) => checkData.startingCheckNumber + i
  );

  return (
    <div className="flex-1 p-6 max-w-4xl mx-auto w-full">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Button variant="ghost" size="icon" onClick={() => setLocation("/")} data-testid="button-back">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold" data-testid="text-preview-title">Print Preview</h1>
          <p className="text-muted-foreground text-sm">
            {checkData.accountHolderName} · {template?.name ?? "Check"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handlePrint} data-testid="button-print">
            <Printer className="w-4 h-4 mr-2" />
            Print
          </Button>
          <Button onClick={handleGeneratePdf} disabled={generating} data-testid="button-generate-pdf">
            <Download className="w-4 h-4 mr-2" />
            {generating ? "Generating..." : "Download PDF"}
          </Button>
        </div>
      </div>

      {/* Order info */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Account", value: checkData.accountHolderName },
          { label: "Bank", value: checkData.bankName },
          { label: "Template", value: template?.name ?? "Custom" },
          { label: "Quantity", value: `${checkData.quantity} checks` },
        ].map(({ label, value }) => (
          <Card key={label} className="py-3">
            <CardContent className="p-0 px-4">
              <div className="text-xs text-muted-foreground">{label}</div>
              <div className="font-medium text-sm truncate">{value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Preview quantity selector */}
      <div className="flex items-center gap-3 mb-4">
        <span className="text-sm font-medium">Preview checks:</span>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" className="h-7 w-7"
            onClick={() => setPreviewCount(Math.max(1, previewCount - 1))}
            disabled={previewCount <= 1}
            data-testid="button-preview-count-decrease">
            <Minus className="w-3 h-3" />
          </Button>
          <span className="text-sm w-6 text-center" data-testid="text-preview-count">{previewCount}</span>
          <Button variant="outline" size="icon" className="h-7 w-7"
            onClick={() => setPreviewCount(Math.min(maxPreview, previewCount + 1))}
            disabled={previewCount >= maxPreview}
            data-testid="button-preview-count-increase">
            <Plus className="w-3 h-3" />
          </Button>
        </div>
        <span className="text-xs text-muted-foreground">(showing up to {maxPreview} of {checkData.quantity})</span>
      </div>

      {/* Check previews */}
      <div className="space-y-4">
        {previewChecks.map((checkNum) => (
          <CheckPreviewCard key={checkNum} order={order} checkNumber={checkNum} />
        ))}
      </div>

      {/* MICR details */}
      <Card className="mt-6">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">MICR Line Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="font-mono text-sm bg-muted rounded px-3 py-2 tracking-widest" data-testid="text-micr-line">
            {generateMicrLine(checkData.routingNumber, checkData.accountNumber, checkData.startingCheckNumber)}
          </div>
          <div className="grid grid-cols-3 gap-3 text-xs text-muted-foreground">
            <div><span className="font-medium text-foreground">Routing: </span>{checkData.routingNumber}</div>
            <div><span className="font-medium text-foreground">Account: </span>{checkData.accountNumber}</div>
            <div><span className="font-medium text-foreground">Starting Check: </span>#{checkData.startingCheckNumber}</div>
          </div>
        </CardContent>
      </Card>

      {/* Security features */}
      <Card className="mt-4">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Applied Security Features</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {[
              "Watermark Background",
              "VOID Pantograph",
              "Microprint Border",
              "Chemical Wash Warning",
              "Sequential Numbering",
              "MICR E-13B Line",
            ].map((feature) => (
              <Badge key={feature} variant="secondary" className="text-xs"
                data-testid={`badge-security-${feature.toLowerCase().replace(/\s+/g, "-")}`}>
                {feature}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
