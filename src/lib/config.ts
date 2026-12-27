import type { PoolClient } from "pg";
import { query } from "./db";

export interface AppConfig {
  default_hold_minutes: number;
  login_throttle_max_failures: number;
  login_throttle_window_minutes: number;
  session_idle_minutes: number;
  session_absolute_hours: number;
}

export const DEFAULT_APP_CONFIG: AppConfig = {
  default_hold_minutes: 10,
  login_throttle_max_failures: 5,
  login_throttle_window_minutes: 5,
  session_idle_minutes: 15,
  session_absolute_hours: 8,
};

interface CachedConfig {
  value: AppConfig;
  expiresAt: number;
}

const CACHE_TTL_MS = 15_000;
let configCache: CachedConfig | null = null;

function parsePositiveInt(raw: string | undefined, fallback: number, min = 1, max = 1440): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

export function invalidateAppConfigCache(): void {
  configCache = null;
}

/**
 * Loads runtime settings from public.app_settings with a short 15s cache (NFR-MNT-01).
 */
export async function getAppConfig(client?: PoolClient): Promise<AppConfig> {
  if (!client && configCache && Date.now() < configCache.expiresAt) {
    return configCache.value;
  }

  try {
    const res = client
      ? await client.query<{ setting_key: string; setting_value: string }>(
          "SELECT setting_key, setting_value FROM public.app_settings"
        )
      : await query<{ setting_key: string; setting_value: string }>(
          "SELECT setting_key, setting_value FROM public.app_settings"
        );

    const map = new Map<string, string>();
    for (const row of res.rows) {
      map.set(row.setting_key, row.setting_value);
    }

    const cfg: AppConfig = {
      default_hold_minutes: parsePositiveInt(
        map.get("default_hold_minutes") ?? process.env.DEFAULT_HOLD_MINUTES,
        DEFAULT_APP_CONFIG.default_hold_minutes,
        1,
        120
      ),
      login_throttle_max_failures: parsePositiveInt(
        map.get("login_throttle_max_failures") ?? map.get("login_max_failures"),
        DEFAULT_APP_CONFIG.login_throttle_max_failures,
        1,
        50
      ),
      login_throttle_window_minutes: parsePositiveInt(
        map.get("login_throttle_window_minutes") ?? map.get("login_window_minutes"),
        DEFAULT_APP_CONFIG.login_throttle_window_minutes,
        1,
        60
      ),
      session_idle_minutes: parsePositiveInt(
        map.get("session_idle_minutes"),
        DEFAULT_APP_CONFIG.session_idle_minutes,
        1,
        480
      ),
      session_absolute_hours: parsePositiveInt(
        map.get("session_absolute_hours"),
        DEFAULT_APP_CONFIG.session_absolute_hours,
        1,
        72
      ),
    };

    if (!client) {
      configCache = { value: cfg, expiresAt: Date.now() + CACHE_TTL_MS };
    }
    return cfg;
  } catch {
    return { ...DEFAULT_APP_CONFIG };
  }
}

export async function getHoldDurationMinutes(client?: PoolClient): Promise<number> {
  const cfg = await getAppConfig(client);
  return cfg.default_hold_minutes;
}

export async function setAppSetting(
  settingKey: keyof AppConfig,
  settingValue: string,
  updatedBy: number | null,
  description?: string,
  client?: PoolClient
): Promise<void> {
  const sql = `
    INSERT INTO public.app_settings (setting_key, setting_value, description, updated_by, updated_at)
    VALUES ($1, $2, $3, $4, NOW())
    ON CONFLICT (setting_key) DO UPDATE
      SET setting_value = EXCLUDED.setting_value,
          description = COALESCE(EXCLUDED.description, public.app_settings.description),
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW()
  `;
  const params = [settingKey, settingValue, description ?? null, updatedBy];
  if (client) {
    await client.query(sql, params);
  } else {
    await query(sql, params);
  }
  invalidateAppConfigCache();
}
