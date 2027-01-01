"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { stripRequirementCodes } from "@/lib/format";
import type { ApiErrorResponse, AuthMeResponse, User } from "@/lib/types";

/** Fired when the server answers 401, so the app notices an expired session at once. */
const SESSION_EXPIRED_EVENT = "lastcall:session-expired";

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiFetchOptions extends RequestInit {
  /** Override CSRF token for this request (defaults to active session token). */
  csrfToken?: string | null;
  /** Convenience JSON payload; automatically stringifies & sets Content-Type. */
  json?: unknown;
}

// Module-level CSRF token synced by AuthProvider so standalone apiFetch works anywhere.
let cachedCsrfToken: string | null = null;

export function setCachedCsrfToken(token: string | null): void {
  cachedCsrfToken = token;
}

export function getCachedCsrfToken(): string | null {
  return cachedCsrfToken;
}

async function ensureCsrfToken(): Promise<string | null> {
  if (cachedCsrfToken) return cachedCsrfToken;
  try {
    const res = await fetch("/api/auth/csrf", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as { csrfToken?: string | null };
      if (data.csrfToken) {
        cachedCsrfToken = data.csrfToken;
        return data.csrfToken;
      }
    }
  } catch {
    // Ignore bootstrap failures; caller will handle server response.
  }
  return null;
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Typed fetch wrapper that sends same-origin cookies and automatically injects
 * `X-CSRF-Token` on all mutating HTTP requests (NFR-SEC-07).
 */
export async function apiFetch<T = unknown>(
  url: string,
  init: ApiFetchOptions = {}
): Promise<T> {
  const { csrfToken: explicitCsrf, json, headers: initHeaders, body: initBody, ...rest } = init;
  const method = (rest.method ?? (json !== undefined ? "POST" : "GET")).toUpperCase();
  const headers = new Headers(initHeaders);

  let body = initBody;
  if (json !== undefined) {
    body = JSON.stringify(json);
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
  }

  if (MUTATING_METHODS.has(method)) {
    const token = explicitCsrf ?? cachedCsrfToken ?? (await ensureCsrfToken());
    if (token && !headers.has("X-CSRF-Token")) {
      headers.set("X-CSRF-Token", token);
    }
  }

  const res = await fetch(url, {
    ...rest,
    method,
    headers,
    body,
    credentials: "same-origin",
    cache: rest.cache ?? "no-store",
  });

  const contentType = res.headers.get("content-type") ?? "";
  let parsed: unknown = null;
  if (contentType.includes("application/json")) {
    try {
      parsed = await res.json();
    } catch {
      parsed = null;
    }
  } else {
    const text = await res.text();
    parsed = text ? { message: text } : null;
  }

  // Keep cached CSRF token fresh whenever login/register/me returns one.
  if (
    parsed &&
    typeof parsed === "object" &&
    "csrfToken" in parsed &&
    typeof (parsed as { csrfToken?: unknown }).csrfToken === "string"
  ) {
    cachedCsrfToken = (parsed as { csrfToken: string }).csrfToken;
  }

  if (!res.ok) {
    if (res.status === 401 && !url.startsWith("/api/auth/")) {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    const errBody = (parsed ?? {}) as Partial<ApiErrorResponse>;
    const message =
      (errBody.error && stripRequirementCodes(errBody.error)) ||
      (res.status === 401
        ? "Please sign in to continue."
        : res.status === 403
          ? "You do not have permission to perform this action."
          : res.status === 413
            ? "That file is too large. Please use one under 4 MB."
            : res.status === 429
              ? "Too many attempts. Please wait before trying again."
              : "Something went wrong on our side. Please try again.");
    throw new ApiError(message, res.status, errBody.code, errBody.details);
  }

  return parsed as T;
}

export interface AuthContextValue {
  user: User | null;
  authenticated: boolean;
  loading: boolean;
  csrfToken: string | null;
  unreadNotifications: number;
  serverNow: string | null;
  serverOffsetMs: number;
  refresh: () => Promise<AuthMeResponse | null>;
  logout: () => Promise<void>;
  setUnreadNotifications: React.Dispatch<React.SetStateAction<number>>;
  apiFetch: typeof apiFetch;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);
  const [serverNow, setServerNow] = useState<string | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const mountedRef = useRef(true);

  const refresh = useCallback(async (): Promise<AuthMeResponse | null> => {
    try {
      const data = await apiFetch<AuthMeResponse>("/api/auth/me", {
        method: "GET",
      });
      if (!mountedRef.current) return data;

      // Keep the same object when nothing changed, so forms that depend on `user` are not reset
      const nextUser = data.authenticated ? data.user : null;
      setUser((prev) => (JSON.stringify(prev) === JSON.stringify(nextUser) ? prev : nextUser));
      setCsrfToken(data.csrfToken ?? null);
      setCachedCsrfToken(data.csrfToken ?? null);
      setUnreadNotifications(data.unreadNotifications ?? 0);
      setServerNow(data.serverNow ?? null);
      if (data.serverNow) {
        const parsedServerMs = Date.parse(data.serverNow);
        if (!Number.isNaN(parsedServerMs)) {
          setServerOffsetMs(parsedServerMs - Date.now());
        }
      }
      return data;
    } catch {
      // A failed request says nothing about the session, so keep what we already know
      return null;
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await apiFetch("/api/auth/logout", {
        method: "POST",
        csrfToken,
      });
    } catch {
      // Clear local session state even if session already expired server-side.
    } finally {
      if (mountedRef.current) {
        setUser(null);
        setCsrfToken(null);
        setCachedCsrfToken(null);
        setUnreadNotifications(0);
      }
    }
  }, [csrfToken]);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    const onSessionExpired = () => void refresh();
    window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => {
      mountedRef.current = false;
      window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    };
  }, [refresh]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authenticated: Boolean(user),
      loading,
      csrfToken,
      unreadNotifications,
      serverNow,
      serverOffsetMs,
      refresh,
      logout,
      setUnreadNotifications,
      apiFetch,
    }),
    [
      user,
      loading,
      csrfToken,
      unreadNotifications,
      serverNow,
      serverOffsetMs,
      refresh,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an <AuthProvider>.");
  }
  return ctx;
}

/** Optional hook for shared primitives that may also render in isolated contexts. */
export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}
