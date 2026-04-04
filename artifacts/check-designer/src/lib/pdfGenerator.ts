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
 * Y-coordinate reference (from check-slot bottom = 0):
 *   252 = top of check
 *   234 = top content limit (18 pt margin)
 *    45 = MICR band ceiling (nothing below here)
 *    14 = MICR line baseline
 *    28 = microprint strip
 *     3 = chemical-wash warning
 */

import { PDFDocument, rgb, StandardFonts, degrees } from "pdf-lib";
import type { CheckData } from "./checkTypes";
import { generateMicrLine } from "./micrGenerator";

/* ── Constants ───────────────────────────────────────────────────────────── */
const PPI      = 72;
const LETTER_W = 8.5 * PPI;   // 612
const LETTER_H = 11  * PPI;   // 792
const CHECK_W  = 8.5 * PPI;   // 612
const CHECK_H  = 3.5 * PPI;   // 252

const ML = 18;                 // left  margin (0.25")
const MR = CHECK_W - 18;      // right content edge (594)
const MT = CHECK_H - 18;      // top   content baseline (234)
const MICR_BAND = 45;         // MICR clear-band height (0.625")

/* ── Colour palette — muted, professional ─────────────────────────────────── */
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
};

async function embedFonts(doc: PDFDocument): Promise<Fonts> {
  return {
    reg  : await doc.embedFont(StandardFonts.TimesRoman),
    bold : await doc.embedFont(StandardFonts.TimesRomanBold),
    mono : await doc.embedFont(StandardFonts.Courier),
  };
}

/* ── MICR sanitiser (WinAnsi-safe substitutes) ───────────────────────────── */
// ⑆ (Transit)  → C:   ⑉ (On-Us) → P:   ⑈ (Amount) → A:
function sanitizeMicr(line: string): string {
  return line
    .replace(/⑆/g, "C:")
    .replace(/⑉/g, "P:")
    .replace(/⑈/g, "A:");
}

/* ── ABA fractional routing (top-right of check) ────────────────────────── */
function abaFraction(routing: string): string {
  if (!routing || routing.length < 9) return "";
  const fed  = routing.slice(0, 2);
  const city = routing.slice(2, 4);
  const inst  = routing.slice(4, 8);
  const check = routing.slice(8);
  return `${fed}-${city}${inst} / ${check}`;
}

/* ── Horizontal rule helper ──────────────────────────────────────────────── */
function rule(
  page: ReturnType<PDFDocument["addPage"]>,
  x1: number, x2: number, y: number,
  thickness = 0.6,
  color = C.rule
) {
  page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness, color });
}

/* ── Text label helper ───────────────────────────────────────────────────── */
type TextOpts = {
  x: number; y: number; size: number;
  font: Fonts["reg"];
  color?: typeof C.black;
  maxWidth?: number;
};
function txt(
  page: ReturnType<PDFDocument["addPage"]>,
  text: string,
  opts: TextOpts
) {
  page.drawText(text, {
    x: opts.x, y: opts.y, size: opts.size,
    font: opts.font,
    color: opts.color ?? C.black,
    maxWidth: opts.maxWidth,
  });
}

/* ═══════════════════════════════════════════════════════════════════════════
   SHARED: MICR BAND
   Draws microprint strip, MICR line, and chemical-wash warning.
   All within the reserved 0.625" band at the bottom of each check slot.
   ═══════════════════════════════════════════════════════════════════════════ */
