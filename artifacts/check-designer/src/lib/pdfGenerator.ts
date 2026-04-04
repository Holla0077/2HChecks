/**
 * PDF Generator for Bank-Compliant Checks
 * Uses pdf-lib for high-resolution PDF output
 *
 * Supported templates:
 *  - business-3up     : Business Check, 3 per 8.5" × 11" page
 *  - cashier          : Cashier's Check, 1 per 8.5" × 11" page
 *  - personal-standard: Personal Check, 3 per 8.5" × 11" page
 *
 * Standard dimensions:
 *  - Letter page : 8.5" × 11"  (612 × 792 pt)
 *  - Check slot  : 8.5" × 3.5" (612 × 252 pt)
 *  - Cashier page: full letter, check occupies top 5" area
 */

import { PDFDocument, rgb, StandardFonts, degrees } from "pdf-lib";
import type { CheckData } from "./checkTypes";
import { generateMicrLine } from "./micrGenerator";

/* Points per inch (PDF baseline unit) */
const PPI = 72;

/* Page & check dimensions */
const LETTER_W = 8.5 * PPI;  // 612
const LETTER_H = 11 * PPI;   // 792
const CHECK_W  = 8.5 * PPI;  // 612  — full page width
const CHECK_H  = 3.5 * PPI;  // 252  — standard check height (3-per-page slot)

/* Named colours */
const C = {
  darkBlue:    rgb(0.06, 0.18, 0.38),
  midBlue:     rgb(0.12, 0.32, 0.62),
  black:       rgb(0,    0,    0   ),
  white:       rgb(1,    1,    1   ),
  dimText:     rgb(0.4,  0.4,  0.45),
  subText:     rgb(0.3,  0.3,  0.35),
  microText:   rgb(0.6,  0.6,  0.65),
  gridLine:    rgb(0.88, 0.92, 0.96),
  securityRed: rgb(0.85, 0.10, 0.10),
  amtBox:      rgb(0.97, 0.97, 0.99),
  stubBg:      rgb(0.97, 0.97, 1.00),
  separatorLn: rgb(0.7,  0.7,  0.75),
};

/* Embed fonts helper (call once per document) */
type Fonts = {
  regular: Awaited<ReturnType<PDFDocument["embedFont"]>>;
  bold:    Awaited<ReturnType<PDFDocument["embedFont"]>>;
};

