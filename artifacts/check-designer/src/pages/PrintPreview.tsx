/**
 * PrintPreview — screen-faithful check renderings
 *
 * Proportions mirror the PDF generator exactly:
 *   Check : 8.5" × 3.5"  → aspect-ratio 8.5/3.5
 *   Margins L/R : 0.25"  → 2.94 % of width  (≈ 3 %)
 *   MICR band   : 0.625" → 17.86% of height (≈ 18%)
 *   Sig line    : ≥1.25" above bottom → ≈ 38% from top
 *
 * All positions are expressed as CSS percentage strings so the preview
 * scales correctly at any rendered width.
 */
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

/* ────────────────────────────────────────────────────────────────────────────
   SHARED PRIMITIVES
   ──────────────────────────────────────────────────────────────────────────── */

/** Convert a y-value (pts from check bottom) to a CSS top-percentage string. */
function top(yFromBottom: number, checkH = 252): string {
  return `${((checkH - yFromBottom) / checkH) * 100}%`;
}

/** Map left-pt to a CSS left-percentage string. */
function left(xPt: number, checkW = 612): string {
  return `${(xPt / checkW) * 100}%`;
}

/**
 * Thin horizontal rule rendered as a 1px div.
 */
function Rule({
  fromLeft, fromRight, atY, color = "rgba(100,102,106,0.55)", height = "0.7px",
}: {
  fromLeft?: number; fromRight?: number; atY: number;
  color?: string; height?: string;
}) {
  return (
    <div
      style={{
        position: "absolute",
        top: top(atY),
        left:  fromLeft  != null ? left(fromLeft)        : undefined,
        right: fromRight != null ? left(612 - fromRight) : undefined,
        height,
        background: color,
      }}
    />
  );
}

/** A single field label */
function Label({ children, atX, atY, size = "0.52em", color = "#666" }: {
  children: React.ReactNode; atX: number; atY: number; size?: string; color?: string;
}) {
  return (
    <span style={{ position: "absolute", top: top(atY), left: left(atX), fontSize: size, color, whiteSpace: "nowrap" }}>
      {children}
    </span>
  );
}

/** Microprint strip */
function Microprint() {
  const text = "AUTHORIZED CHECK  •  VOID IF ALTERED  •  ORIGINAL DOCUMENT  •  ";
  return (
    <div style={{
      position: "absolute", top: top(32), left: left(18), right: left(18),
      fontSize: "0.32em", color: "rgba(150,152,158,0.7)",
      overflow: "hidden", whiteSpace: "nowrap", lineHeight: 1,
    }}>
      {text.repeat(6)}
    </div>
  );
}

/** Chemical-wash warning */
function ChemWarn() {
  return (
    <div style={{
      position: "absolute", top: top(5), left: 0, right: 0,
      textAlign: "center", fontSize: "0.30em",
      color: "rgba(160,20,20,0.75)", lineHeight: 1,
    }}>
      ORIGINAL DOCUMENT — CONTAINS SECURITY FEATURES — DO NOT DUPLICATE OR ALTER
    </div>
  );
}