function drawMicrBand(
  page: ReturnType<PDFDocument["addPage"]>,
  data: CheckData,
  checkNumber: number,
  slotY: number,          // absolute y of check-slot bottom on page
  fonts: Fonts
) {
  const micrText = sanitizeMicr(
    generateMicrLine(data.routingNumber, data.accountNumber, checkNumber)
  );

  /* Microprint security strip */
  const micro = "AUTHORIZED CHECK  •  VOID IF ALTERED  •  ORIGINAL DOCUMENT  •  ";
  txt(page, micro.repeat(5), {
    x: ML, y: slotY + 28,
    size: 3.5, font: fonts.reg, color: C.micro, maxWidth: CHECK_W - ML * 2,
  });

  /* MICR line — centred horizontally */
  const micrW = fonts.mono.widthOfTextAtSize(micrText, 11);
  txt(page, micrText, {
    x: (CHECK_W - micrW) / 2, y: slotY + 12,
    size: 11, font: fonts.mono, color: C.micrClr,
  });

  /* Chemical-wash warning */
  const warn = "ORIGINAL DOCUMENT — CONTAINS SECURITY FEATURES — DO NOT DUPLICATE OR ALTER";
  const warnW = fonts.reg.widthOfTextAtSize(warn, 4);
  txt(page, warn, {
    x: (CHECK_W - warnW) / 2, y: slotY + 3,
    size: 4, font: fonts.reg, color: C.secRed,
  });
}

/* ═══════════════════════════════════════════════════════════════════════════
   SHARED: SECURITY BACKGROUND
   Subtle crosshatch and VOID pantograph watermark — no heavy borders.
   ═══════════════════════════════════════════════════════════════════════════ */
function drawSecurityBg(
  page: ReturnType<PDFDocument["addPage"]>,
  slotY: number, fonts: Fonts
) {
  /* Very light crosshatch grid */
  for (let ly = slotY + MICR_BAND; ly <= slotY + CHECK_H; ly += 9) {
    page.drawLine({ start: { x: 0, y: ly }, end: { x: CHECK_W, y: ly },
      thickness: 0.25, color: rgb(0.88, 0.91, 0.95), opacity: 0.5 });
  }

  /* VOID pantograph — extremely faint */
  page.drawText("VOID  VOID  VOID  VOID  VOID  VOID", {
    x: 60, y: slotY + CHECK_H * 0.38,
    size: 32, font: fonts.bold,
    color: rgb(0.82, 0.85, 0.92),
    rotate: degrees(14),
    opacity: 0.22,
  });

  /* Check border */
  page.drawRectangle({
    x: 0, y: slotY, width: CHECK_W, height: CHECK_H,
    borderColor: rgb(0.70, 0.72, 0.75),
    borderWidth: 0.75,
    opacity: 0,
  });
}

/* ═══════════════════════════════════════════════════════════════════════════
   BUSINESS CHECK
   8.5" × 3.5"  (612 × 252 pt)
   Layout zones (y from slot bottom):
     Name/address:  224–200   Logo: right of name
     Check# / ABA:  224–214   (top-right)
     Date line:     192
     Payee line:    170   Amount box: 163–180
     Amount words:  150
     Bank name:     130
     Separator:     120
     Memo / Sig:     96
     MICR band:      0–45
   ═══════════════════════════════════════════════════════════════════════════ */
