import type { AppSettings, Holiday } from "@shared/types";
import { DEFAULT_APP_SETTINGS } from "@shared/config/appConfig";
import { pool } from "../../db/pool";
import { AppError } from "../../lib/errors";
import { mergeAppSettings } from "../../jobs/mappers";

function assertSettingsPatch(updates: Partial<AppSettings>): void {
  if (updates.firstResponseLimitHours !== undefined) {
    const h = updates.firstResponseLimitHours;
    if (!Number.isInteger(h) || h < 1 || h > 168) {
      throw new AppError(
        'firstResponseLimitHours must be an integer between 1 and 168.',
        400
      );
    }
  }
  if (updates.priorityProbabilities) {
    for (const key of ['Hot', 'Warm', 'Cold'] as const) {
      const v = updates.priorityProbabilities[key];
      if (v !== undefined && (!Number.isFinite(v) || v < 0 || v > 100)) {
        throw new AppError(
          `priorityProbabilities.${key} must be between 0 and 100.`,
          400
        );
      }
    }
  }
  if (updates.staleLimits) {
    for (const key of ['Hot', 'Warm', 'Cold'] as const) {
      const v = updates.staleLimits[key];
      if (v !== undefined && (!Number.isInteger(v) || v < 1)) {
        throw new AppError(`staleLimits.${key} must be an integer of 1 or more.`, 400);
      }
    }
  }
}

function mapHoliday(row: Record<string, unknown>): Holiday {
  const date =
    row.date instanceof Date
      ? row.date.toISOString().slice(0, 10)
      : String(row.date).slice(0, 10);
  return {
    id: date,
    date,
    name: String(row.name ?? ""),
  };
}

export async function getSettings(): Promise<AppSettings> {
  const [settingsRes, holidaysRes] = await Promise.all([
    pool.query(`SELECT data FROM settings WHERE id = 1`),
    pool.query(`SELECT date, name FROM holidays ORDER BY date`),
  ]);
  const holidays = holidaysRes.rows.map((r) => mapHoliday(r as Record<string, unknown>));
  const data = settingsRes.rows[0]?.data ?? DEFAULT_APP_SETTINGS;
  return mergeAppSettings(data, holidays);
}

export async function updateSettings(
  updates: Partial<AppSettings>
): Promise<AppSettings> {
  assertSettingsPatch(updates);
  const current = await getSettings();
  const next: AppSettings = {
    ...current,
    ...updates,
    staleLimits: { ...current.staleLimits, ...(updates.staleLimits || {}) },
    escalationDays: {
      ...current.escalationDays,
      ...(updates.escalationDays || {}),
    },
    reminderTimes: {
      ...current.reminderTimes,
      ...(updates.reminderTimes || {}),
    },
    priorityProbabilities: {
      ...current.priorityProbabilities,
      ...(updates.priorityProbabilities || {}),
    },
    visibility: { ...current.visibility, ...(updates.visibility || {}) },
    firstResponseLimitHours:
      typeof updates.firstResponseLimitHours === 'number' &&
      updates.firstResponseLimitHours > 0
        ? Math.round(updates.firstResponseLimitHours)
        : current.firstResponseLimitHours,
    leadSources: updates.leadSources ?? current.leadSources,
    closedReasons: updates.closedReasons ?? current.closedReasons,
    workingDays: updates.workingDays ?? current.workingDays,
    holidays: updates.holidays ?? current.holidays,
  };

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO settings (id, data) VALUES (1, $1::jsonb)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [JSON.stringify({ ...next, holidays: [] })]
    );
    await client.query(`DELETE FROM holidays`);
    for (const h of next.holidays || []) {
      await client.query(`INSERT INTO holidays (date, name) VALUES ($1, $2)`, [
        h.date,
        h.name,
      ]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  return getSettings();
}
