// SSLCOMMERZ Sandbox V4 Payment Gateway Integration (SRS FR-PAY-14, FR-PAY-06)
// Never logs, prints, or exposes SSLCOMMERZ_STORE_PASSWORD to clients (NFR-SEC-10).

const SSLCOMMERZ_SANDBOX_INIT_URL = "https://sandbox.sslcommerz.com/gwprocess/v4/api.php";
const SSLCOMMERZ_SANDBOX_VALIDATOR_URL =
  "https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php";

function getCredentials(): {
  storeId: string;
  storePassword: string;
  mode: string;
  appUrl: string;
  ipnUrl: string;
} | null {
  const storeId = process.env.SSLCOMMERZ_STORE_ID?.trim();
  const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD?.trim();
  if (!storeId || !storePassword) return null;

  const appUrl = (process.env.APP_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");
  const ipnUrl =
    process.env.SSLCOMMERZ_IPN_URL?.trim() ||
    `${appUrl}/api/payments/sslcommerz/callback`;

  return {
    storeId,
    storePassword,
    mode: process.env.SSLCOMMERZ_MODE?.trim() || "sandbox",
    appUrl,
    ipnUrl,
  };
}

export function isSslcommerzConfigured(): boolean {
  return getCredentials() !== null;
}

export interface SslcommerzInitParams {
  tranId: string;
  orderId: number;
  amountMinor: number;
  currency: string;
  productName: string;
  productCategory: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerCity?: string;
  channel?: "bkash" | "nagad" | "rocket" | "visa_mastercard" | "any";
}

export interface SslcommerzInitResult {
  success: boolean;
  gatewayPageUrl: string | null;
  sessionKey: string | null;
  failedReason?: string;
}

export async function initSslcommerzSession(
  params: SslcommerzInitParams
): Promise<SslcommerzInitResult> {
  const creds = getCredentials();
  if (!creds) {
    return {
      success: false,
      gatewayPageUrl: null,
      sessionKey: null,
      failedReason: "SSLCOMMERZ Sandbox credentials are not configured on this server.",
    };
  }

  const amountBdt = (params.amountMinor / 100).toFixed(2);
  const callbackBase = `${creds.appUrl}/api/payments/sslcommerz/callback`;

  const body = new URLSearchParams({
    store_id: creds.storeId,
    store_passwd: creds.storePassword,
    total_amount: amountBdt,
    currency: params.currency.toUpperCase(),
    tran_id: params.tranId,
    success_url: `${callbackBase}?status=success&order_id=${params.orderId}&tran_id=${encodeURIComponent(params.tranId)}`,
    fail_url: `${callbackBase}?status=fail&order_id=${params.orderId}&tran_id=${encodeURIComponent(params.tranId)}`,
    cancel_url: `${callbackBase}?status=cancel&order_id=${params.orderId}&tran_id=${encodeURIComponent(params.tranId)}`,
    // ipn=1 tells the callback to answer with JSON instead of redirecting a browser
    ipn_url: `${creds.ipnUrl}${creds.ipnUrl.includes("?") ? "&" : "?"}ipn=1`,
    shipping_method: "NO",
    num_of_item: "1",
    product_name: params.productName.slice(0, 180),
    product_category: params.productCategory,
    product_profile: "general",
    cus_name: params.customerName.slice(0, 80),
    cus_email: params.customerEmail,
    cus_add1: "Dhaka, Bangladesh",
    cus_city: params.customerCity || "Dhaka",
    cus_postcode: "1209",
    cus_country: "Bangladesh",
    cus_phone: params.customerPhone || "+8801700000000",
    value_a: String(params.orderId),
  });

  if (params.channel && params.channel !== "any") {
    const multiCardMap: Record<string, string> = {
      bkash: "bkash",
      nagad: "nagad",
      rocket: "dbblmobilebanking",
      visa_mastercard: "visacard,mastercard",
    };
    if (multiCardMap[params.channel]) {
      body.set("multi_card_name", multiCardMap[params.channel]);
    }
  }

  const response = await fetch(SSLCOMMERZ_SANDBOX_INIT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    cache: "no-store",
  });

  if (!response.ok) {
    return {
      success: false,
      gatewayPageUrl: null,
      sessionKey: null,
      failedReason: `SSLCOMMERZ Sandbox gateway responded with HTTP ${response.status}.`,
    };
  }

  const data = (await response.json()) as {
    status?: string;
    GatewayPageURL?: string;
    sessionkey?: string;
    failedreason?: string;
  };

  if (data.status === "SUCCESS" && data.GatewayPageURL) {
    return {
      success: true,
      gatewayPageUrl: data.GatewayPageURL,
      sessionKey: data.sessionkey ?? null,
    };
  }

  return {
    success: false,
    gatewayPageUrl: null,
    sessionKey: null,
    failedReason: data.failedreason || "SSLCOMMERZ Sandbox initialization failed.",
  };
}

export interface SslcommerzValidationResult {
  valid: boolean;
  status: string;
  tranId: string | null;
  amountMinor: number;
  currency: string;
  cardType: string | null;
  bankTranId: string | null;
  raw: Record<string, unknown>;
}

/**
 * Authenticates an SSLCOMMERZ callback via Server-to-Server Order Validation API (FR-PAY-06).
 */
export async function validateSslcommerzPayment(
  valId: string
): Promise<SslcommerzValidationResult> {
  const creds = getCredentials();
  if (!creds || !valId) {
    return {
      valid: false,
      status: "UNCONFIGURED",
      tranId: null,
      amountMinor: 0,
      currency: "BDT",
      cardType: null,
      bankTranId: null,
      raw: {},
    };
  }

  const url = new URL(SSLCOMMERZ_SANDBOX_VALIDATOR_URL);
  url.searchParams.set("val_id", valId);
  url.searchParams.set("store_id", creds.storeId);
  url.searchParams.set("store_passwd", creds.storePassword);
  url.searchParams.set("v", "1");
  url.searchParams.set("format", "json");

  const response = await fetch(url.toString(), {
    method: "GET",
    cache: "no-store",
  });

  if (!response.ok) {
    return {
      valid: false,
      status: `HTTP_${response.status}`,
      tranId: null,
      amountMinor: 0,
      currency: "BDT",
      cardType: null,
      bankTranId: null,
      raw: {},
    };
  }

  const payload = (await response.json()) as Record<string, unknown>;
  const status = String(payload.status ?? "INVALID").toUpperCase();
  const valid = status === "VALID" || status === "VALIDATED";
  const amountMajor = Number(payload.amount ?? 0);
  const amountMinor = Number.isFinite(amountMajor) ? Math.round(amountMajor * 100) : 0;

  // Strip any echo of store credentials before persisting gateway_payload
  const sanitizedPayload: Record<string, unknown> = { ...payload };
  delete sanitizedPayload.store_passwd;
  delete sanitizedPayload.store_id;

  return {
    valid,
    status,
    tranId: typeof payload.tran_id === "string" ? payload.tran_id : null,
    amountMinor,
    currency: typeof payload.currency_type === "string"
      ? payload.currency_type
      : typeof payload.currency === "string"
        ? payload.currency
        : "BDT",
    cardType: typeof payload.card_type === "string" ? payload.card_type : null,
    bankTranId: typeof payload.bank_tran_id === "string" ? payload.bank_tran_id : null,
    raw: sanitizedPayload,
  };
}