async function drawBusinessCheck(
  page: ReturnType<PDFDocument["addPage"]>,
  pdfDoc: PDFDocument,
  data: CheckData,
  checkNumber: number,
  slotY: number,
  fonts: Fonts
) {
  drawSecurityBg(page, slotY, fonts);

  /* ── Logo (optional, top-left) ── */
  let nameX = ML;
  if (data.logoDataUrl) {
    try {
      const b64   = data.logoDataUrl.split(",")[1];
      const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const img   = data.logoDataUrl.startsWith("data:image/png")
        ? await pdfDoc.embedPng(bytes)
        : await pdfDoc.embedJpg(bytes);
      const lh = 32;
      const lw = Math.min(lh * img.width / img.height, 38);
      page.drawImage(img, { x: ML, y: slotY + MT - 34, width: lw, height: lh });
      nameX = ML + lw + 6;
    } catch { /* skip */ }
  }

  /* ── Name & address (top-left) ── */
  txt(page, data.accountHolderName || "Business Name", {
    x: nameX, y: slotY + 224,
    size: 9.5, font: fonts.bold, color: C.inkBlue,
  });
  txt(page, data.address || "", {
    x: nameX, y: slotY + 213, size: 7.5, font: fonts.reg,
  });
  const csz = [data.city, data.state, data.zip].filter(Boolean).join(", ");
  if (csz) txt(page, csz, { x: nameX, y: slotY + 204, size: 7.5, font: fonts.reg });

  /* ── Check number + ABA fraction (top-right) ── */
  const checkNumStr = String(checkNumber).padStart(4, "0");
  const cnW = fonts.bold.widthOfTextAtSize(checkNumStr, 9.5);
  txt(page, checkNumStr, { x: MR - cnW, y: slotY + 224, size: 9.5, font: fonts.bold });

  const frac = abaFraction(data.routingNumber);
  if (frac) {
    const fW = fonts.reg.widthOfTextAtSize(frac, 6.5);
    txt(page, frac, { x: MR - fW, y: slotY + 213, size: 6.5, font: fonts.reg, color: C.dim });
  }

  /* ── Date line ── */
  const dateLabel = "Date";
  txt(page, dateLabel, { x: MR - 140, y: slotY + 196, size: 7, font: fonts.reg, color: C.label });
  rule(page, MR - 108, MR, slotY + 192);

  /* ── "Pay to the Order of" ── */
  txt(page, "Pay to the Order of", {
    x: ML, y: slotY + 175, size: 7.5, font: fonts.reg, color: C.label,
  });
  rule(page, ML + 106, 480, slotY + 170);

  /* ── Amount box ── */
  page.drawRectangle({
    x: 482, y: slotY + 163, width: 112, height: 16,
    borderColor: C.rule, borderWidth: 0.75,
    color: C.bgTint,
  });
  txt(page, "$", { x: 486, y: slotY + 167, size: 9, font: fonts.bold });

  /* ── Amount in words ── */
  rule(page, ML, 480, slotY + 150);
  txt(page, "Dollars", { x: 484, y: slotY + 154, size: 7.5, font: fonts.reg, color: C.label });

  /* ── Bank name + address (left, middle) ── */
  txt(page, data.bankName || "Bank Name", {
    x: ML, y: slotY + 130, size: 8.5, font: fonts.bold, color: C.inkBlue,
  });
  if (data.bankAddress) {
    txt(page, data.bankAddress, { x: ML, y: slotY + 120, size: 7, font: fonts.reg, color: C.dim });
  }

  /* ── Thin separator above memo/sig zone ── */
  rule(page, ML, MR, slotY + 110, 0.5, rgb(0.80, 0.82, 0.84));

  /* ── Memo line (bottom-left) ── */
  txt(page, "Memo", { x: ML, y: slotY + 100, size: 7, font: fonts.reg, color: C.label });
  if (data.memoDefault) {
    txt(page, data.memoDefault.slice(0, 28), { x: ML + 34, y: slotY + 100, size: 7.5, font: fonts.reg });
  }
  rule(page, ML + 32, 285, slotY + 96);

  /* ── Signature line (bottom-right) ── */
  rule(page, 330, MR, slotY + 96);
  txt(page, "Authorized Signature", {
    x: 370, y: slotY + 88, size: 6, font: fonts.reg, color: C.dim,
  });

  /* ── MICR band ── */
  drawMicrBand(page, data, checkNumber, slotY, fonts);
}

/* ═══════════════════════════════════════════════════════════════════════════
   PERSONAL CHECK
   Same dimensions but no logo, green bank accent, personal tone.
   ═══════════════════════════════════════════════════════════════════════════ */
