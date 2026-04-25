/**
 * PDF Generator — Bank-Compliant Check Printing
 *
 * All coordinates use pdf-lib's convention: origin (0,0) = bottom-left of page.
 * Check slots are stacked top→bottom on a Letter page.
 *
 * Real-world dimensions enforced:
 *   Letter page  : 8.5" × 11"  → 612 × 792 pt
 *   Check slot   : 8.5" × 3.5" → 612 × 252 pt
 *   Side margins : 0.25"        → 18 pt
 *   Top margin   : 0.25"        → 18 pt
 *   MICR band    : 0.625"       → 45 pt  (bottom — NO design elements)
 *   Sig clearance: ≥1.25" above check bottom → sig line at y ≥ 90 pt
 *
 * Updated layout (Business / Personal):
 *   - Payee, amount, bank name lowered by 6pt
 *   - Memo & Signature on same line at y = 60 (just above MICR band)
 */

import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import type { CheckData } from "./checkTypes";
import { generateMicrLine } from "./micrGenerator";
import type { PrintMode, BackgroundColor } from "../hooks/usePrintOptions";

/* ── Constants ───────────────────────────────────────────────────────────── */
const PPI      = 72;
const LETTER_W = 8.5 * PPI;   // 612
const LETTER_H = 11  * PPI;   // 792
const CHECK_W  = 8.5 * PPI;   // 612
const CHECK_H  = 3.5 * PPI;   // 252

const ML = 18;                 // left  margin (0.25")
const MR = CHECK_W - 18;      // right content edge (594)
const MICR_BAND = 45;         // MICR clear-band height (0.625")

/* ── Colour palette ───────────────────────────────────────────────────────── */
const C = {
  black   : rgb(0.08, 0.08, 0.10),
  inkBlue : rgb(0.08, 0.22, 0.45),
  label   : rgb(0.38, 0.38, 0.42),
  dim     : rgb(0.55, 0.55, 0.58),
  rule    : rgb(0.60, 0.62, 0.65),
  micrClr : rgb(0.10, 0.10, 0.12),
  micro   : rgb(0.62, 0.62, 0.65),
  secRed  : rgb(0.78, 0.12, 0.12),
  white   : rgb(1,    1,    1   ),
  bgTint  : rgb(0.965,0.972,0.985),
};

/* ── Font container ───────────────────────────────────────────────────────── */
type Fonts = {
  reg  : Awaited<ReturnType<PDFDocument["embedFont"]>>;
  bold : Awaited<ReturnType<PDFDocument["embedFont"]>>;
  mono : Awaited<ReturnType<PDFDocument["embedFont"]>>;
  micr : Awaited<ReturnType<PDFDocument["embedFont"]>>;
};

async function embedFonts(doc: PDFDocument): Promise<Fonts> {
  const fontkit = await import('@pdf-lib/fontkit');
  doc.registerFontkit(fontkit.default || fontkit);

  let micrFont = await doc.embedFont(StandardFonts.Courier);
  try {
    const resp = await fetch('/fonts/micr-e13b.ttf');
    if (resp.ok) {
      const bytes = new Uint8Array(await resp.arrayBuffer());
      micrFont = await doc.embedFont(bytes);
    }
  } catch { /* keep Courier as fallback */ }

  return {
    reg  : await doc.embedFont(StandardFonts.TimesRoman),
    bold : await doc.embedFont(StandardFonts.TimesRomanBold),
    mono : await doc.embedFont(StandardFonts.Courier),
    micr : micrFont,
  };
}

/* ── MICR sanitiser (font‑specific mapping: A=Transit, D=On‑Us, C=Amount, B=Dash) ── */
function sanitizeMicr(line: string): string {
  return line
    .replace(/⑆/g, "A")
    .replace(/⑉/g, "D")
    .replace(/⑈/g, "C")
    .replace(/⑇/g, "B");
}

/* ── ABA fractional routing (uses custom override if provided) ──────────── */
function abaFraction(routing: string, custom?: string): string {
  if (custom && custom.trim().length > 0) return custom.trim();
  if (!routing || routing.length < 9) return "";
  return `${routing.slice(0,2)}-${routing.slice(2,4)}${routing.slice(4,8)} / ${routing.slice(8)}`;
}

