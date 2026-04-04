/**
 * MICR Line Generator
 * Generates bank-standard MICR E-13B format lines
 *
 * MICR E-13B Special Characters:
 * ⑆ (transit) = routing delimiter  [U+2446 or custom]
 * ⑈ (on-us) = account delimiter   [U+2448]
 * ⑇ (dash) = dash symbol           [U+2447]
 * ⑉ (amount) = amount symbol       [U+2449]
 *
 * Standard MICR line format:
 * ⑆RRRRRRRR⑆ AAAAAAAAAA⑈ CCCCCC⑉
 * Where R = routing, A = account, C = check number
 */

/* MICR special characters — displayed in monospace as approximations */
export const MICR_TRANSIT = "⑆";
export const MICR_ON_US = "⑈";
export const MICR_DASH = "⑇";
export const MICR_AMOUNT = "⑉";

/**
 * Format a routing number with MICR transit symbols
 * Standard: ⑆RRRRRRRR⑆
 */
export function formatMicrRouting(routingNumber: string): string {
  const cleaned = routingNumber.replace(/\D/g, "").slice(0, 9);
  return `${MICR_TRANSIT}${cleaned}${MICR_TRANSIT}`;
}

/**
 * Format account number with MICR on-us symbol
 * Standard: AAAAAAAAAA⑈
 */
export function formatMicrAccount(accountNumber: string): string {
  const cleaned = accountNumber.replace(/\D/g, "").slice(0, 12);
  return `${cleaned}${MICR_ON_US}`;
}

/**
 * Format check number for MICR
 * Standard: CCCCCC⑉
 */
export function formatMicrCheckNumber(checkNumber: number): string {
  const padded = String(checkNumber).padStart(6, "0");
  return `${padded}${MICR_AMOUNT}`;
}

/**
 * Generate the complete MICR bottom line for a check
 * Format: ⑆RRRRRRRR⑆ AAAAAAAAAA⑈ CCCCCC
 */
export function generateMicrLine(
  routingNumber: string,
  accountNumber: string,
  checkNumber: number
): string {
  const routing = formatMicrRouting(routingNumber);
  const account = formatMicrAccount(accountNumber);
  const checkNum = formatMicrCheckNumber(checkNumber);
  return `${routing} ${account} ${checkNum}`;
}

/**
 * Validate a routing number using ABA checksum algorithm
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

/**
 * Format routing number for display (XXX-XXXX-X)
 */
export function displayRoutingNumber(routing: string): string {
  const digits = routing.replace(/\D/g, "");
  if (digits.length !== 9) return routing;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

/**
 * Format account number for display with partial masking
 */
export function maskAccountNumber(account: string): string {
  const digits = account.replace(/\D/g, "");
  if (digits.length <= 4) return digits;
  return `****${digits.slice(-4)}`;
}
