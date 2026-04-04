/**
 * PDF Generator for Bank-Compliant Checks
 * Uses pdf-lib for high-resolution PDF output
 *
 * Standard check dimensions:
 * - Business check: 8.5" x 11" page, each check 3.5" x 8.5"
 * - Personal wallet: 6" x 2.75"
 * - Voucher: 8.5" x 11", check + 2 stubs
 */

import { PDFDocument, rgb, StandardFonts, degrees } from "pdf-lib";
import type { CheckData } from "./checkTypes";
import { generateMicrLine } from "./micrGenerator";

/* Points per inch at 72 DPI baseline (PDF unit) */
const PPI = 72;

/* Check dimensions in points */
const LETTER_W = 8.5 * PPI;   // 612
const LETTER_H = 11 * PPI;    // 792
const CHECK_W = 8.5 * PPI;    // 612
const CHECK_H = 3.5 * PPI;    // 252
const WALLET_W = 6 * PPI;     // 432
const WALLET_H = 2.75 * PPI;  // 198

type RGB = { r: number; g: number; b: number };

const DARK_BLUE: RGB = { r: 0.06, g: 0.18, b: 0.38 };
const MID_BLUE: RGB = { r: 0.12, g: 0.32, b: 0.62 };
const LIGHT_GRAY: RGB = { r: 0.85, g: 0.87, b: 0.90 };
const BLACK: RGB = { r: 0, g: 0, b: 0 };
const WHITE: RGB = { r: 1, g: 1, b: 1 };
const SECURITY_RED: RGB = { r: 0.85, g: 0.10, b: 0.10 };

/**
 * Draw a single business/personal check on a PDF page at given origin
 */