/* ── Drawing helpers ─────────────────────────────────────────────────────── */
function rule(page: ReturnType<PDFDocument["addPage"]>, x1: number, x2: number, y: number, thickness = 0.6, color = C.rule) {
  page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness, color });
}
function txt(page: ReturnType<PDFDocument["addPage"]>, text: string, opts: {
  x: number; y: number; size: number; font: Fonts["reg"]; color?: typeof C.black; maxWidth?: number;
}) {
  page.drawText(text, { ...opts, color: opts.color ?? C.black });
}

/* ── Background fill for print mode ─────────────────────────────────────── */
function drawBackgroundFill(
  page: ReturnType<PDFDocument["addPage"]>,
  slotY: number,
  backgroundColor: BackgroundColor,
  printMode: PrintMode
) {
  if (printMode !== "background") return;
  const hex = backgroundColor.slice(1);
  const r = parseInt(hex.slice(0,2),16)/255;
  const g = parseInt(hex.slice(2,4),16)/255;
  const b = parseInt(hex.slice(4,6),16)/255;
  page.drawRectangle({ x:0, y:slotY, width:CHECK_W, height:CHECK_H, color: rgb(r,g,b) });
}

/* ═══════════════════════════════════════════════════════════════════════════
   SHARED: MICR BAND (microprint, MICR line, chemical warning)
   ═══════════════════════════════════════════════════════════════════════════ */
function drawMicrBand(
  page: ReturnType<PDFDocument["addPage"]>,
  data: CheckData,
  checkNumber: number,
  slotY: number,
  fonts: Fonts,
  checkType: 'personal' | 'business' | 'cashier'
) {
  // Determine MICR text
  let micrText: string;
  if (data.customMicrFormat) {
    micrText = sanitizeMicr(data.customMicrFormat);
  } else {
    micrText = sanitizeMicr(generateMicrLine(data.routingNumber, data.accountNumber, checkNumber));
  }

  /* Microprint security strip */
  const micro = "AUTHORIZED CHECK  •  VOID IF ALTERED  •  ORIGINAL DOCUMENT  •  ";
  txt(page, micro.repeat(5), { x: ML, y: slotY + 28, size: 3.5, font: fonts.reg, color: C.micro, maxWidth: CHECK_W - ML*2 });

  /* MICR line – left-aligned for personal, centered for business/cashier's */
  const micrSize = 16;
  const micrW = fonts.micr.widthOfTextAtSize(micrText, micrSize);
  const micrX = (checkType === 'personal') ? ML + 12 : (CHECK_W - micrW) / 2;
  txt(page, micrText, { x: micrX, y: slotY + 12, size: micrSize, font: fonts.micr, color: C.micrClr });

  /* Chemical-wash warning */
  const warn = "ORIGINAL DOCUMENT — CONTAINS SECURITY FEATURES — DO NOT DUPLICATE OR ALTER";
  const warnW = fonts.reg.widthOfTextAtSize(warn, 4);
  txt(page, warn, { x: (CHECK_W - warnW)/2, y: slotY + 3, size: 4, font: fonts.reg, color: C.secRed });
}

/* ═══════════════════════════════════════════════════════════════════════════
   SECURITY BACKGROUND (subtle crosshatch and border)
   ═══════════════════════════════════════════════════════════════════════════ */
function drawSecurityBg(page: ReturnType<PDFDocument["addPage"]>, slotY: number) {
  for (let ly = slotY + MICR_BAND; ly <= slotY + CHECK_H; ly += 9) {
    page.drawLine({ start: { x:0, y: ly }, end: { x:CHECK_W, y: ly },
      thickness: 0.25, color: rgb(0.88,0.91,0.95), opacity: 0.5 });
  }
  page.drawRectangle({ x:0, y:slotY, width:CHECK_W, height:CHECK_H,
    borderColor: rgb(0.70,0.72,0.75), borderWidth: 0.75, opacity: 0 });
}

/* ═══════════════════════════════════════════════════════════════════════════
   BUSINESS CHECK
   ═══════════════════════════════════════════════════════════════════════════ */
