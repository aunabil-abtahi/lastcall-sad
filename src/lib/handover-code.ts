import crypto from "crypto";

// No 0/O or 1/I, so the code can be read aloud at a counter.
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function getCodeSecret(): string {
  const secret =
    process.env.SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.DATABASE_URL?.trim();
  if (!secret) {
    throw new Error("SESSION_SECRET must be set to issue handover codes.");
  }
  return secret;
}

/**
 * Six-character pickup / handover code for an order. It is an HMAC of the order id, so it
 * cannot be worked out from the order number. Only ever send it to the buyer.
 */
export function getHandoverCode(orderId: number): string {
  const digest = crypto
    .createHmac("sha256", getCodeSecret())
    .update(`handover:${orderId}`)
    .digest();
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[digest[i] % CODE_ALPHABET.length];
  }
  return code;
}

export function isHandoverCodeValid(orderId: number, submitted: string): boolean {
  const normalized = submitted.trim().toUpperCase().replace(/^LC-/, "").replace(/[\s-]+/g, "");
  const expected = Buffer.from(getHandoverCode(orderId), "utf8");
  const actual = Buffer.from(normalized, "utf8");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}