async function drawCheck(
  page: Parameters<PDFDocument["addPage"]>[0] extends never ? never : ReturnType<PDFDocument["addPage"]>,
  pdfDoc: PDFDocument,
  data: CheckData,
  checkNumber: number,
  originX: number,
  originY: number,
  width: number,
  height: number,
  fonts: { regular: Awaited<ReturnType<PDFDocument["embedFont"]>>; bold: Awaited<ReturnType<PDFDocument["embedFont"]>> }
) {
  const { regular, bold } = fonts;
  const M = 12; // margin in points

  /* ── Security background (subtle crosshatch) ── */
  for (let y = originY; y < originY + height; y += 8) {
    page.drawLine({
      start: { x: originX, y },
      end: { x: originX + width, y },
      thickness: 0.3,
      color: rgb(0.88, 0.92, 0.96),
      opacity: 0.4,
    });
  }
  for (let x = originX; x < originX + width; x += 8) {
    page.drawLine({
      start: { x, y: originY },
      end: { x, y: originY + height },
      thickness: 0.3,
      color: rgb(0.88, 0.92, 0.96),
      opacity: 0.4,
    });
  }

  /* ── VOID Pantograph watermark ── */
  const voidText = "VOID VOID VOID VOID VOID VOID VOID VOID";
  page.drawText(voidText, {
    x: originX + width * 0.1,
    y: originY + height * 0.3,
    size: 28,
    font: bold,
    color: rgb(0.94, 0.94, 0.97),
    rotate: degrees(15),
    opacity: 0.35,
  });

  /* ── Check border ── */
  page.drawRectangle({
    x: originX,
    y: originY,
    width,
    height,
    borderColor: rgb(MID_BLUE.r, MID_BLUE.g, MID_BLUE.b),
    borderWidth: 1.5,
    color: rgb(1, 1, 1),
    opacity: 0,
  });

  /* ── Top decorative bar ── */
  page.drawRectangle({
    x: originX,
    y: originY + height - 18,
    width,
    height: 18,
    color: rgb(DARK_BLUE.r, DARK_BLUE.g, DARK_BLUE.b),
  });

  /* ── Check number (top right) ── */
  const checkNumStr = String(checkNumber).padStart(4, "0");
  page.drawText(`No. ${checkNumStr}`, {
    x: originX + width - 70,
    y: originY + height - 13,
    size: 8,
    font: bold,
    color: rgb(WHITE.r, WHITE.g, WHITE.b),
  });

  /* ── Account holder name & address (top left) ── */
  let nameY = originY + height - 30;
  page.drawText(data.accountHolderName || "Account Holder Name", {
    x: originX + M,
    y: nameY,
    size: 9,
    font: bold,
    color: rgb(DARK_BLUE.r, DARK_BLUE.g, DARK_BLUE.b),
  });
  nameY -= 11;
  page.drawText(data.address || "Street Address", {
    x: originX + M,
    y: nameY,
    size: 7.5,
    font: regular,
    color: rgb(BLACK.r, BLACK.g, BLACK.b),
  });
  nameY -= 10;
  const cityStateZip = [data.city, data.state, data.zip].filter(Boolean).join(", ");
  if (cityStateZip) {
    page.drawText(cityStateZip, {
      x: originX + M,
      y: nameY,
      size: 7.5,
      font: regular,
      color: rgb(BLACK.r, BLACK.g, BLACK.b),
    });
  }

  /* ── Logo placeholder (if provided) ── */
  if (data.logoDataUrl) {
    try {
      const base64 = data.logoDataUrl.split(",")[1];
      const logoBytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      let img;
      if (data.logoDataUrl.startsWith("data:image/png")) {
        img = await pdfDoc.embedPng(logoBytes);
      } else {
        img = await pdfDoc.embedJpg(logoBytes);
      }
      const logoW = 40;
      const logoH = logoW * (img.height / img.width);
      page.drawImage(img, {
        x: originX + width - logoW - M - 80,
        y: originY + height - logoH - 22,
        width: logoW,
        height: Math.min(logoH, 35),
      });
    } catch {
      /* skip logo on error */
    }
  }

  /* ── Date field ── */
  const dateX = originX + width - 130;
  const dateY = originY + height - 38;
  page.drawText("DATE", {
    x: dateX,
    y: dateY + 2,
    size: 6.5,
    font: bold,
    color: rgb(0.4, 0.4, 0.45),
  });
  page.drawLine({
    start: { x: dateX + 25, y: dateY },
    end: { x: originX + width - M, y: dateY },
    thickness: 0.75,
    color: rgb(0.3, 0.3, 0.35),
  });

  /* ── PAY TO THE ORDER OF ── */
  const payY = originY + height - 58;
  page.drawText("PAY TO THE ORDER OF", {
    x: originX + M,
    y: payY + 2,
    size: 6.5,
    font: bold,
    color: rgb(0.4, 0.4, 0.45),
  });
  page.drawLine({
    start: { x: originX + 110, y: payY },
    end: { x: originX + width - 90, y: payY },
    thickness: 0.75,
    color: rgb(0.3, 0.3, 0.35),
  });

  /* ── Amount box ($) ── */
  page.drawRectangle({
    x: originX + width - 88,
    y: payY - 4,
    width: 76,
    height: 14,
    borderColor: rgb(0.3, 0.3, 0.35),
    borderWidth: 0.75,
    color: rgb(0.97, 0.97, 0.99),
  });
  page.drawText("$", {
    x: originX + width - 86,
    y: payY - 2,
    size: 9,
    font: bold,
    color: rgb(BLACK.r, BLACK.g, BLACK.b),
  });

  /* ── Amount in words ── */
  const amtY = payY - 18;
  page.drawText("DOLLARS", {
    x: originX + width - 55,
    y: amtY + 2,
    size: 6.5,
    font: bold,
    color: rgb(0.4, 0.4, 0.45),
  });
  page.drawLine({
    start: { x: originX + M, y: amtY },
    end: { x: originX + width - 58, y: amtY },
    thickness: 0.75,
    color: rgb(0.3, 0.3, 0.35),
  });

  /* ── Bank name & address ── */
  const bankY = amtY - 18;
  page.drawText(data.bankName || "Bank Name", {
    x: originX + M,
    y: bankY,
    size: 8,
    font: bold,
    color: rgb(DARK_BLUE.r, DARK_BLUE.g, DARK_BLUE.b),
  });
  if (data.bankAddress) {
    page.drawText(data.bankAddress, {
      x: originX + M,
      y: bankY - 10,
      size: 6.5,
      font: regular,
      color: rgb(0.3, 0.3, 0.35),
    });
  }

  /* ── Memo line ── */
  const memoY = originY + 36;
  page.drawText("MEMO", {
    x: originX + M,
    y: memoY + 2,
    size: 6.5,
    font: bold,
    color: rgb(0.4, 0.4, 0.45),
  });
  if (data.memoDefault) {
    page.drawText(data.memoDefault.slice(0, 30), {
      x: originX + M + 30,
      y: memoY,
      size: 7,
      font: regular,
      color: rgb(0.2, 0.2, 0.25),
    });
  }
  page.drawLine({
    start: { x: originX + M + 28, y: memoY },
    end: { x: originX + width / 2 - 10, y: memoY },
    thickness: 0.75,
    color: rgb(0.3, 0.3, 0.35),
  });

  /* ── Signature line ── */
  const sigX = originX + width / 2 + 10;
  const sigY = originY + 36;
  page.drawLine({
    start: { x: sigX, y: sigY },
    end: { x: originX + width - M, y: sigY },
    thickness: 0.75,
    color: rgb(0.3, 0.3, 0.35),
  });
  page.drawText("AUTHORIZED SIGNATURE", {
    x: sigX + (width / 2 - M - sigX + originX) / 2 - 30,
    y: sigY - 8,
    size: 5.5,
    font: regular,
    color: rgb(0.5, 0.5, 0.55),
  });

  /* ── Security text strip (microprint simulation) ── */
  const microText = "AUTHORIZED CHECK • VOID IF ALTERED • ORIGINAL DOCUMENT • ";
  page.drawText(microText.repeat(4), {
    x: originX + M,
    y: originY + 22,
    size: 3.5,
    font: regular,
    color: rgb(0.6, 0.6, 0.65),
    maxWidth: width - M * 2,
  });

  /* ── MICR Line (bottom) ── */
  const micrLine = generateMicrLine(
    data.routingNumber,
    data.accountNumber,
    checkNumber
  );
  page.drawText(micrLine, {
    x: originX + M,
    y: originY + 8,
    size: 11,
    font: regular,
    color: rgb(BLACK.r, BLACK.g, BLACK.b),
  });

  /* ── Chemical wash warning ── */
  page.drawText("ORIGINAL DOCUMENT — CONTAINS SECURITY FEATURES — DO NOT DUPLICATE", {
    x: originX + width / 2 - 110,
    y: originY + 2,
    size: 4,
    font: regular,
    color: rgb(SECURITY_RED.r, SECURITY_RED.g, SECURITY_RED.b),
  });
}