async function drawBusinessCheck(
  page: ReturnType<PDFDocument["addPage"]>,
  pdfDoc: PDFDocument,
  data: CheckData,
  checkNumber: number,
  slotY: number,
  fonts: Fonts,
  printMode: PrintMode,
  backgroundColor: BackgroundColor
) {
  drawBackgroundFill(page, slotY, backgroundColor, printMode);
  drawSecurityBg(page, slotY);

  /* ── Header Row ── */

  // Company Name & Address (top-left: 0.5", 3.0")
  const companyNameY = slotY + 216;
  const companyAddrY = slotY + 202;
  const companyCSZY  = slotY + 189;

  txt(page, data.accountHolderName || "Company Name", {
    x: 36, y: companyNameY, size: 14, font: fonts.bold, color: C.inkBlue,
  });
  txt(page, data.address || "", {
    x: 36, y: companyAddrY, size: 11, font: fonts.reg,
  });
  const csz = [data.city, data.state, data.zip].filter(Boolean).join(", ");
  if (csz) {
    txt(page, csz, { x: 36, y: companyCSZY, size: 11, font: fonts.reg });
  }

  // Bank Name & Address (centered at 4.25", 3.0")
  if (data.bankName) {
    const bnW = fonts.bold.widthOfTextAtSize(data.bankName, 14);
    txt(page, data.bankName, {
      x: (CHECK_W - bnW) / 2, y: companyNameY, size: 14, font: fonts.bold, color: C.inkBlue,
    });
  }
  if (data.bankAddress) {
    const baW = fonts.reg.widthOfTextAtSize(data.bankAddress, 10);
    txt(page, data.bankAddress, {
      x: (CHECK_W - baW) / 2, y: companyAddrY, size: 10, font: fonts.reg, color: C.dim,
    });
  }

  // Check Number (top-right: 7.5", 3.0") — right-aligned
  const checkNumStr = String(checkNumber).padStart(4, "0");
  const cnW = fonts.bold.widthOfTextAtSize(checkNumStr, 14);
  txt(page, checkNumStr, { x: 576 - cnW, y: companyNameY, size: 14, font: fonts.bold });

  // Fractional routing below check number
  const frac = abaFraction(data.routingNumber, data.customFractionalRouting);
  if (frac) {
    const fW = fonts.reg.widthOfTextAtSize(frac, 10);
    txt(page, frac, { x: 576 - fW, y: companyAddrY, size: 10, font: fonts.reg, color: C.dim });
  }

  /* ── Middle Section: Transaction Details ── */

  // Date Field (right-side: 6.5", 2.5")
  const dateY = slotY + 180;
  txt(page, "Date", { x: 468, y: dateY, size: 10, font: fonts.reg, color: C.label });
  rule(page, 496, 576, dateY - 4);
  if (data.date) {
    txt(page, data.date, { x: 496, y: dateY - 1, size: 10, font: fonts.reg });
  }

  // "Pay to the Order of" (0.5", 2.0")
  const payeeLabelY = slotY + 144;
  txt(page, "Pay to the Order of", { x: 36, y: payeeLabelY, size: 11, font: fonts.reg, color: C.label });
  
  // Payee Name line
  const payeeLineY = slotY + 132;
  rule(page, 36, 468, payeeLineY);
  if (data.payeeName) {
    txt(page, data.payeeName, { x: 36, y: payeeLineY + 2, size: 11, font: fonts.reg });
  }

  // Amount Box (7.0", 2.0") — rectangular box with $ sign
  const amountBoxY = slotY + 144;
  page.drawRectangle({
    x: 504, y: amountBoxY - 14, width: 72, height: 22,
    borderColor: C.rule, borderWidth: 0.75, color: C.bgTint,
  });
  txt(page, "$", { x: 508, y: amountBoxY - 3, size: 14, font: fonts.bold });
  if (data.amountNumeric) {
    const amtW = fonts.bold.widthOfTextAtSize(data.amountNumeric, 14);
    txt(page, data.amountNumeric, {
      x: 568 - amtW, y: amountBoxY - 3, size: 14, font: fonts.bold,
    });
  }

  // Legal Amount line (0.5", 1.6") with "DOLLARS"
  const legalY = slotY + 115;
  rule(page, 36, 468, legalY);
  txt(page, "DOLLARS", { x: 472, y: legalY + 2, size: 10, font: fonts.reg, color: C.label });
  if (data.amountWords) {
    txt(page, data.amountWords, { x: 36, y: legalY + 2, size: 11, font: fonts.reg });
  }

  /* ── Lower-Middle Section ── */

  // Signature Line (bottom-right: 5.5", 0.7")
  const sigY = slotY + 50;
  rule(page, 396, 576, sigY);
  txt(page, "Authorized Signature", { x: 420, y: sigY - 10, size: 9, font: fonts.reg, color: C.dim });

  // Memo Line (bottom-left: 0.5", 0.7")
  txt(page, "Memo", { x: 36, y: sigY, size: 10, font: fonts.reg, color: C.label });
  rule(page, 76, 300, sigY);
  if (data.memoDefault) {
    txt(page, data.memoDefault.slice(0, 28), { x: 76, y: sigY + 2, size: 11, font: fonts.reg });
  }

  /* ── MICR Line ── */
  drawMicrBand(page, data, checkNumber, slotY, fonts, 'business');
}

