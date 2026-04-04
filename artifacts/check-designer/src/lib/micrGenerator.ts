/**
 * MICR Line Generator — ANSI X9.27 / MICR E-13B standard
 *
 * E-13B special characters (Unicode + PDF ASCII substitutes):
 *   ⑆  U+2446  Transit symbol  → "C:" in PDF
 *   ⑉  U+2449  On-Us symbol    → "P:" in PDF
 *   ⑈  U+2448  Amount symbol   → "A:" in PDF (not used in standard format)
 *
 * Standard US check MICR format (per ANSI X9.27):
 *   ⑆RoutingNumber⑆ AccountNumber ⑉CheckNumber⑉
 *
 * Where:
 *   ⑆...⑆  Transit field  — 9-digit ABA routing number
 *   AccountNumber  — plain account digits (no trailing symbol)
 *   ⑉...⑉  On-Us field   — check serial number
 */

export const MICR_TRANSIT = "⑆";   // Transit delimiter (routing)
export const MICR_ON_US   = "⑉";   // On-Us delimiter  (check number)
export const MICR_AMOUNT  = "⑈";   // Amount symbol    (dollar amount, rarely printed)

/**
 * Generate the complete MICR bottom line for a check.
 * Format: ⑆ROUTING⑆ ACCOUNT ⑉CHECKNUM⑉
 */
export function generateMicrLine(
  routingNumber: string,
  accountNumber: string,
  checkNumber: number
): string {
  const routing  = routingNumber.replace(/\D/g, "").slice(0, 9);
  const account  = accountNumber.replace(/\D/g, "").slice(0, 12);
  const checkNum = String(checkNumber).padStart(6, "0");

  return `${MICR_TRANSIT}${routing}${MICR_TRANSIT} ${account} ${MICR_ON_US}${checkNum}${MICR_ON_US}`;
}

/**
 * Validate a routing number using the ABA checksum algorithm.
 * Returns true if the 9-digit checksum is valid.
 */
export function validateRoutingNumber(routing: string): boolean {
  const digits = routing.replace(/\D/g, "");
  if (digits.length !== 9) return false;

  const d = digits.split("").map(Number);
  const checksum =
    3 * (d[0] + d[3] + d[6]) +
    7 * (d[1] + d[4] + d[7]) +
    1 * (d[2] + d[5] + d[8]);

  return checksum % 10 === 0;
}

/** Format routing number for human display: XXX-XXXX-X */
export function displayRoutingNumber(routing: string): string {
  const digits = routing.replace(/\D/g, "");
  if (digits.length !== 9) return routing;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

/** Mask account number, showing only the last 4 digits */
export function maskAccountNumber(account: string): string {
  const digits = account.replace(/\D/g, "");
  if (digits.length <= 4) return digits;
  return `****${digits.slice(-4)}`;
}

/**
 * Sanitize MICR line for on-screen display.
 * The Unicode MICR control characters (⑆ U+2446, ⑉ U+2449) are in the
 * "Enclosed CJK" block and fall back to system fonts in most monospace fonts.
 * This replaces them with ASCII approximations that render consistently:
 *   ⑆ (Transit) → ": "  (colon — matches how real checks show the transit delimiter)
 *   ⑉ (On-Us)   → " :"  (colon — on-us delimiter)
 */
export function sanitizeMicrForDisplay(line: string): string {
  return line
    .replace(/⑆/g, "\u204F")   // ⁏ reversed semicolon — closer to MICR bracket
    .replace(/⑉/g, "\u2E2E")   // ⸮ reversed question mark — closer to MICR on-us
    .replace(/⑈/g, "\u00A4");  // ¤ currency sign — rarely used
}

/**
 * Get the display MICR line using simple ASCII substitutes that render
 * cleanly in any monospace font when the MICR E-13B font is unavailable.
 */
export function getMicrDisplayLine(line: string): string {
  return line
    .replace(/⑆/g, ":")
    .replace(/⑉/g, "=")
    .replace(/⑈/g, "#");
}

/**
 * Convert MICR line to the character encoding used by the
 * Advantage Laser Products / IDAutomation MICR E-13B TTF font.
 *
 * Font character mapping (confirmed from cmap table):
 *   'C' = Transit symbol  (⑆)  — surrounds ABA routing number
 *   'D' = On-Us symbol    (⑉)  — surrounds check serial number
 *   'B' = Dash symbol           — field separator (rarely used)
 *   'A' = Aux On-Us symbol
 *   '0'–'9' = digits as normal
 */
export function getMicrFontLine(line: string): string {
  return line
    .replace(/⑆/g, "C")
    .replace(/⑉/g, "D")
    .replace(/⑈/g, "B")
    .replace(/\s/g, " ");   // keep spaces as spaces
}