/** MICR bottom band – left-aligned for personal, centered otherwise */
function MicrBand({ micrLine, checkType }: { micrLine: string; checkType: string }) {
  const isPersonal = checkType === 'personal';
  return (
    <>
      <div style={{
        position: "absolute", top: top(45), left: 0, right: 0,
        height: "0.5px", background: "rgba(140,142,148,0.4)",
      }} />
      <Microprint />
      <div
        data-testid="text-micr-line"
        style={{
          position: "absolute", top: top(19),
          left: isPersonal ? '3.5%' : 0,
          right: isPersonal ? undefined : 0,
          textAlign: isPersonal ? 'left' : 'center',
          fontFamily: "'MICR E13B', 'Courier New', monospace",
          fontSize: "1.1em",
          letterSpacing: "0.18em",
          color: "#0a0a0c",
          lineHeight: 1,
          fontWeight: "normal",
        }}
      >
        {micrLine}
      </div>
      <ChemWarn />
    </>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
   ABA FRACTIONAL ROUTING (respects customFractionalRouting)
   ──────────────────────────────────────────────────────────────────────────── */
function abaFraction(routing: string, custom?: string): string {
  if (custom && custom.trim().length > 0) return custom.trim();
  if (!routing || routing.length < 9) return "";
  return `${routing.slice(0, 2)}-${routing.slice(2, 4)}${routing.slice(4, 8)} / ${routing.slice(8)}`;
}

/* ────────────────────────────────────────────────────────────────────────────
   CHECK PAPER wrapper
   ──────────────────────────────────────────────────────────────────────────── */
function CheckPaper({
  children, tint = "#edf2fb", testId,
}: {
  children: React.ReactNode; tint?: string; testId: string;
}) {
  return (
    <div
      data-testid={testId}
      style={{
        position: "relative",
        width: "100%",
        aspectRatio: "8.5 / 3.5",
        overflow: "hidden",
        fontFamily: "Georgia, 'Times New Roman', serif",
        fontSize: "clamp(10px, 1.6vw, 16px)",
        border: "0.8px solid #9ca3af",
        borderRadius: "1px",
        background: tint,
        backgroundImage: `
          repeating-linear-gradient(45deg, transparent, transparent 14px, rgba(100,130,200,0.025) 14px, rgba(100,130,200,0.025) 15px),
          repeating-linear-gradient(-45deg, transparent, transparent 14px, rgba(100,130,200,0.025) 14px, rgba(100,130,200,0.025) 15px)
        `,
      }}
    >
      {children}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
   BUSINESS CHECK PREVIEW
   ──────────────────────────────────────────────────────────────────────────── */
function BusinessCheckPreview({ order, checkNumber }: { order: SavedOrder; checkNumber: number }) {
  const { checkData } = order;
  const micrLine = checkData.customMicrFormat
    ? checkData.customMicrFormat
    : generateMicrLine(checkData.routingNumber, checkData.accountNumber, checkNumber);
  const frac = abaFraction(checkData.routingNumber, checkData.customFractionalRouting);
  const csz  = [checkData.city, checkData.state, checkData.zip].filter(Boolean).join(", ");

  return (
    <CheckPaper tint="#edf2fb" testId={`check-preview-${checkNumber}`}>

      {/* ── Header Row ── */}

      {/* Company Name (0.5", 3.0") */}
      <span style={{
        position: "absolute", top: top(216), left: left(36),
        fontWeight: "bold", fontSize: "0.85em", color: "#162e52", whiteSpace: "nowrap",
      }}>
        {checkData.accountHolderName || "Company Name"}
      </span>
      {/* Company Address */}
      <Label atX={36} atY={202} color="#333">{checkData.address}</Label>
      <Label atX={36} atY={189} color="#333">{csz}</Label>

      {/* Bank Name (centered at 4.25", 3.0") */}
      {checkData.bankName && (
        <div style={{
          position: "absolute", top: top(216), left: 0, right: 0,
          textAlign: "center", fontWeight: "bold", fontSize: "0.85em", color: "#162e52",
        }}>
          {checkData.bankName}
        </div>
      )}
      {/* Bank Address */}
      {checkData.bankAddress && (
        <div style={{
          position: "absolute", top: top(202), left: 0, right: 0,
          textAlign: "center", fontSize: "0.52em", color: "#888",
        }}>
          {checkData.bankAddress}
        </div>
      )}

      {/* Check Number (7.5", 3.0") — right-aligned */}
      <span style={{
        position: "absolute", top: top(216), right: left(36),
        fontWeight: "bold", fontSize: "0.85em", color: "#111",
      }}>
        {String(checkNumber).padStart(4, "0")}
      </span>
      {frac && (
        <span style={{
          position: "absolute", top: top(202), right: left(36),
          fontSize: "0.50em", color: "#777",
        }}>
          {frac}
        </span>
      )}

      {/* ── Middle Section: Transaction Details ── */}

      {/* Date (right-side: 6.5", 2.5") */}
      <Label atX={468} atY={180} color="#777">Date</Label>
      <Rule fromLeft={496} fromRight={576} atY={176} />
      {checkData.date && (
        <span style={{
          position: "absolute", top: top(176), left: left(496),
          fontSize: "0.52em", color: "#000",
        }}>
          {checkData.date}
        </span>
      )}
      {/* Pay to the / order of */}

      {/* Pay to the / Order of (0.5", 2.0") */}
      <Label atX={36} atY={144} color="#777">Pay to the Order of</Label>
      {/* Payee Line */}
      <Rule fromLeft={36} fromRight={468} atY={132} />
      {checkData.payeeName && (
        <span style={{
          position: "absolute", top: top(134), left: left(36),
          fontSize: "0.52em", color: "#000",
        }}>
          {checkData.payeeName}
        </span>
      )}

      {/* Amount Box (7.0", 2.0") */}
      <div style={{
        position: "absolute", top: top(130), left: left(504), right: left(36),
        height: "8%", border: "0.7px solid #9ca3af",
        background: "rgba(245,247,252,0.9)", display: "flex", alignItems: "center",
        paddingLeft: "1.5%",
      }}>
        <span style={{ fontWeight: "bold", fontSize: "0.78em" }}>$</span>
        {checkData.amountNumeric && (
          <span style={{ fontWeight: "bold", fontSize: "0.78em", marginLeft: '4px' }}>
            {checkData.amountNumeric}
          </span>
        )}
      </div>

      {/* Legal Amount line (0.5", 1.6") with DOLLARS */}
      <Rule fromLeft={36} fromRight={468} atY={115} />
      <Label atX={472} atY={117} color="#777">DOLLARS</Label>
      {checkData.amountWords && (
        <span style={{
          position: "absolute", top: top(117), left: left(36),
          fontSize: "0.52em", color: "#000",
        }}>
          {checkData.amountWords}
        </span>
      )}

      {/* ── Lower-Middle Section ── */}

      {/* Signature Line (5.5", 0.7") */}
      <Rule fromLeft={396} fromRight={576} atY={50} />
      <Label atX={420} atY={40} color="#999" size="0.44em">Authorized Signature</Label>

      {/* Memo Line (0.5", 0.7") */}
      <Label atX={36} atY={50} color="#888">Memo</Label>
      <Rule fromLeft={76} fromRight={300} atY={50} />
      {checkData.memoDefault && (
        <span style={{
          position: "absolute", top: top(52), left: left(76),
          fontSize: "0.52em", color: "#555",
        }}>
          {checkData.memoDefault}
        </span>
      )}

      <MicrBand micrLine={micrLine} checkType={checkData.checkType} />
    </CheckPaper>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
   PERSONAL CHECK PREVIEW
   ──────────────────────────────────────────────────────────────────────────── */
function PersonalCheckPreview({ order, checkNumber }: { order: SavedOrder; checkNumber: number }) {
  const { checkData } = order;
  const micrLine = checkData.customMicrFormat
    ? checkData.customMicrFormat
    : generateMicrLine(checkData.routingNumber, checkData.accountNumber, checkNumber);
  const frac = abaFraction(checkData.routingNumber, checkData.customFractionalRouting);
  const csz  = [checkData.city, checkData.state, checkData.zip].filter(Boolean).join(", ");

  return (
    <CheckPaper tint="#eef4ee" testId={`check-preview-${checkNumber}`}>

      {/* Name & address */}
      <span style={{
        position: "absolute", top: top(228), left: left(18),
        fontWeight: "bold", fontSize: "0.85em", color: "#1a2a1a", whiteSpace: "nowrap",
      }}>
        {checkData.accountHolderName || "Account Holder"}
      </span>
      <Label atX={18} atY={215} color="#333">{checkData.address}</Label>
      <Label atX={18} atY={205} color="#333">{csz}</Label>

      {/* Check number & fractional routing */}
      <span style={{
        position: "absolute", top: top(228), right: left(18),
        fontWeight: "bold", fontSize: "0.82em", color: "#111",
      }}>
        {String(checkNumber).padStart(4, "0")}
      </span>
      {frac && (
        <span style={{
          position: "absolute", top: top(215), right: left(18),
          fontSize: "0.48em", color: "#888",
        }}>
          {frac}
        </span>
      )}

      {/* Date line */}
      <Label atX={370} atY={183} color="#777">Date</Label>
      <Rule fromLeft={393} fromRight={594} atY={177} />

      {/* Pay to the / order of */}
      <Label atX={18} atY={162} color="#777">Pay to the</Label>
      <Label atX={18} atY={148} color="#777">order of</Label>
      <Rule fromLeft={68} fromRight={472} atY={144} />

      {/* Amount box */}
      <div style={{
        position: "absolute", top: top(139), left: left(474), right: left(18),
        height: "6.5%", border: "0.7px solid #9ca3af",
        background: "rgba(245,248,245,0.9)", display: "flex", alignItems: "center",
        paddingLeft: "2%",
      }}>
        <span style={{ fontWeight: "bold", fontSize: "0.78em" }}>$</span>
      </div>

      {/* Amount in words */}
      <Rule fromLeft={18} fromRight={472} atY={124} />
      <Label atX={475} atY={128} color="#777">Dollars</Label>

      {/* Bank name */}
      <div style={{
        position: "absolute", top: top(100), left: left(18),
        fontWeight: "bold", fontSize: "0.75em", color: "#1a2a1a",
        letterSpacing: "0.01em",
      }}>
        {checkData.bankName || "Bank Name"}
      </div>

      {/* Memo & Signature (same line, y=60) */}
      <Label atX={18} atY={60} color="#888">Memo</Label>
      <Rule fromLeft={50} fromRight={285} atY={56} />
      <Rule fromLeft={316} fromRight={594} atY={56} />
      <Label atX={344} atY={48} color="#999" size="0.44em">Authorized Signature</Label>

      <MicrBand micrLine={micrLine} checkType={checkData.checkType} />
    </CheckPaper>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
   CASHIER'S CHECK PREVIEW
   ──────────────────────────────────────────────────────────────────────────── */
function CashierCheckPreview({ order, checkNumber }: { order: SavedOrder; checkNumber: number }) {
  const { checkData } = order;
  const micrLine = checkData.customMicrFormat
    ? checkData.customMicrFormat
    : generateMicrLine(checkData.routingNumber, checkData.accountNumber, checkNumber);

  return (
    <CheckPaper tint="#edf0f8" testId={`check-preview-${checkNumber}`}>

      {/* Warning banner */}
      <div style={{
        position: "absolute", top: top(248), left: 0, right: 0,
        textAlign: "center", fontSize: "0.38em", letterSpacing: "0.08em",
        color: "#4a5a7a", fontWeight: "bold",
      }}>
        WARNING: THIS DOCUMENT HAS SECURITY FEATURES IN THE PAPER
      </div>

      {/* Bank name (large, centred) */}
      <div style={{
        position: "absolute", top: top(230), left: 0, right: 0,
        textAlign: "center",
        fontWeight: "bold", fontSize: "1.12em", color: "#162e52",
        lineHeight: 1,
      }}>
        {checkData.bankName || "First National Bank"}
      </div>

      {/* Bank address + FDIC */}
      {checkData.bankAddress && (
        <div style={{
          position: "absolute", top: top(213), left: 0, right: 0,
          textAlign: "center", fontSize: "0.46em", color: "#888",
        }}>
          {checkData.bankAddress}
        </div>
      )}
      <div style={{
        position: "absolute", top: top(203), left: 0, right: 0,
        textAlign: "center", fontSize: "0.40em", color: "#aaa",
      }}>
        Member FDIC  ·  ABA {checkData.routingNumber || "XXXXXXXXX"}
      </div>

      {/* Check number (top-right) */}
      <span style={{
        position: "absolute", top: top(230), right: left(18),
        fontWeight: "bold", fontSize: "0.78em", color: "#222",
      }}>
        No. {String(checkNumber).padStart(6, "0")}
      </span>

      {/* Thin rule below bank header */}
      <Rule fromLeft={18} fromRight={594} atY={195} color="rgba(100,110,140,0.35)" />

      {/* DATE line */}
      <Label atX={388} atY={187} color="#777">DATE</Label>
      <Rule fromLeft={414} fromRight={594} atY={181} />
      {checkData.date && (
        <span style={{
          position: "absolute", top: top(181), left: left(414),
          fontSize: "0.46em", color: "#000",
        }}>
          {checkData.date}
        </span>
      )}

      {/* PAY TO THE / ORDER OF */}
      <div style={{
        position: "absolute", top: top(168), left: left(18),
        fontSize: "0.52em", fontWeight: "bold", color: "#444", letterSpacing: "0.04em",
      }}>
        PAY TO THE
      </div>
      <div style={{
        position: "absolute", top: top(158), left: left(18),
        fontSize: "0.52em", fontWeight: "bold", color: "#444", letterSpacing: "0.04em",
      }}>
        ORDER OF
      </div>
      <Rule fromLeft={88} fromRight={467} atY={154} />
      {checkData.payeeName && (
        <span style={{
          position: "absolute", top: top(155), left: left(88),
          fontSize: "0.52em", color: "#000",
        }}>
          {checkData.payeeName}
        </span>
      )}

      {/* Amount box */}
      <div style={{
        position: "absolute", top: top(165), left: left(469), right: left(18),
        height: "7%", border: "0.9px solid #8896b0",
        background: "rgba(243,245,252,0.95)", display: "flex", alignItems: "center",
        paddingLeft: "2%",
      }}>
        <span style={{ fontWeight: "bold", fontSize: "0.82em" }}>$</span>
        {checkData.amountNumeric && (
          <span style={{ fontWeight: "bold", fontSize: "0.82em", marginLeft: '4px' }}>
            {checkData.amountNumeric}
          </span>
        )}
      </div>

      {/* Amount words */}
      <Rule fromLeft={18} fromRight={467} atY={137} />
      <Label atX={470} atY={142} color="#777">Dollars</Label>

      {/* CASHIER'S CHECK body label */}
      <div style={{
        position: "absolute", top: top(122), left: left(18),
        fontWeight: "bold", fontSize: "0.88em", color: "#162e52",
        letterSpacing: "0.01em",
      }}>
        CASHIER'S CHECK
      </div>

      {/* Indemnity text */}
      <div style={{
        position: "absolute", top: top(110), left: left(18), width: "46%",
        fontSize: "0.34em", color: "#555", lineHeight: 1.45,
      }}>
        THE PURCHASE OF AN INDEMNITY BOND WILL BE REQUIRED BEFORE
        ANY CASHIER'S CHECK OF THIS BANK WILL BE REPLACED OR
        REFUNDED IN THE EVENT IT IS LOST, MISPLACED, OR STOLEN.
      </div>

      {/* Authorized Signature */}
      <Rule fromLeft={320} fromRight={594} atY={86} />
      <Label atX={356} atY={78} color="#999" size="0.42em">Authorized Signature</Label>

      <MicrBand micrLine={micrLine} checkType={checkData.checkType} />
    </CheckPaper>
  );
}

/* ── Route to correct preview by templateId ── */
function CheckPreviewCard({ order, checkNumber }: { order: SavedOrder; checkNumber: number }) {
  switch (order.checkData.templateId) {
    case "cashier":           return <CashierCheckPreview  order={order} checkNumber={checkNumber} />;
    case "personal-standard": return <PersonalCheckPreview order={order} checkNumber={checkNumber} />;
    default:                  return <BusinessCheckPreview order={order} checkNumber={checkNumber} />;
  }
}

/* ════════════════════════════════════════════════════════════════════════════
   PRINT PREVIEW PAGE
   ════════════════════════════════════════════════════════════════════════════ */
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
        : (orders.find(o => o.id === params.id) ?? null)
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
  const template = CHECK_TEMPLATES.find(t => t.id === checkData.templateId);

  async function handleGeneratePdf() {
    if (!order) return;
    setGenerating(true);
    try {
      const bytes = await generateCheckPdf(
        checkData,
        checkData.printMode || 'blank',
        checkData.backgroundColor || '#E8F4FD'
      );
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

  const maxPreview   = Math.min(checkData.quantity, 5);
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
            <Printer className="w-4 h-4 mr-2" />Print
          </Button>
          <Button onClick={handleGeneratePdf} disabled={generating} data-testid="button-generate-pdf">
            <Download className="w-4 h-4 mr-2" />
            {generating ? "Generating…" : "Download PDF"}
          </Button>
        </div>
      </div>

      {/* Order info */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Account", value: checkData.accountHolderName },
          { label: "Bank",    value: checkData.bankName },
          { label: "Template",value: template?.name ?? "Custom" },
          { label: "Quantity",value: `${checkData.quantity} checks` },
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
            disabled={previewCount <= 1} data-testid="button-preview-count-decrease">
            <Minus className="w-3 h-3" />
          </Button>
          <span className="text-sm w-6 text-center" data-testid="text-preview-count">{previewCount}</span>
          <Button variant="outline" size="icon" className="h-7 w-7"
            onClick={() => setPreviewCount(Math.min(maxPreview, previewCount + 1))}
            disabled={previewCount >= maxPreview} data-testid="button-preview-count-increase">
            <Plus className="w-3 h-3" />
          </Button>
        </div>
        <span className="text-xs text-muted-foreground">(showing up to {maxPreview} of {checkData.quantity})</span>
      </div>

      {/* Check previews */}
      <div className="space-y-4">
        {previewChecks.map(n => (
          <CheckPreviewCard key={n} order={order} checkNumber={n} />
        ))}
      </div>

      {/* MICR details */}
      <Card className="mt-6">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">MICR Line Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="font-mono text-sm bg-muted rounded px-3 py-2 tracking-widest" data-testid="text-micr-line">
            {checkData.customMicrFormat
              ? checkData.customMicrFormat
              : generateMicrLine(checkData.routingNumber, checkData.accountNumber, checkData.startingCheckNumber)}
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
              "Microprint Security Strip",
              "Chemical Wash Warning",
              "Sequential Numbering",
              "MICR E-13B Line",
              "MICR Clear Band",
              "ABA Fractional Routing",
            ].map(f => (
              <Badge key={f} variant="secondary" className="text-xs"
                data-testid={`badge-security-${f.toLowerCase().replace(/\s+/g, "-")}`}>
                {f}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}