/* ═══════════════════════════════════════════════════════════════════════════
   PERSONAL CHECK
   ═══════════════════════════════════════════════════════════════════════════ */
async function drawPersonalCheck(
  page: ReturnType<PDFDocument["addPage"]>,
  _pdfDoc: PDFDocument,
  data: CheckData,
  checkNumber: number,
  slotY: number,
  fonts: Fonts,
  printMode: PrintMode,
  backgroundColor: BackgroundColor
) {
  drawBackgroundFill(page, slotY, backgroundColor, printMode);
  drawSecurityBg(page, slotY);

  /* ── Name & address ── */
  txt(page, data.accountHolderName || "Account Holder", { x: ML, y: slotY + 226, size: 14, font: fonts.bold, color: C.inkBlue });
  txt(page, data.address || "", { x: ML, y: slotY + 212, size: 11, font: fonts.reg });
  const csz = [data.city, data.state, data.zip].filter(Boolean).join(", ");
  if (csz) txt(page, csz, { x: ML, y: slotY + 199, size: 11, font: fonts.reg });

  /* ── Check number + fractional routing ── */
  const checkNumStr = String(checkNumber).padStart(4, "0");
  const cnW = fonts.bold.widthOfTextAtSize(checkNumStr, 14);
  txt(page, checkNumStr, { x: MR - cnW, y: slotY + 226, size: 14, font: fonts.bold });
  const frac = abaFraction(data.routingNumber, data.customFractionalRouting);
  if (frac) {
    const fW = fonts.reg.widthOfTextAtSize(frac, 10);
    txt(page, frac, { x: MR - fW, y: slotY + 212, size: 10, font: fonts.reg, color: C.dim });
  }

  /* ── Date line ── */
  txt(page, "Date", { x: MR - 148, y: slotY + 186, size: 10, font: fonts.reg, color: C.label });
  rule(page, MR - 112, MR, slotY + 182);

  /* ── Pay to the / order of (lowered 6pt) ── */
  txt(page, "Pay to the", { x: ML, y: slotY + 162, size: 11, font: fonts.reg, color: C.label });
  txt(page, "order of",   { x: ML, y: slotY + 148, size: 11, font: fonts.reg, color: C.label });
  rule(page, ML + 65, 470, slotY + 144);

  /* ── Amount box ── */
  page.drawRectangle({
    x: 472, y: slotY + 139, width: 122, height: 18,
    borderColor: C.rule, borderWidth: 0.75, color: C.bgTint,
  });
  txt(page, "$", { x: 476, y: slotY + 144, size: 13, font: fonts.bold });

  /* ── Amount words ── */
  rule(page, ML, 470, slotY + 124);
  txt(page, "Dollars", { x: 474, y: slotY + 128, size: 11, font: fonts.reg, color: C.label });

  /* ── Bank name (lowered 6pt) ── */
  txt(page, data.bankName || "Bank Name", { x: ML, y: slotY + 100, size: 13, font: fonts.bold, color: C.inkBlue });

  /* ── Memo & Signature (same line, y = 60) ── */
  const memoY = slotY + 60;
  txt(page, "Memo", { x: ML, y: memoY, size: 10, font: fonts.reg, color: C.label });
  rule(page, ML + 40, 285, memoY - 4);
  rule(page, 316, MR, memoY - 4);
  txt(page, "Authorized Signature", { x: 344, y: memoY - 12, size: 9, font: fonts.reg, color: C.dim });

  drawMicrBand(page, data, checkNumber, slotY, fonts, data.checkType);
}