async function embedFonts(pdfDoc: PDFDocument): Promise<Fonts> {
  return {
    regular: await pdfDoc.embedFont(StandardFonts.Helvetica),
    bold:    await pdfDoc.embedFont(StandardFonts.HelveticaBold),
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   SHARED SECURITY LAYER
   Draws crosshatch grid + VOID pantograph inside a check bounding box
   ───────────────────────────────────────────────────────────────────────── */
function drawSecurityLayer(
  page: ReturnType<PDFDocument["addPage"]>,
  x: number, y: number, w: number, h: number,
  fonts: Fonts
) {
  /* Subtle crosshatch grid */
  for (let ly = y; ly <= y + h; ly += 8) {
    page.drawLine({ start: { x, y: ly }, end: { x: x + w, y: ly },
      thickness: 0.3, color: C.gridLine, opacity: 0.4 });
  }
  for (let lx = x; lx <= x + w; lx += 8) {
    page.drawLine({ start: { x: lx, y }, end: { x: lx, y: y + h },
      thickness: 0.3, color: C.gridLine, opacity: 0.4 });
  }

  /* VOID pantograph watermark */
  page.drawText("VOID VOID VOID VOID VOID VOID VOID VOID", {
    x: x + w * 0.08,
    y: y + h * 0.28,
    size: 28,
    font: fonts.bold,
    color: rgb(0.94, 0.94, 0.97),
    rotate: degrees(15),
    opacity: 0.32,
  });

  /* Outer border */
  page.drawRectangle({
    x, y, width: w, height: h,
    borderColor: C.midBlue,
    borderWidth: 1.5,
    opacity: 0,
  });
}

/**
 * Sanitize MICR line for WinAnsi-encoded PDF fonts.
 * The Unicode MICR symbols (⑆ ⑈ ⑉) cannot be encoded by Helvetica/StandardFonts.
 * We substitute them with ASCII characters that are visually similar in context.
 *   ⑆ (transit) → C:  (resembles the transit bracket)
 *   ⑈ (on-us)   → A:  (on-us separator)
 *   ⑉ (amount)  → P:  (process/amount symbol)
 */
function sanitizeMicrForPdf(micrLine: string): string {
  return micrLine
    .replace(/⑆/g, "C:")
    .replace(/⑈/g, "A:")
    .replace(/⑉/g, "P:");
}

/* ─────────────────────────────────────────────────────────────────────────
   SHARED BOTTOM SECURITY STRIP  (microprint + MICR + chemical warning)
   ───────────────────────────────────────────────────────────────────────── */
function drawBottomSecurity(
  page: ReturnType<PDFDocument["addPage"]>,
  data: CheckData,
  checkNumber: number,
  x: number, y: number, w: number,
  M: number,
  fonts: Fonts
) {
  /* Microprint strip */
  const micro = "AUTHORIZED CHECK • VOID IF ALTERED • ORIGINAL DOCUMENT • ";
  page.drawText(micro.repeat(5), {
    x: x + M, y: y + 22,
    size: 3.5, font: fonts.regular,
    color: C.microText,
    maxWidth: w - M * 2,
  });

  /* MICR line — sanitized to ASCII for WinAnsi font compatibility */
  const micrLine = sanitizeMicrForPdf(
    generateMicrLine(data.routingNumber, data.accountNumber, checkNumber)
  );
  page.drawText(micrLine, {
    x: x + M, y: y + 8,
    size: 11, font: fonts.regular,
    color: C.black,
  });

  /* Chemical-wash warning */
  page.drawText("ORIGINAL DOCUMENT — CONTAINS SECURITY FEATURES — DO NOT DUPLICATE", {
    x: x + w / 2 - 110, y: y + 2,
    size: 4, font: fonts.regular,
    color: C.securityRed,
  });
}

/* ─────────────────────────────────────────────────────────────────────────
   BUSINESS CHECK LAYOUT
   Coordinates (relative to origin):
     • Top bar (dark blue)         — check number top-right (white)
     • Logo top-left (if provided)
     • Business name + address     — top-left block
     • Date field                  — right side, below top bar
     • PAY TO line                 — mid section
     • Amount box                  — right of payee line
     • Amount in words             — below payee
     • Bank name + address         — left, mid-lower
     • Memo line                   — bottom-left
     • Signature line              — bottom-right
     • Security strip + MICR       — very bottom
   ───────────────────────────────────────────────────────────────────────── */
async function drawBusinessCheck(
  page: ReturnType<PDFDocument["addPage"]>,
  pdfDoc: PDFDocument,
  data: CheckData,
  checkNumber: number,
  x: number, y: number, w: number, h: number,
  fonts: Fonts
) {
  const M = 12;

  drawSecurityLayer(page, x, y, w, h, fonts);

  /* ── Top bar ── */
  page.drawRectangle({ x, y: y + h - 18, width: w, height: 18, color: C.darkBlue });
  page.drawText(`No. ${String(checkNumber).padStart(4, "0")}`, {
    x: x + w - 70, y: y + h - 13,
    size: 8, font: fonts.bold, color: C.white,
  });

  /* ── Logo (top-left, beside name block) ── */
  if (data.logoDataUrl) {
    try {
      const b64 = data.logoDataUrl.split(",")[1];
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const img = data.logoDataUrl.startsWith("data:image/png")
        ? await pdfDoc.embedPng(bytes)
        : await pdfDoc.embedJpg(bytes);
      const lw = 36;
      const lh = Math.min(lw * (img.height / img.width), 36);
      page.drawImage(img, { x: x + M, y: y + h - lh - 22, width: lw, height: lh });
    } catch { /* skip on error */ }
  }

  /* ── Business name & address (offset right if logo present) ── */
  const nameX = data.logoDataUrl ? x + M + 42 : x + M;
  let nameY = y + h - 30;
  page.drawText(data.accountHolderName || "Business Name", {
    x: nameX, y: nameY,
    size: 9, font: fonts.bold, color: C.darkBlue,
  });
  nameY -= 11;
  page.drawText(data.address || "Street Address", {
    x: nameX, y: nameY,
    size: 7.5, font: fonts.regular, color: C.black,
  });
  nameY -= 10;
  const csz = [data.city, data.state, data.zip].filter(Boolean).join(", ");
  if (csz) page.drawText(csz, { x: nameX, y: nameY, size: 7.5, font: fonts.regular, color: C.black });

  /* ── Date field (right side) ── */
  const dateY = y + h - 38;
  page.drawText("DATE", { x: x + w - 130, y: dateY + 2, size: 6.5, font: fonts.bold, color: C.dimText });
  page.drawLine({ start: { x: x + w - 104, y: dateY }, end: { x: x + w - M, y: dateY },
    thickness: 0.75, color: C.subText });

  /* ── Payee line ── */
  const payY = y + h - 58;
  page.drawText("PAY TO THE ORDER OF", { x: x + M, y: payY + 2, size: 6.5, font: fonts.bold, color: C.dimText });
  page.drawLine({ start: { x: x + 110, y: payY }, end: { x: x + w - 90, y: payY },
    thickness: 0.75, color: C.subText });

  /* ── Amount box ── */
  page.drawRectangle({ x: x + w - 88, y: payY - 4, width: 76, height: 14,
    borderColor: C.subText, borderWidth: 0.75, color: C.amtBox });
  page.drawText("$", { x: x + w - 86, y: payY - 2, size: 9, font: fonts.bold, color: C.black });

  /* ── Amount in words ── */
  const amtY = payY - 18;
  page.drawText("DOLLARS", { x: x + w - 55, y: amtY + 2, size: 6.5, font: fonts.bold, color: C.dimText });
  page.drawLine({ start: { x: x + M, y: amtY }, end: { x: x + w - 58, y: amtY },
    thickness: 0.75, color: C.subText });

  /* ── Bank name & address ── */
  const bankY = amtY - 18;
  page.drawText(data.bankName || "Bank Name", { x: x + M, y: bankY, size: 8, font: fonts.bold, color: C.darkBlue });
  if (data.bankAddress) {
    page.drawText(data.bankAddress, { x: x + M, y: bankY - 10, size: 6.5, font: fonts.regular, color: C.subText });
  }

  /* ── Memo line ── */
  const memoY = y + 36;
  page.drawText("MEMO", { x: x + M, y: memoY + 2, size: 6.5, font: fonts.bold, color: C.dimText });
  if (data.memoDefault) {
    page.drawText(data.memoDefault.slice(0, 30), { x: x + M + 30, y: memoY, size: 7, font: fonts.regular, color: C.black });
  }
  page.drawLine({ start: { x: x + M + 28, y: memoY }, end: { x: x + w / 2 - 10, y: memoY },
    thickness: 0.75, color: C.subText });

  /* ── Signature line (bottom-right) ── */
  const sigX = x + w / 2 + 10;
  const sigY = y + 36;
  page.drawLine({ start: { x: sigX, y: sigY }, end: { x: x + w - M, y: sigY },
    thickness: 0.75, color: C.subText });
  page.drawText("AUTHORIZED SIGNATURE", {
    x: sigX + 20, y: sigY - 8,
    size: 5.5, font: fonts.regular, color: rgb(0.5, 0.5, 0.55),
  });

  drawBottomSecurity(page, data, checkNumber, x, y, w, M, fonts);
}

/* ─────────────────────────────────────────────────────────────────────────
   PERSONAL CHECK LAYOUT
   Same as business but:
     • No logo area
     • Name is "Account Holder" style (not bold-company)
     • Bank name shown smaller, no logo offset
   ───────────────────────────────────────────────────────────────────────── */
async function drawPersonalCheck(
  page: ReturnType<PDFDocument["addPage"]>,
  _pdfDoc: PDFDocument,
  data: CheckData,
  checkNumber: number,
  x: number, y: number, w: number, h: number,
  fonts: Fonts
) {
  const M = 12;

  drawSecurityLayer(page, x, y, w, h, fonts);

  /* ── Top bar ── */
  page.drawRectangle({ x, y: y + h - 18, width: w, height: 18, color: C.darkBlue });
  page.drawText(`No. ${String(checkNumber).padStart(4, "0")}`, {
    x: x + w - 70, y: y + h - 13,
    size: 8, font: fonts.bold, color: C.white,
  });

  /* ── Name & address (top-left) ── */
  let nameY = y + h - 30;
  page.drawText(data.accountHolderName || "Account Holder Name", {
    x: x + M, y: nameY,
    size: 9, font: fonts.bold, color: C.darkBlue,
  });
  nameY -= 11;
  page.drawText(data.address || "Street Address", { x: x + M, y: nameY, size: 7.5, font: fonts.regular, color: C.black });
  nameY -= 10;
  const csz = [data.city, data.state, data.zip].filter(Boolean).join(", ");
  if (csz) page.drawText(csz, { x: x + M, y: nameY, size: 7.5, font: fonts.regular, color: C.black });

  /* ── Date field ── */
  const dateY = y + h - 38;
  page.drawText("DATE", { x: x + w - 130, y: dateY + 2, size: 6.5, font: fonts.bold, color: C.dimText });
  page.drawLine({ start: { x: x + w - 104, y: dateY }, end: { x: x + w - M, y: dateY },
    thickness: 0.75, color: C.subText });

  /* ── Payee line ── */
  const payY = y + h - 58;
  page.drawText("PAY TO THE ORDER OF", { x: x + M, y: payY + 2, size: 6.5, font: fonts.bold, color: C.dimText });
  page.drawLine({ start: { x: x + 110, y: payY }, end: { x: x + w - 90, y: payY },
    thickness: 0.75, color: C.subText });

  /* ── Amount box ── */
  page.drawRectangle({ x: x + w - 88, y: payY - 4, width: 76, height: 14,
    borderColor: C.subText, borderWidth: 0.75, color: C.amtBox });
  page.drawText("$", { x: x + w - 86, y: payY - 2, size: 9, font: fonts.bold, color: C.black });

  /* ── Amount in words ── */
  const amtY = payY - 18;
  page.drawText("DOLLARS", { x: x + w - 55, y: amtY + 2, size: 6.5, font: fonts.bold, color: C.dimText });
  page.drawLine({ start: { x: x + M, y: amtY }, end: { x: x + w - 58, y: amtY },
    thickness: 0.75, color: C.subText });

  /* ── Bank name ── */
  const bankY = amtY - 18;
  page.drawText(data.bankName || "Bank Name", { x: x + M, y: bankY, size: 8, font: fonts.bold, color: C.darkBlue });
  if (data.bankAddress) {
    page.drawText(data.bankAddress, { x: x + M, y: bankY - 10, size: 6.5, font: fonts.regular, color: C.subText });
  }

  /* ── Memo line ── */
  const memoY = y + 36;
  page.drawText("MEMO", { x: x + M, y: memoY + 2, size: 6.5, font: fonts.bold, color: C.dimText });
  if (data.memoDefault) {
    page.drawText(data.memoDefault.slice(0, 30), { x: x + M + 30, y: memoY, size: 7, font: fonts.regular, color: C.black });
  }
  page.drawLine({ start: { x: x + M + 28, y: memoY }, end: { x: x + w / 2 - 10, y: memoY },
    thickness: 0.75, color: C.subText });

  /* ── Signature line (bottom-right) ── */
  const sigX = x + w / 2 + 10;
  const sigY = y + 36;
  page.drawLine({ start: { x: sigX, y: sigY }, end: { x: x + w - M, y: sigY },
    thickness: 0.75, color: C.subText });
  page.drawText("AUTHORIZED SIGNATURE", {
    x: sigX + 20, y: sigY - 8,
    size: 5.5, font: fonts.regular, color: rgb(0.5, 0.5, 0.55),
  });

  drawBottomSecurity(page, data, checkNumber, x, y, w, M, fonts);
}

/* ─────────────────────────────────────────────────────────────────────────
   CASHIER'S CHECK LAYOUT  (full 8.5" × 11" page, check in top ~5" area)
   Coordinates (fixed, full-page):
     • Top border band                       (dark blue, full width)
     • Bank name — large, centered           (primary header)
     • "CASHIER'S CHECK" title — centered    (below bank name)
     • Check number — top-right
     • Date line — right side
     • PAY TO THE ORDER OF — with payee line
     • Amount box — right of payee
     • Amount in words — below payee
     • Security text block — mid section     (bank address, "Non-Negotiable" etc.)
     • Authorized signature line — bottom-right (with printed-name line below)
     • Memo/Reference line — bottom-left
     • Microprint strip
     • MICR line
     • Chemical-wash warning
   ───────────────────────────────────────────────────────────────────────── */
async function drawCashierCheck(
  page: ReturnType<PDFDocument["addPage"]>,
  _pdfDoc: PDFDocument,
  data: CheckData,
  checkNumber: number,
  fonts: Fonts
) {
  /* The cashier check occupies a tall area inside the full letter page */
  const M = 20;
  const x = 18;
  const y = LETTER_H - 400; /* bottom of check area */
  const w = LETTER_W - 36;
  const h = 370;             /* check area height */

  /* ── Security layer ── */
  drawSecurityLayer(page, x, y, w, h, fonts);

  /* ── Top decorative band ── */
  page.drawRectangle({ x, y: y + h - 28, width: w, height: 28, color: C.darkBlue });

  /* ── "CASHIER'S CHECK" title (left side of top band) ── */
  page.drawText("CASHIER'S CHECK", {
    x: x + M, y: y + h - 19,
    size: 11, font: fonts.bold, color: C.white,
  });

  /* ── Check number (top-right of band) ── */
  page.drawText(`No. ${String(checkNumber).padStart(6, "0")}`, {
    x: x + w - 90, y: y + h - 19,
    size: 9, font: fonts.bold, color: C.white,
  });

  /* ── Bank name — large, centered ── */
  const bankName = data.bankName || "First National Bank";
  page.drawText(bankName, {
    x: x + M, y: y + h - 55,
    size: 16, font: fonts.bold, color: C.darkBlue,
    maxWidth: w - M * 2,
  });

  /* ── Bank address below bank name ── */
  if (data.bankAddress) {
    page.drawText(data.bankAddress, {
      x: x + M, y: y + h - 73,
      size: 8, font: fonts.regular, color: C.subText,
    });
  }

  /* ── ABA / member FDIC line ── */
  page.drawText("Member FDIC  |  ABA Routing: " + (data.routingNumber || "XXXXXXXXX"), {
    x: x + M, y: y + h - 85,
    size: 7, font: fonts.regular, color: C.subText,
  });

  /* ── Thin separator ── */
  page.drawLine({
    start: { x: x + M, y: y + h - 93 },
    end: { x: x + w - M, y: y + h - 93 },
    thickness: 0.75, color: C.midBlue,
  });

  /* ── Date field ── */
  const dateY = y + h - 112;
  page.drawText("DATE", { x: x + M, y: dateY + 2, size: 7, font: fonts.bold, color: C.dimText });
  page.drawLine({ start: { x: x + M + 30, y: dateY }, end: { x: x + M + 140, y: dateY },
    thickness: 0.75, color: C.subText });

  /* ── PAY TO THE ORDER OF ── */
  const payY = y + h - 140;
  page.drawText("PAY TO THE ORDER OF", { x: x + M, y: payY + 2, size: 7, font: fonts.bold, color: C.dimText });
  page.drawLine({ start: { x: x + M + 120, y: payY }, end: { x: x + w - 100, y: payY },
    thickness: 0.75, color: C.subText });

  /* ── Amount box ── */
  page.drawRectangle({ x: x + w - 98, y: payY - 6, width: 80, height: 16,
    borderColor: C.subText, borderWidth: 0.9, color: C.amtBox });
  page.drawText("$", { x: x + w - 96, y: payY - 3, size: 10, font: fonts.bold, color: C.black });

  /* ── Amount in words ── */
  const amtY = payY - 22;
  page.drawText("AND", { x: x + M, y: amtY + 2, size: 7, font: fonts.bold, color: C.dimText });
  page.drawLine({ start: { x: x + M + 22, y: amtY }, end: { x: x + w - 62, y: amtY },
    thickness: 0.75, color: C.subText });
  page.drawText("DOLLARS", { x: x + w - 60, y: amtY + 2, size: 7, font: fonts.bold, color: C.dimText });

  /* ── Remitter line (Purchased By) ── */
  const remitY = amtY - 22;
  page.drawText("PURCHASED BY (REMITTER)", { x: x + M, y: remitY + 2, size: 6.5, font: fonts.bold, color: C.dimText });
  page.drawLine({ start: { x: x + M + 130, y: remitY }, end: { x: x + w / 2 - 10, y: remitY },
    thickness: 0.75, color: C.subText });

  /* ── Remitter address line ── */
  const remAddrY = remitY - 18;
  page.drawText("ADDRESS", { x: x + M, y: remAddrY + 2, size: 6.5, font: fonts.bold, color: C.dimText });
  page.drawLine({ start: { x: x + M + 50, y: remAddrY }, end: { x: x + w - M, y: remAddrY },
    thickness: 0.75, color: C.subText });

  /* ── Security text block (non-negotiable, etc.) ── */
  const secY = remAddrY - 28;
  page.drawRectangle({ x: x + M, y: secY - 6, width: w - M * 2, height: 24,
    borderColor: rgb(0.7, 0.75, 0.85), borderWidth: 0.5, color: rgb(0.96, 0.97, 1) });
  page.drawText("THIS CHECK IS NON-NEGOTIABLE IF ALTERED • PAYABLE IN U.S. FUNDS ONLY • VOID AFTER 90 DAYS", {
    x: x + M + 6, y: secY + 4,
    size: 6, font: fonts.bold, color: C.dimText, maxWidth: w - M * 2 - 12,
  });
  page.drawText("Issued by an authorized officer of the bank. This document has been printed with security features.", {
    x: x + M + 6, y: secY - 3,
    size: 5.5, font: fonts.regular, color: C.dimText, maxWidth: w - M * 2 - 12,
  });

  /* ── Authorized signature line ── */
  const sigLineY = secY - 34;
  const sigHalf = x + w / 2 + 10;
  page.drawLine({ start: { x: sigHalf, y: sigLineY }, end: { x: x + w - M, y: sigLineY },
    thickness: 0.75, color: C.subText });
  page.drawText("AUTHORIZED BANK OFFICER SIGNATURE", {
    x: sigHalf + 4, y: sigLineY - 9,
    size: 5.5, font: fonts.regular, color: rgb(0.5, 0.5, 0.55),
  });

  /* ── Printed name line (below sig) ── */
  page.drawText("PRINTED NAME / TITLE", {
    x: sigHalf + 4, y: sigLineY - 20,
    size: 5.5, font: fonts.regular, color: rgb(0.6, 0.6, 0.65),
  });
  page.drawLine({ start: { x: sigHalf, y: sigLineY - 18 }, end: { x: x + w - M, y: sigLineY - 18 },
    thickness: 0.5, color: rgb(0.7, 0.7, 0.75), dashArray: [2, 3] });

  /* ── Memo / Reference line (bottom-left) ── */
  const memoY = sigLineY;
  page.drawText("MEMO / REF", { x: x + M, y: memoY + 2, size: 6.5, font: fonts.bold, color: C.dimText });
  if (data.memoDefault) {
    page.drawText(data.memoDefault.slice(0, 28), { x: x + M + 58, y: memoY, size: 7, font: fonts.regular, color: C.black });
  }
  page.drawLine({ start: { x: x + M + 55, y: memoY }, end: { x: sigHalf - 10, y: memoY },
    thickness: 0.75, color: C.subText });

  /* ── Bottom security strip + MICR ── */
  drawBottomSecurity(page, data, checkNumber, x, y, w, M, fonts);
}

/* ─────────────────────────────────────────────────────────────────────────
   TEMPLATE GENERATORS
   ───────────────────────────────────────────────────────────────────────── */

/** Business Check — 3 per 8.5" × 11" page */
export async function generateBusinessCheckPdf(data: CheckData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fonts = await embedFonts(pdfDoc);
  const checksPerPage = 3;
  const totalPages = Math.ceil(data.quantity / checksPerPage);

  for (let pi = 0; pi < totalPages; pi++) {
    const page = pdfDoc.addPage([LETTER_W, LETTER_H]);
    for (let slot = 0; slot < checksPerPage; slot++) {
      const idx = pi * checksPerPage + slot;
      if (idx >= data.quantity) break;
      const checkNum = data.startingCheckNumber + idx;
      const slotY = LETTER_H - (slot + 1) * CHECK_H;
      if (slot > 0) {
        page.drawLine({ start: { x: 0, y: slotY + CHECK_H }, end: { x: LETTER_W, y: slotY + CHECK_H },
          thickness: 0.5, color: C.separatorLn, dashArray: [4, 4] });
      }
      await drawBusinessCheck(page, pdfDoc, data, checkNum, 0, slotY, CHECK_W, CHECK_H, fonts);
    }
  }
  return pdfDoc.save();
}

/** Cashier's Check — 1 per full 8.5" × 11" page */
export async function generateCashierCheckPdf(data: CheckData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fonts = await embedFonts(pdfDoc);
  for (let i = 0; i < data.quantity; i++) {
    const page = pdfDoc.addPage([LETTER_W, LETTER_H]);
    await drawCashierCheck(page, pdfDoc, data, data.startingCheckNumber + i, fonts);
  }
  return pdfDoc.save();
}

/** Personal Standard Check — 3 per 8.5" × 11" page */
export async function generatePersonalCheckPdf(data: CheckData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fonts = await embedFonts(pdfDoc);
  const checksPerPage = 3;
  const totalPages = Math.ceil(data.quantity / checksPerPage);

  for (let pi = 0; pi < totalPages; pi++) {
    const page = pdfDoc.addPage([LETTER_W, LETTER_H]);
    for (let slot = 0; slot < checksPerPage; slot++) {
      const idx = pi * checksPerPage + slot;
      if (idx >= data.quantity) break;
      const checkNum = data.startingCheckNumber + idx;
      const slotY = LETTER_H - (slot + 1) * CHECK_H;
      if (slot > 0) {
        page.drawLine({ start: { x: 0, y: slotY + CHECK_H }, end: { x: LETTER_W, y: slotY + CHECK_H },
          thickness: 0.5, color: C.separatorLn, dashArray: [4, 4] });
      }
      await drawPersonalCheck(page, pdfDoc, data, checkNum, 0, slotY, CHECK_W, CHECK_H, fonts);
    }
  }
  return pdfDoc.save();
}

/* ─────────────────────────────────────────────────────────────────────────
   MAIN DISPATCH  — routes to the correct generator by templateId
   ───────────────────────────────────────────────────────────────────────── */
export async function generateCheckPdf(data: CheckData): Promise<Uint8Array> {
  switch (data.templateId) {
    case "business-3up":
      return generateBusinessCheckPdf(data);
    case "cashier":
      return generateCashierCheckPdf(data);
    case "personal-standard":
    default:
      return generatePersonalCheckPdf(data);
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