/**
 * Generate a 3-per-page business check PDF
 */
export async function generateBusinessCheckPdf(data: CheckData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fonts = { regular, bold };

  const checksPerPage = 3;
  const totalPages = Math.ceil(data.quantity / checksPerPage);

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    const page = pdfDoc.addPage([LETTER_W, LETTER_H]);

    for (let slot = 0; slot < checksPerPage; slot++) {
      const checkIdx = pageIdx * checksPerPage + slot;
      if (checkIdx >= data.quantity) break;

      const checkNum = data.startingCheckNumber + checkIdx;
      const slotY = LETTER_H - (slot + 1) * CHECK_H;

      /* separator line */
      if (slot > 0) {
        page.drawLine({
          start: { x: 0, y: slotY + CHECK_H },
          end: { x: LETTER_W, y: slotY + CHECK_H },
          thickness: 0.5,
          color: rgb(0.7, 0.7, 0.75),
          dashArray: [4, 4],
        });
      }

      await drawCheck(page, pdfDoc, data, checkNum, 0, slotY, CHECK_W, CHECK_H, fonts);
    }
  }

  return pdfDoc.save();
}

/**
 * Generate a voucher check PDF (check + 2 stubs)
 */
export async function generateVoucherCheckPdf(data: CheckData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fonts = { regular, bold };

  const totalPages = data.quantity;

  for (let i = 0; i < totalPages; i++) {
    const page = pdfDoc.addPage([LETTER_W, LETTER_H]);
    const checkNum = data.startingCheckNumber + i;

    /* Check portion (top third) */
    const checkY = LETTER_H - CHECK_H - 10;
    await drawCheck(page, pdfDoc, data, checkNum, 0, checkY, CHECK_W, CHECK_H, fonts);

    /* Voucher stub 1 */
    const stub1Y = checkY - CHECK_H - 5;
    drawVoucherStub(page, data, checkNum, 0, stub1Y, LETTER_W, CHECK_H, fonts, "Vendor Copy");

    /* Voucher stub 2 */
    const stub2Y = stub1Y - CHECK_H - 5;
    drawVoucherStub(page, data, checkNum, 0, stub2Y, LETTER_W, CHECK_H, fonts, "Customer Copy");
  }

  return pdfDoc.save();
}