/* ═══════════════════════════════════════════════════════════════════════════
   CASHIER'S CHECK (centred vertically, one per page)
   ═══════════════════════════════════════════════════════════════════════════ */
async function drawCashierCheck(
  page: ReturnType<PDFDocument["addPage"]>,
  _pdfDoc: PDFDocument,
  data: CheckData,
  checkNumber: number,
  slotY: number,
  fonts: Fonts,
  printMode: PrintMode,
  backgroundColor: BackgroundColor
) {
  drawBackgroundFill(page, slotY, backgroundColor, printMode);
  drawSecurityBg(page, slotY);

  /* ── Warning banner ── */
  const warn = "WARNING: THIS DOCUMENT HAS SECURITY FEATURES IN THE PAPER";
  const warnW = fonts.bold.widthOfTextAtSize(warn, 9);
  txt(page, warn, { x: (CHECK_W - warnW)/2, y: slotY + 244, size: 9, font: fonts.bold, color: rgb(0.29,0.36,0.48) });

  /* ── Bank name (large, centred) ── */
  const bankName = data.bankName || "First National Bank";
  const bnW = fonts.bold.widthOfTextAtSize(bankName, 18);
  txt(page, bankName, { x: (CHECK_W - bnW)/2, y: slotY + 224, size: 18, font: fonts.bold, color: C.inkBlue });

  /* ── Bank address + FDIC ── */
  if (data.bankAddress) {
    const baW = fonts.reg.widthOfTextAtSize(data.bankAddress, 10);
    txt(page, data.bankAddress, { x: (CHECK_W - baW)/2, y: slotY + 206, size: 10, font: fonts.reg, color: C.dim });
  }
  const fdic = `Member FDIC   ·   ABA ${data.routingNumber || "XXXXXXXXX"}`;
  const fdicW = fonts.reg.widthOfTextAtSize(fdic, 9);
  txt(page, fdic, { x: (CHECK_W - fdicW)/2, y: slotY + 194, size: 9, font: fonts.reg, color: C.dim });

  /* ── Check number (top‑right) ── */
  const cnStr = "No. " + String(checkNumber).padStart(6, "0");
  const cnW = fonts.bold.widthOfTextAtSize(cnStr, 13);
  txt(page, cnStr, { x: MR - cnW, y: slotY + 224, size: 13, font: fonts.bold });

  /* ── Thin rule below bank header ── */
  rule(page, ML, MR, slotY + 186, 0.5);

  /* ── DATE line ── */
  txt(page, "DATE", { x: MR - 148, y: slotY + 178, size: 10, font: fonts.bold, color: C.label });
  rule(page, MR - 112, MR, slotY + 173);
  if (data.date) {
    txt(page, data.date, { x: MR - 110, y: slotY + 174, size: 10, font: fonts.reg });
  }

  /* ── PAY TO THE / ORDER OF + amount box ── */
  txt(page, "PAY TO THE", { x: ML, y: slotY + 162, size: 11, font: fonts.bold, color: C.black });
  txt(page, "ORDER OF",   { x: ML, y: slotY + 149, size: 11, font: fonts.bold, color: C.black });
  rule(page, ML + 76, 467, slotY + 145);
  if (data.payeeName) {
    txt(page, data.payeeName, { x: ML + 76, y: slotY + 146, size: 11, font: fonts.reg });
  }

  page.drawRectangle({
    x: 469, y: slotY + 140, width: 125, height: 18,
    borderColor: rgb(0.53,0.60,0.72), borderWidth: 0.9, color: C.bgTint,
  });
  txt(page, "$", { x: 473, y: slotY + 145, size: 14, font: fonts.bold });
  if (data.amountNumeric) {
    txt(page, data.amountNumeric, { x: 490, y: slotY + 145, size: 14, font: fonts.bold });
  }

  /* ── Amount words ── */
  rule(page, ML, 467, slotY + 124);
  txt(page, "Dollars", { x: 471, y: slotY + 128, size: 11, font: fonts.reg, color: C.label });

  /* ── "CASHIER'S CHECK" label ── */
  txt(page, "CASHIER'S CHECK", { x: ML, y: slotY + 108, size: 19, font: fonts.bold, color: C.inkBlue });

  /* ── Security indemnity text ── */
  txt(page, "THE PURCHASE OF AN INDEMNITY BOND WILL BE REQUIRED BEFORE", { x: ML, y: slotY + 92, size: 8, font: fonts.reg, color: C.label });
  txt(page, "ANY CASHIER'S CHECK OF THIS BANK WILL BE REPLACED OR", { x: ML, y: slotY + 82, size: 8, font: fonts.reg, color: C.label });
  txt(page, "REFUNDED IN THE EVENT IT IS LOST, MISPLACED, OR STOLEN.", { x: ML, y: slotY + 72, size: 8, font: fonts.reg, color: C.label });

  /* ── Authorized Signature ── */
  rule(page, 318, MR, slotY + 65);
  txt(page, "Authorized Signature", { x: 358, y: slotY + 57, size: 9, font: fonts.reg, color: C.dim });

  drawMicrBand(page, data, checkNumber, slotY, fonts, data.checkType);
}