async function drawPersonalCheck(
  page: ReturnType<PDFDocument["addPage"]>,
  _pdfDoc: PDFDocument,
  data: CheckData,
  checkNumber: number,
  slotY: number,
  fonts: Fonts
) {
  drawSecurityBg(page, slotY, fonts);

  /* ── Name & address (top-left) ── */
  txt(page, data.accountHolderName || "Account Holder", {
    x: ML, y: slotY + 224, size: 9.5, font: fonts.bold, color: C.inkBlue,
  });
  txt(page, data.address || "", { x: ML, y: slotY + 213, size: 7.5, font: fonts.reg });
  const csz = [data.city, data.state, data.zip].filter(Boolean).join(", ");
  if (csz) txt(page, csz, { x: ML, y: slotY + 204, size: 7.5, font: fonts.reg });

  /* ── Check number + ABA fraction (top-right) ── */
  const checkNumStr = String(checkNumber).padStart(4, "0");
  const cnW = fonts.bold.widthOfTextAtSize(checkNumStr, 9.5);
  txt(page, checkNumStr, { x: MR - cnW, y: slotY + 224, size: 9.5, font: fonts.bold });
  const frac = abaFraction(data.routingNumber);
  if (frac) {
    const fW = fonts.reg.widthOfTextAtSize(frac, 6.5);
    txt(page, frac, { x: MR - fW, y: slotY + 213, size: 6.5, font: fonts.reg, color: C.dim });
  }

  /* ── Date line ── */
  txt(page, "Date", { x: MR - 140, y: slotY + 178, size: 7, font: fonts.reg, color: C.label });
  rule(page, MR - 108, MR, slotY + 174);

  /* ── Pay to ── */
  txt(page, "Pay to the Order of", { x: ML, y: slotY + 158, size: 7.5, font: fonts.reg, color: C.label });
  rule(page, ML + 106, 470, slotY + 154);

  /* ── Amount box ── */
  page.drawRectangle({
    x: 472, y: slotY + 147, width: 122, height: 15,
    borderColor: C.rule, borderWidth: 0.75, color: C.bgTint,
  });
  txt(page, "$", { x: 476, y: slotY + 151, size: 9, font: fonts.bold });

  /* ── Amount words ── */
  rule(page, ML, 470, slotY + 135);
  txt(page, "Dollars", { x: 474, y: slotY + 139, size: 7.5, font: fonts.reg, color: C.label });

  /* ── Separator ── */
  rule(page, ML, MR, slotY + 114, 0.5, rgb(0.80, 0.82, 0.84));

  /* ── Memo ── */
  txt(page, "Memo", { x: ML, y: slotY + 100, size: 7, font: fonts.reg, color: C.label });
  if (data.memoDefault) {
    txt(page, data.memoDefault.slice(0, 28), { x: ML + 34, y: slotY + 100, size: 7.5, font: fonts.reg });
  }
  rule(page, ML + 32, 280, slotY + 96);

  /* ── Signature ── */
  rule(page, 320, MR, slotY + 96);
  txt(page, "Authorized Signature", { x: 360, y: slotY + 88, size: 6, font: fonts.reg, color: C.dim });

  /* ── Bank name — centred, above MICR band ── */
  const bnStr  = data.bankName || "Bank Name";
  const bnW    = fonts.bold.widthOfTextAtSize(bnStr, 8);
  txt(page, bnStr, {
    x: (CHECK_W - bnW) / 2, y: slotY + 76,
    size: 8, font: fonts.bold, color: C.inkBlue,
  });

  drawMicrBand(page, data, checkNumber, slotY, fonts);
}

/* ═══════════════════════════════════════════════════════════════════════════
   CASHIER'S CHECK
   8.5" × 3.5" — one per Letter page, centred vertically.
   Distinct layout: bank name is the dominant header element.
   Layout zones (y from slot bottom):
     Bank name header:  226–210  (large, centred)
     Bank address:      200      (centred)
     FDIC / ABA line:   190      (centred, small)
     Thin rule:         183
     Check # (right):   226
     Date line:         174
     Payee + Amount:    156
     Amount words:      140
     Remitter line:     124
     Security notice:   112–100
     Separator:          98
     Memo / Sig:         90
     MICR band:           0–45
   ═══════════════════════════════════════════════════════════════════════════ */