function drawVoucherStub(
  page: ReturnType<PDFDocument["addPage"]>,
  data: CheckData,
  checkNum: number,
  x: number,
  y: number,
  w: number,
  h: number,
  fonts: { regular: ReturnType<PDFDocument["embedFont"]> extends Promise<infer T> ? T : never; bold: ReturnType<PDFDocument["embedFont"]> extends Promise<infer T> ? T : never },
  label: string
) {
  const M = 12;
  /* Border */
  page.drawRectangle({
    x,
    y,
    width: w,
    height: h,
    borderColor: rgb(0.7, 0.7, 0.75),
    borderWidth: 0.75,
    color: rgb(0.97, 0.97, 1),
  });

  /* Perforated edge */
  for (let dx = 0; dx < w; dx += 6) {
    page.drawLine({
      start: { x: x + dx, y: y + h },
      end: { x: x + dx + 3, y: y + h },
      thickness: 1.5,
      color: rgb(0.6, 0.6, 0.65),
    });
  }

  page.drawText(`STUB — ${label}`, {
    x: x + M,
    y: y + h - 15,
    size: 7,
    font: fonts.bold,
    color: rgb(0.2, 0.2, 0.3),
  });

  page.drawText(`Check No: ${String(checkNum).padStart(4, "0")}`, {
    x: x + M,
    y: y + h - 28,
    size: 7,
    font: fonts.regular,
    color: rgb(0.3, 0.3, 0.35),
  });

  page.drawText(`Payable To: ___________________________`, {
    x: x + M,
    y: y + h - 42,
    size: 7,
    font: fonts.regular,
    color: rgb(0.3, 0.3, 0.35),
  });

  page.drawText(`Amount: $ ____________`, {
    x: x + M,
    y: y + h - 56,
    size: 7,
    font: fonts.regular,
    color: rgb(0.3, 0.3, 0.35),
  });

  if (data.memoDefault) {
    page.drawText(`Memo: ${data.memoDefault}`, {
      x: x + M,
      y: y + h - 70,
      size: 7,
      font: fonts.regular,
      color: rgb(0.3, 0.3, 0.35),
    });
  }
}

/**
 * Generate a personal wallet check PDF
 */
export async function generatePersonalCheckPdf(data: CheckData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fonts = { regular, bold };

  for (let i = 0; i < data.quantity; i++) {
    const page = pdfDoc.addPage([WALLET_W, WALLET_H]);
    const checkNum = data.startingCheckNumber + i;
    await drawCheck(page, pdfDoc, data, checkNum, 0, 0, WALLET_W, WALLET_H, fonts);
  }

  return pdfDoc.save();
}

/**
 * Main entry point — dispatches to correct generator based on template
 */
export async function generateCheckPdf(data: CheckData): Promise<Uint8Array> {
  switch (data.templateId) {
    case "business-3up":
      return generateBusinessCheckPdf(data);
    case "voucher":
    case "payroll":
      return generateVoucherCheckPdf(data);
    case "personal-wallet":
    default:
      return generatePersonalCheckPdf(data);
  }
}

/**
 * Trigger browser download of a PDF blob
 */
export function downloadPdf(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