/* ═══════════════════════════════════════════════════════════════════════════
   PAGE GENERATORS
   ═══════════════════════════════════════════════════════════════════════════ */
function drawSlotSeparator(page: ReturnType<PDFDocument["addPage"]>, y: number) {
  page.drawLine({ start: { x:0, y }, end: { x:CHECK_W, y },
    thickness: 0.4, color: rgb(0.65,0.68,0.72), dashArray: [4,5] });
}

export async function generateBusinessCheckPdf(data: CheckData, printMode: PrintMode, backgroundColor: BackgroundColor): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts = await embedFonts(doc);
  const perPage = 3;
  const pages = Math.ceil(data.quantity / perPage);
  for (let pi = 0; pi < pages; pi++) {
    const page = doc.addPage([LETTER_W, LETTER_H]);
    for (let slot = 0; slot < perPage; slot++) {
      const idx = pi * perPage + slot;
      if (idx >= data.quantity) break;
      const checkNum = data.startingCheckNumber + idx;
      const slotY = LETTER_H - (slot + 1) * CHECK_H;
      if (slot > 0) drawSlotSeparator(page, slotY + CHECK_H);
      await drawBusinessCheck(page, doc, data, checkNum, slotY, fonts, printMode, backgroundColor);
    }
  }
  return doc.save();
}

export async function generateCashierCheckPdf(data: CheckData, printMode: PrintMode, backgroundColor: BackgroundColor): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts = await embedFonts(doc);
  for (let i = 0; i < data.quantity; i++) {
    const page = doc.addPage([LETTER_W, LETTER_H]);
    const slotY = (LETTER_H - CHECK_H) / 2;
    await drawCashierCheck(page, doc, data, data.startingCheckNumber + i, slotY, fonts, printMode, backgroundColor);
  }
  return doc.save();
}

export async function generatePersonalCheckPdf(data: CheckData, printMode: PrintMode, backgroundColor: BackgroundColor): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts = await embedFonts(doc);
  const perPage = 3;
  const pages = Math.ceil(data.quantity / perPage);
  for (let pi = 0; pi < pages; pi++) {
    const page = doc.addPage([LETTER_W, LETTER_H]);
    for (let slot = 0; slot < perPage; slot++) {
      const idx = pi * perPage + slot;
      if (idx >= data.quantity) break;
      const checkNum = data.startingCheckNumber + idx;
      const slotY = LETTER_H - (slot + 1) * CHECK_H;
      if (slot > 0) drawSlotSeparator(page, slotY + CHECK_H);
      await drawPersonalCheck(page, doc, data, checkNum, slotY, fonts, printMode, backgroundColor);
    }
  }
  return doc.save();
}

/* ── Dispatch ── */
export async function generateCheckPdf(data: CheckData, printMode: PrintMode, backgroundColor: BackgroundColor): Promise<Uint8Array> {
  switch (data.templateId) {
    case "business-3up":      return generateBusinessCheckPdf(data, printMode, backgroundColor);
    case "cashier":           return generateCashierCheckPdf(data, printMode, backgroundColor);
    case "personal-standard":
    default:                  return generatePersonalCheckPdf(data, printMode, backgroundColor);
  }
}

/* ── Download helper ── */
export function downloadPdf(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}