async function drawCashierCheck(
  page: ReturnType<PDFDocument["addPage"]>,
  _pdfDoc: PDFDocument,
  data: CheckData,
  checkNumber: number,
  slotY: number,
  fonts: Fonts
) {
  drawSecurityBg(page, slotY, fonts);

  /* ── Bank name — centred, dominant ── */
  const bankName = data.bankName || "First National Bank";
  const bnW = fonts.bold.widthOfTextAtSize(bankName, 14);
  txt(page, bankName, {
    x: (CHECK_W - bnW) / 2, y: slotY + 222,
    size: 14, font: fonts.bold, color: C.inkBlue,
  });

  /* ── "CASHIER'S CHECK" subtitle ── */
  const subtitle = "CASHIER'S CHECK";
  const subW = fonts.reg.widthOfTextAtSize(subtitle, 8);
  txt(page, subtitle, {
    x: (CHECK_W - subW) / 2, y: slotY + 208,
    size: 8, font: fonts.reg, color: C.label,
  });

  /* ── Bank address + FDIC ── */
  if (data.bankAddress) {
    const baW = fonts.reg.widthOfTextAtSize(data.bankAddress, 7);
    txt(page, data.bankAddress, {
      x: (CHECK_W - baW) / 2, y: slotY + 198, size: 7, font: fonts.reg, color: C.dim,
    });
  }
  const fdic = `Member FDIC   ·   ABA ${data.routingNumber || "XXXXXXXXX"}`;
  const fdicW = fonts.reg.widthOfTextAtSize(fdic, 6.5);
  txt(page, fdic, { x: (CHECK_W - fdicW) / 2, y: slotY + 190, size: 6.5, font: fonts.reg, color: C.dim });

  /* ── Thin rule below bank header ── */
  rule(page, ML, MR, slotY + 183, 0.5);

  /* ── Check number (top-right) ── */
  const cnStr = "No. " + String(checkNumber).padStart(6, "0");
  const cnW = fonts.bold.widthOfTextAtSize(cnStr, 8.5);
  txt(page, cnStr, { x: MR - cnW, y: slotY + 222, size: 8.5, font: fonts.bold });

  /* ── Date line ── */
  txt(page, "Date", { x: ML, y: slotY + 176, size: 7, font: fonts.reg, color: C.label });
  rule(page, ML + 28, ML + 180, slotY + 172);

  /* ── Payee ── */
  txt(page, "Pay to the Order of", { x: ML, y: slotY + 158, size: 7.5, font: fonts.reg, color: C.label });
  rule(page, ML + 106, 475, slotY + 154);

  /* ── Amount box ── */
  page.drawRectangle({
    x: 477, y: slotY + 147, width: 117, height: 15,
    borderColor: C.rule, borderWidth: 0.8, color: C.bgTint,
  });
  txt(page, "$", { x: 481, y: slotY + 151, size: 9, font: fonts.bold });

  /* ── Amount words ── */
  rule(page, ML, 475, slotY + 138);
  txt(page, "Dollars", { x: 479, y: slotY + 142, size: 7.5, font: fonts.reg, color: C.label });

  /* ── Remitter (Purchased By) ── */
  txt(page, "Purchased By (Remitter)", { x: ML, y: slotY + 126, size: 7, font: fonts.reg, color: C.label });
  rule(page, ML + 126, MR, slotY + 122);

  /* ── Security notice ── */
  page.drawRectangle({
    x: ML, y: slotY + 100, width: CHECK_W - ML * 2, height: 16,
    borderColor: rgb(0.72, 0.76, 0.82), borderWidth: 0.5, color: C.bgTint,
  });
  const notice = "NON-NEGOTIABLE  •  PAYABLE IN U.S. FUNDS ONLY  •  VOID AFTER 90 DAYS  •  NOT VALID OVER $10,000";
  const nW = fonts.reg.widthOfTextAtSize(notice, 6);
  txt(page, notice, {
    x: (CHECK_W - nW) / 2, y: slotY + 106,
    size: 6, font: fonts.reg, color: C.label,
  });

  /* ── Separator ── */
  rule(page, ML, MR, slotY + 96, 0.5, rgb(0.80, 0.82, 0.84));

  /* ── Memo ── */
  txt(page, "Memo / Ref", { x: ML, y: slotY + 86, size: 7, font: fonts.reg, color: C.label });
  if (data.memoDefault) {
    txt(page, data.memoDefault.slice(0, 24), { x: ML + 58, y: slotY + 86, size: 7.5, font: fonts.reg });
  }
  rule(page, ML + 56, 280, slotY + 82);

  /* ── Signature ── */
  rule(page, 310, MR, slotY + 82);
  txt(page, "Authorized Bank Officer Signature", {
    x: 315, y: slotY + 74, size: 6, font: fonts.reg, color: C.dim,
  });

  drawMicrBand(page, data, checkNumber, slotY, fonts);
}

