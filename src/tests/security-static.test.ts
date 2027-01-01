import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import { validateSslcommerzPayment } from "@/lib/sslcommerz";
import { resolveTestDatabaseUrl } from "./helpers/test-database";

const SRC_ROOT = path.resolve(process.cwd());

function walkFiles(dir: string, exts = [".ts", ".tsx"]): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "tests") {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

const APP_CODE_FILES = [
  ...walkFiles(path.join(SRC_ROOT, "app")),
  ...walkFiles(path.join(SRC_ROOT, "components")),
  ...walkFiles(path.join(SRC_ROOT, "lib")),
];

const API_ROUTE_FILES = walkFiles(path.join(SRC_ROOT, "app", "api")).filter((f) =>
  f.endsWith("route.ts")
);

describe("Static OWASP Top 10:2025 & SRS v0.2 Security Invariants", () => {
  it("contains zero XSS sinks (dangerouslySetInnerHTML, innerHTML, eval, new Function) (OWASP A05 / NFR-SEC-06 / TC-102)", () => {
    const violations: string[] = [];
    for (const file of APP_CODE_FILES) {
      const content = fs.readFileSync(file, "utf8");
      if (/\bdangerouslySetInnerHTML\b/.test(content)) {
        violations.push(`dangerouslySetInnerHTML in ${path.relative(SRC_ROOT, file)}`);
      }
      if (/\.innerHTML\s*=/.test(content)) {
        violations.push(`innerHTML assignment in ${path.relative(SRC_ROOT, file)}`);
      }
      if (/\beval\s*\(/.test(content) || /\bnew\s+Function\s*\(/.test(content)) {
        violations.push(`dynamic code eval in ${path.relative(SRC_ROOT, file)}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it("enforces session-bound CSRF validation on EVERY mutating API route including /api/auth/logout (NFR-SEC-07 / TC-103)", () => {
    expect(API_ROUTE_FILES.length).toBeGreaterThanOrEqual(45);

    const allowedUnauthenticatedMutations = new Set([
      "POST auth/login/route.ts",
      "POST auth/register/route.ts",
      "POST payments/sslcommerz/callback/route.ts",
    ]);

    const missingCsrf: string[] = [];

    for (const file of API_ROUTE_FILES) {
      const src = fs.readFileSync(file, "utf8");
      const rel = path.relative(path.join(SRC_ROOT, "app", "api"), file).replace(/\\/g, "/");
      const methods = [...src.matchAll(/export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\b/g)];

      for (let i = 0; i < methods.length; i++) {
        const method = methods[i][1];
        if (method === "GET") continue;

        const key = `${method} ${rel}`;
        if (allowedUnauthenticatedMutations.has(key)) continue;

        const start = methods[i].index ?? 0;
        const end = i + 1 < methods.length ? (methods[i + 1].index ?? src.length) : src.length;
        const body = src.slice(start, end);

        const enforcesCsrf =
          /require(Auth|Seller|Admin)\([^)]*csrf:\s*true/s.test(body) ||
          /require(Auth|Seller|Admin)\(\s*req\s*\)/.test(body) ||
          /validateCsrfRequest/.test(body);
        const explicitlyDisabled = /csrf:\s*false/.test(body);

        if (!enforcesCsrf || explicitlyDisabled) {
          missingCsrf.push(key);
        }
      }
    }

    expect(missingCsrf).toEqual([]);

    // Explicitly verify logout route enforces CSRF
    const logoutSrc = fs.readFileSync(
      path.join(SRC_ROOT, "app", "api", "auth", "logout", "route.ts"),
      "utf8"
    );
    expect(logoutSrc).toMatch(/requireAuth\s*\(\s*req\s*,\s*\{\s*csrf:\s*true\s*\}\s*\)/);
  });

  it("enforces server-side requireAdmin() on EVERY /api/admin/** route handler (OWASP A01 / NFR-SEC-02 / TC-43)", () => {
    const adminRoutes = API_ROUTE_FILES.filter((f) =>
      path.relative(path.join(SRC_ROOT, "app", "api"), f).replace(/\\/g, "/").startsWith("admin/")
    );
    expect(adminRoutes.length).toBeGreaterThanOrEqual(13);

    const unprotected: string[] = [];
    for (const file of adminRoutes) {
      const src = fs.readFileSync(file, "utf8");
      const rel = path.relative(path.join(SRC_ROOT, "app", "api"), file).replace(/\\/g, "/");
      const methods = [...src.matchAll(/export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\b/g)];
      for (let i = 0; i < methods.length; i++) {
        const start = methods[i].index ?? 0;
        const end = i + 1 < methods.length ? (methods[i + 1].index ?? src.length) : src.length;
        const body = src.slice(start, end);
        if (!/requireAdmin\s*\(/.test(body)) {
          unprotected.push(`${methods[i][1]} ${rel}`);
        }
      }
    }
    expect(unprotected).toEqual([]);
  });

  it("sets HttpOnly, SameSite=Lax, and production Secure flags on session cookies (NFR-SEC-11 / TC-107)", () => {
    const authSrc = fs.readFileSync(path.join(SRC_ROOT, "lib", "auth.ts"), "utf8");
    expect(authSrc).toContain("httpOnly: true");
    expect(authSrc).toContain('sameSite: "lax"');
    expect(authSrc).toContain("secure: shouldUseSecureCookie()");
  });

  it("omits all private evidence, PNR, ticket codes, canonical hashes, and password hashes from public catalogue queries (NFR-PRIV-01 / TC-45)", () => {
    const querySrc = fs.readFileSync(path.join(SRC_ROOT, "lib", "listings-query.ts"), "utf8");
    // Strip comments before checking SQL column selection
    const codeOnly = querySrc
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");

    expect(codeOnly).not.toContain("ticket_code_private");
    expect(codeOnly).not.toContain("booking_pnr_private");
    expect(codeOnly).not.toContain("canonical_ref_hash");
    expect(codeOnly).not.toContain("password_hash");
    expect(codeOnly).not.toContain("public.private_evidence");
  });

  it("keeps .env* gitignored and zero hardcoded secrets in tracked source files (OWASP A02 / NFR-SEC-10 / TC-106)", () => {
    const gitignore = fs.readFileSync(path.join(SRC_ROOT, ".gitignore"), "utf8");
    expect(gitignore).toMatch(/\.env/);

    const envExample = fs.readFileSync(path.join(SRC_ROOT, ".env.example"), "utf8");
    expect(envExample).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}/);
    expect(envExample).not.toMatch(/postgres(?:ql)?:\/\/[^<\s]+:[^<\[\s]+@/);

    const secretLeaks: string[] = [];
    for (const file of APP_CODE_FILES) {
      const content = fs.readFileSync(file, "utf8");
      if (/eyJ[A-Za-z0-9_-]{30,}\.[A-Za-z0-9_-]{10,}/.test(content)) {
        secretLeaks.push(`JWT/service key literal in ${path.relative(SRC_ROOT, file)}`);
      }
      if (/postgres(?:ql)?:\/\/[^<\s]+:[^<\s@]+@/.test(content)) {
        secretLeaks.push(`DB connection string literal in ${path.relative(SRC_ROOT, file)}`);
      }
    }
    expect(secretLeaks).toEqual([]);
  });

  it("never lets the database suites fall back to .env.local or the live project", () => {
    const testFiles = fs
      .readdirSync(path.join(SRC_ROOT, "tests"))
      .filter((name) => name.endsWith(".test.ts") && name !== "security-static.test.ts");
    for (const name of testFiles) {
      const content = fs.readFileSync(path.join(SRC_ROOT, "tests", name), "utf8");
      expect(content, name).not.toContain(".env.local");
      if (/from "@\/lib\/db"/.test(content)) expect(content, name).toContain("connectTestDatabase(");
    }
    expect(resolveTestDatabaseUrl({ DATABASE_URL: "postgresql://somewhere/live" })).toBeNull();
    expect(() =>
      resolveTestDatabaseUrl({ TEST_DATABASE_URL: "postgresql://db.mpzoiijcsmocyksurcer.example/x" })
    ).toThrow(/live/);
  });

  it("returns friendly error payloads without leaking stack traces or SQL details on 500 errors (OWASP A10)", async () => {
    const res = handleApiError(new Error("FATAL: password authentication failed for user postgres"));
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: string; code: string };
    expect(body.code).toBe("INTERNAL_ERROR");
    expect(body.error).not.toContain("password");
    expect(body.error).not.toContain("postgres");

    expect(parsePositiveIntId("42")).toBe(42);
    expect(parsePositiveIntId("0")).toBeNull();
    expect(parsePositiveIntId("-5")).toBeNull();
    expect(parsePositiveIntId("1; DROP TABLE users;--")).toBeNull();
  });

  it("fails closed when SSLCOMMERZ validation is called without val_id (FR-PAY-06 / TC-57)", async () => {
    const res = await validateSslcommerzPayment("");
    expect(res.valid).toBe(false);
    expect(res.status).toBe("UNCONFIGURED");
  });

  it("contains zero prohibited 'Escrow' terminology and zero purple/indigo/violet/fuchsia slop utility classes", () => {
    const domainViolations: string[] = [];
    const purpleRegex = /\b(?:bg|text|border|from|to|via|ring)-(?:purple|violet|indigo|fuchsia)-\d{2,3}\b/;

    for (const file of APP_CODE_FILES) {
      const content = fs.readFileSync(file, "utf8");
      const codeOnly = content
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      if (/\bescrow\b/i.test(codeOnly)) {
        domainViolations.push(`"escrow" term in ${path.relative(SRC_ROOT, file)}`);
      }
      if (purpleRegex.test(codeOnly)) {
        domainViolations.push(`purple-family Tailwind class in ${path.relative(SRC_ROOT, file)}`);
      }
    }
    expect(domainViolations).toEqual([]);
  });
});
