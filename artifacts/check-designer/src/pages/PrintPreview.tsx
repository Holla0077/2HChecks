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

/* ─── Shared bottom strip (microprint + MICR + warning) ─── */
function CheckBottomStrip({ micrLine }: { micrLine: string }) {
  return (
    <>
      <div className="text-[5px] text-gray-400 overflow-hidden whitespace-nowrap">
        AUTHORIZED CHECK • VOID IF ALTERED • ORIGINAL DOCUMENT • AUTHORIZED CHECK • VOID IF ALTERED •
      </div>
      <div className="micr-font text-[8px] text-gray-800 tracking-widest mt-0.5">
        {micrLine}
      </div>
      <div className="text-center text-[5px] text-red-600">
        ORIGINAL DOCUMENT — CONTAINS SECURITY FEATURES — DO NOT DUPLICATE
      </div>
    </>
  );
}

/* ─── Shared VOID watermark overlay ─── */
function VoidWatermark() {
  return (
    <div
      className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
      style={{ transform: "rotate(15deg)", opacity: 0.06 }}
      aria-hidden
    >
      <span className="text-3xl font-bold text-blue-800 tracking-widest whitespace-nowrap">
        VOID VOID VOID VOID
      </span>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   BUSINESS CHECK PREVIEW
   Logo (if present) top-left, name/address, date, payee, amount, bank,
   memo (bottom-left), signature (bottom-right)
   ───────────────────────────────────────────────────────────────────────── */
function BusinessCheckPreview({ order, checkNumber }: { order: SavedOrder; checkNumber: number }) {
  const { checkData } = order;
  const micrLine = generateMicrLine(checkData.routingNumber, checkData.accountNumber, checkNumber);
  const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "2-digit", day: "2-digit" });

  return (
    <div
      className="check-paper check-security-bg void-pattern border border-gray-300 rounded-sm w-full relative overflow-hidden"
      style={{ aspectRatio: "8.5 / 3.5", fontFamily: "Arial, sans-serif" }}
      data-testid={`check-preview-${checkNumber}`}
    >
      <VoidWatermark />

      {/* Top dark bar */}
      <div className="absolute top-0 left-0 right-0 h-5 bg-[#0f2d61] flex items-center justify-end px-3">
        <span className="text-white text-[9px] font-bold">No. {String(checkNumber).padStart(4, "0")}</span>
      </div>

      <div className="absolute top-6 left-3 right-3 bottom-1 flex flex-col justify-between text-[9px]">
        {/* Name + address (logo offset handled below) */}
        <div className="flex items-start gap-2">
          {checkData.logoDataUrl && (
            <img src={checkData.logoDataUrl} alt="Logo" className="h-8 w-8 object-contain shrink-0" />
          )}
          <div>
            <div className="font-bold text-[10px] text-[#0f2d61]">{checkData.accountHolderName || "Business Name"}</div>
            <div className="text-gray-600">{checkData.address}</div>
            <div className="text-gray-600">{[checkData.city, checkData.state, checkData.zip].filter(Boolean).join(", ")}</div>
          </div>
        </div>

        {/* Date */}
        <div className="flex justify-end">
          <span className="text-gray-400 text-[8px] mr-1">DATE</span>
          <span className="border-b border-gray-400 min-w-[80px] text-[8px]">{today}</span>
        </div>

        {/* Payee + amount */}
        <div className="flex items-end gap-1">
          <span className="text-gray-400 text-[8px] whitespace-nowrap">PAY TO THE ORDER OF</span>
          <div className="flex-1 border-b border-gray-400" />
          <div className="border border-gray-400 bg-gray-50 px-2 py-0.5 text-[9px] min-w-[60px] text-right">$_______</div>
        </div>

        {/* Amount words */}
        <div className="flex items-end gap-1">
          <div className="flex-1 border-b border-gray-400" />
          <span className="text-gray-400 text-[8px]">DOLLARS</span>
        </div>

        {/* Bank */}
        <div>
          <div className="font-bold text-[9px] text-[#0f2d61]">{checkData.bankName || "Bank Name"}</div>
          {checkData.bankAddress && <div className="text-[7px] text-gray-500">{checkData.bankAddress}</div>}
        </div>

        {/* Memo + Signature */}
        <div className="flex items-end gap-2">
          <div className="flex items-end gap-1 flex-1">
            <span className="text-gray-400 text-[7px]">MEMO</span>
            <span className="flex-1 border-b border-gray-400 text-[7px] text-gray-500">{checkData.memoDefault || ""}</span>
          </div>
          <div className="flex-1 text-center border-b border-gray-400">
            <span className="text-[6px] text-gray-400 block">AUTHORIZED SIGNATURE</span>
          </div>
        </div>

        <CheckBottomStrip micrLine={micrLine} />
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   CASHIER'S CHECK PREVIEW
   Bank name large centered, "CASHIER'S CHECK" title, payee, amount,
   security block, authorized signature, memo
   ───────────────────────────────────────────────────────────────────────── */
function CashierCheckPreview({ order, checkNumber }: { order: SavedOrder; checkNumber: number }) {
  const { checkData } = order;
  const micrLine = generateMicrLine(checkData.routingNumber, checkData.accountNumber, checkNumber);
  const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "2-digit", day: "2-digit" });

  return (
    <div
      className="check-paper check-security-bg border border-gray-300 rounded-sm w-full relative overflow-hidden"
      style={{ aspectRatio: "8.5 / 5.2", fontFamily: "Arial, sans-serif" }}
      data-testid={`check-preview-${checkNumber}`}
    >
      <VoidWatermark />

      {/* Top dark bar */}
      <div className="absolute top-0 left-0 right-0 h-7 bg-[#0f2d61] flex items-center px-4">
        <span className="text-white text-[10px] font-bold tracking-wider flex-1">CASHIER'S CHECK</span>
        <span className="text-white text-[9px]">No. {String(checkNumber).padStart(6, "0")}</span>
      </div>

      <div className="absolute top-8 left-4 right-4 bottom-1 flex flex-col gap-1 text-[9px]">
        {/* Bank name — large, centered */}
        <div className="text-center">
          <div className="font-bold text-[13px] text-[#0f2d61]">{checkData.bankName || "First National Bank"}</div>
          {checkData.bankAddress && <div className="text-[7px] text-gray-500">{checkData.bankAddress}</div>}
          <div className="text-[7px] text-gray-400">
            Member FDIC · ABA Routing: {checkData.routingNumber || "XXXXXXXXX"}
          </div>
        </div>

        <hr className="border-blue-200 my-0.5" />

        {/* Date */}
        <div className="flex items-end gap-1">
          <span className="text-gray-400 text-[8px] whitespace-nowrap">DATE</span>
          <span className="border-b border-gray-400 min-w-[100px] text-[8px]">{today}</span>
        </div>

        {/* Payee + amount */}
        <div className="flex items-end gap-1">
          <span className="text-gray-400 text-[8px] whitespace-nowrap">PAY TO THE ORDER OF</span>
          <div className="flex-1 border-b border-gray-400" />
          <div className="border border-gray-400 bg-gray-50 px-2 py-0.5 text-[9px] min-w-[64px] text-right">$_______</div>
        </div>

        {/* Amount words */}
        <div className="flex items-end gap-1">
          <span className="text-gray-400 text-[8px]">AND</span>
          <div className="flex-1 border-b border-gray-400" />
          <span className="text-gray-400 text-[8px]">DOLLARS</span>
        </div>

        {/* Remitter */}
        <div className="flex items-end gap-1">
          <span className="text-gray-400 text-[8px] whitespace-nowrap">PURCHASED BY (REMITTER)</span>
          <div className="flex-1 border-b border-gray-400" />
        </div>

        {/* Security block */}
        <div className="bg-blue-50/60 border border-blue-200 rounded px-2 py-1 text-[7px] text-gray-500 text-center">
          NON-NEGOTIABLE • PAYABLE IN U.S. FUNDS ONLY • VOID AFTER 90 DAYS<br />
          Issued by an authorized officer of the bank. Contains security printing features.
        </div>

        {/* Memo + Signature */}
        <div className="flex items-end gap-2 mt-auto">
          <div className="flex items-end gap-1 flex-1">
            <span className="text-gray-400 text-[7px]">MEMO / REF</span>
            <span className="flex-1 border-b border-gray-400 text-[7px] text-gray-500">{checkData.memoDefault || ""}</span>
          </div>
          <div className="text-center border-b border-gray-400 min-w-[110px]">
            <span className="text-[6px] text-gray-400 block">AUTHORIZED BANK OFFICER SIGNATURE</span>
          </div>
        </div>

        <CheckBottomStrip micrLine={micrLine} />
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   PERSONAL CHECK PREVIEW
   Name/address, bank name, date, payee, amount, memo + signature
   ───────────────────────────────────────────────────────────────────────── */
function PersonalCheckPreview({ order, checkNumber }: { order: SavedOrder; checkNumber: number }) {
  const { checkData } = order;
  const micrLine = generateMicrLine(checkData.routingNumber, checkData.accountNumber, checkNumber);
  const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "2-digit", day: "2-digit" });

  return (
    <div
      className="check-paper check-security-bg void-pattern border border-gray-300 rounded-sm w-full relative overflow-hidden"
      style={{ aspectRatio: "8.5 / 3.5", fontFamily: "Arial, sans-serif" }}
      data-testid={`check-preview-${checkNumber}`}
    >
      <VoidWatermark />

      {/* Top dark bar */}
      <div className="absolute top-0 left-0 right-0 h-5 bg-[#0f2d61] flex items-center justify-end px-3">
        <span className="text-white text-[9px] font-bold">No. {String(checkNumber).padStart(4, "0")}</span>
      </div>

      <div className="absolute top-6 left-3 right-3 bottom-1 flex flex-col justify-between text-[9px]">
        {/* Name + address */}
        <div>
          <div className="font-bold text-[10px] text-[#0f2d61]">{checkData.accountHolderName || "Account Holder"}</div>
          <div className="text-gray-600">{checkData.address}</div>
          <div className="text-gray-600">{[checkData.city, checkData.state, checkData.zip].filter(Boolean).join(", ")}</div>
        </div>

        {/* Date */}
        <div className="flex justify-end">
          <span className="text-gray-400 text-[8px] mr-1">DATE</span>
          <span className="border-b border-gray-400 min-w-[80px] text-[8px]">{today}</span>
        </div>

        {/* Payee + amount */}
        <div className="flex items-end gap-1">
          <span className="text-gray-400 text-[8px] whitespace-nowrap">PAY TO THE ORDER OF</span>
          <div className="flex-1 border-b border-gray-400" />
          <div className="border border-gray-400 bg-gray-50 px-2 py-0.5 text-[9px] min-w-[60px] text-right">$_______</div>
        </div>

        {/* Amount words */}
        <div className="flex items-end gap-1">
          <div className="flex-1 border-b border-gray-400" />
          <span className="text-gray-400 text-[8px]">DOLLARS</span>
        </div>

        {/* Bank */}
        <div>
          <div className="font-bold text-[9px] text-[#0f2d61]">{checkData.bankName || "Bank Name"}</div>
          {checkData.bankAddress && <div className="text-[7px] text-gray-500">{checkData.bankAddress}</div>}
        </div>

        {/* Memo + Signature */}
        <div className="flex items-end gap-2">
          <div className="flex items-end gap-1 flex-1">
            <span className="text-gray-400 text-[7px]">MEMO</span>
            <span className="flex-1 border-b border-gray-400 text-[7px] text-gray-500">{checkData.memoDefault || ""}</span>
          </div>
          <div className="flex-1 text-center border-b border-gray-400">
            <span className="text-[6px] text-gray-400 block">AUTHORIZED SIGNATURE</span>
          </div>
        </div>

        <CheckBottomStrip micrLine={micrLine} />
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