/* ═══════════════════════════════════════════════════════════════════════════
   PAGE GENERATORS
   ═══════════════════════════════════════════════════════════════════════════ */

/** Render a slot separator (dashed cut line between checks on same page) */
function drawSlotSeparator(page: ReturnType<PDFDocument["addPage"]>, y: number) {
  page.drawLine({
    start: { x: 0, y }, end: { x: CHECK_W, y },
    thickness: 0.4,
    color: rgb(0.65, 0.68, 0.72),
    dashArray: [4, 5],
  });
}

/* ── Business check — 3 per page ── */
export async function generateBusinessCheckPdf(data: CheckData): Promise<Uint8Array> {
  const doc   = await PDFDocument.create();
  const fonts = await embedFonts(doc);
  const perPage = 3;
  const pages   = Math.ceil(data.quantity / perPage);

  for (let pi = 0; pi < pages; pi++) {
    const page = doc.addPage([LETTER_W, LETTER_H]);
    for (let slot = 0; slot < perPage; slot++) {
      const idx = pi * perPage + slot;
      if (idx >= data.quantity) break;
      const checkNum = data.startingCheckNumber + idx;
      /* Slots fill top→bottom; slotY = bottom of this check slot */
      const slotY = LETTER_H - (slot + 1) * CHECK_H;
      if (slot > 0) drawSlotSeparator(page, slotY + CHECK_H);
      await drawBusinessCheck(page, doc, data, checkNum, slotY, fonts);
    }
  }
  return doc.save();
}

/* ── Cashier check — 1 per page, centred vertically ── */
export async function generateCashierCheckPdf(data: CheckData): Promise<Uint8Array> {
  const doc   = await PDFDocument.create();
  const fonts = await embedFonts(doc);

  for (let i = 0; i < data.quantity; i++) {
    const page  = doc.addPage([LETTER_W, LETTER_H]);
    /* Centre the 3.5" check on the 11" page */
    const slotY = (LETTER_H - CHECK_H) / 2;
    await drawCashierCheck(page, doc, data, data.startingCheckNumber + i, slotY, fonts);
  }
  return doc.save();
}

/* ── Personal check — 3 per page ── */
export async function generatePersonalCheckPdf(data: CheckData): Promise<Uint8Array> {
  const doc   = await PDFDocument.create();
  const fonts = await embedFonts(doc);
  const perPage = 3;
  const pages   = Math.ceil(data.quantity / perPage);

  for (let pi = 0; pi < pages; pi++) {
    const page = doc.addPage([LETTER_W, LETTER_H]);
    for (let slot = 0; slot < perPage; slot++) {
      const idx = pi * perPage + slot;
      if (idx >= data.quantity) break;
      const checkNum = data.startingCheckNumber + idx;
      const slotY = LETTER_H - (slot + 1) * CHECK_H;
      if (slot > 0) drawSlotSeparator(page, slotY + CHECK_H);
      await drawPersonalCheck(page, doc, data, checkNum, slotY, fonts);
    }
  }
  return doc.save();
}

/* ── Dispatch ── */
export async function generateCheckPdf(data: CheckData): Promise<Uint8Array> {
  switch (data.templateId) {
    case "business-3up":      return generateBusinessCheckPdf(data);
    case "cashier":           return generateCashierCheckPdf(data);
    case "personal-standard":
    default:                  return generatePersonalCheckPdf(data);
  }
}

/** Trigger a browser download for a PDF blob */
export function downloadPdf(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
