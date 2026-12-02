import type { Service, ServiceBillingType, ServiceFamily, ServicePrice } from '@shared/types';
import { validatePriceRecord, validateServiceActivation } from '@shared/domain';
import { todayIstYmd } from '@shared/utils/istPeriod';
import { pool } from '../../db/pool';
import { AppError } from '../../lib/errors';
import { createActivityLog } from '../activityLogs/activityLogs.service';
import type { RequestUser } from '../../middleware/requireAuth';

/** Default SSA firm from migration 015. */
export const DEFAULT_FIRM_ID = '00000000-0000-4000-8000-0000000000f1';

export type ServiceListItem = {
  id: string;
  firmId: string;
  name: string;
  family: ServiceFamily;
  billingType: ServiceBillingType;
  unit: string;
  gstRatePercent: number;
  requiresAcceptanceCheck: boolean;
  active: boolean;
  createdAt: string;
  standardPaise: number | null;
  effectiveFrom: string | null;
  /** Present for admins only. */
  minimumPaise?: number | null;
};

export type CreateServiceInput = {
  name: string;
  family: ServiceFamily;
  billingType: ServiceBillingType;
  unit: string;
  gstRatePercent: number;
  requiresAcceptanceCheck?: boolean;
  initialPrice: {
    standardPaise: number;
    minimumPaise: number;
    effectiveFrom: string;
  };
};

export type PatchServiceInput = {
  name?: string;
  family?: ServiceFamily;
  billingType?: ServiceBillingType;
  unit?: string;
  gstRatePercent?: number;
  requiresAcceptanceCheck?: boolean;
  active?: boolean;
};

export type AddPriceInput = {
  standardPaise: number;
  minimumPaise: number;
  effectiveFrom: string;
};

function isoDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? '').slice(0, 10);
}

function isoDateTime(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value ?? '');
}

function mapServiceRow(row: Record<string, unknown>): Service {
  return {
    id: String(row.id),
    firmId: String(row.firm_id),
    name: String(row.name),
    family: row.family as ServiceFamily,
    billingType: row.billing_type as ServiceBillingType,
    unit: String(row.unit),
    gstRatePercent: Number(row.gst_rate_percent),
    requiresAcceptanceCheck: Boolean(row.requires_acceptance_check),
    active: Boolean(row.active),
    createdAt: isoDateTime(row.created_at),
  };
}

function mapPriceRow(row: Record<string, unknown>): ServicePrice {
  return {
    id: String(row.id),
    firmId: String(row.firm_id),
    serviceId: String(row.service_id),
    standardPaise: Number(row.standard_paise),
    minimumPaise: Number(row.minimum_paise),
    effectiveFrom: isoDate(row.effective_from),
    createdBy: String(row.created_by),
    createdAt: isoDateTime(row.created_at),
  };
}

function assertAdmin(actor: RequestUser): void {
  if (actor.role !== 'admin') {
    throw new AppError('Forbidden', 403);
  }
}

async function hasPriceInEffectOnOrBefore(
  serviceId: string,
  onDate: string
): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1
     FROM service_prices
     WHERE service_id = $1 AND effective_from <= $2::date
     LIMIT 1`,
    [serviceId, onDate]
  );
  return (result.rowCount ?? 0) > 0;
}

export async function listServices(actor: RequestUser): Promise<ServiceListItem[]> {
  const today = todayIstYmd();
  const result = await pool.query(
    `SELECT s.*,
            p.standard_paise,
            p.minimum_paise,
            p.effective_from
     FROM services s
     LEFT JOIN LATERAL (
       SELECT standard_paise, minimum_paise, effective_from
       FROM service_prices
       WHERE service_id = s.id AND effective_from <= $2::date
       ORDER BY effective_from DESC
       LIMIT 1
     ) p ON TRUE
     WHERE s.firm_id = $1
     ORDER BY s.name ASC`,
    [DEFAULT_FIRM_ID, today]
  );

  const isAdmin = actor.role === 'admin';
  return result.rows.map((row) => {
    const base = mapServiceRow(row as Record<string, unknown>);
    const hasPrice = row.standard_paise != null;
    const item: ServiceListItem = {
      ...base,
      standardPaise: hasPrice ? Number(row.standard_paise) : null,
      effectiveFrom: hasPrice ? isoDate(row.effective_from) : null,
    };
    if (isAdmin) {
      item.minimumPaise = hasPrice ? Number(row.minimum_paise) : null;
    }
    return item;
  });
}

export async function createService(
  actor: RequestUser,
  input: CreateServiceInput
): Promise<Service> {
  assertAdmin(actor);

  const priceCheck = validatePriceRecord({
    standardPaise: input.initialPrice.standardPaise,
    minimumPaise: input.initialPrice.minimumPaise,
    effectiveFrom: input.initialPrice.effectiveFrom,
  });
  if (!priceCheck.ok) {
    throw new AppError(priceCheck.error, 400);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const serviceResult = await client.query(
      `INSERT INTO services (
         firm_id, name, family, billing_type, unit, gst_rate_percent, requires_acceptance_check, active
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE)
       RETURNING *`,
      [
        DEFAULT_FIRM_ID,
        input.name.trim(),
        input.family,
        input.billingType,
        input.unit.trim(),
        input.gstRatePercent,
        input.requiresAcceptanceCheck === true,
      ]
    );
    const created = mapServiceRow(serviceResult.rows[0] as Record<string, unknown>);

    const priceResult = await client.query(
      `INSERT INTO service_prices (
         firm_id, service_id, standard_paise, minimum_paise, effective_from, created_by
       ) VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING *`,
      [
        DEFAULT_FIRM_ID,
        created.id,
        input.initialPrice.standardPaise,
        input.initialPrice.minimumPaise,
        input.initialPrice.effectiveFrom,
        actor.id,
      ]
    );
    const price = mapPriceRow(priceResult.rows[0] as Record<string, unknown>);

    await createActivityLog(
      {
        leadId: 'system',
        actorId: actor.id,
        action: 'Service Created',
        details: `Created service "${created.name}" (${created.family}, ${created.billingType}).`,
        newValue: JSON.stringify(created),
      },
      client
    );
    await createActivityLog(
      {
        leadId: 'system',
        actorId: actor.id,
        action: 'Service Price Added',
        details: `Added price for "${created.name}" effective ${price.effectiveFrom}.`,
        newValue: JSON.stringify(price),
      },
      client
    );

    await client.query('COMMIT');
    return created;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function patchService(
  actor: RequestUser,
  serviceId: string,
  input: PatchServiceInput
): Promise<Service> {
  assertAdmin(actor);
  const existingRes = await pool.query(`SELECT * FROM services WHERE id = $1 AND firm_id = $2`, [
    serviceId,
    DEFAULT_FIRM_ID,
  ]);
  if (existingRes.rowCount === 0) {
    throw new AppError('Service not found', 404);
  }
  const before = mapServiceRow(existingRes.rows[0] as Record<string, unknown>);

  if (input.active === true) {
    const today = todayIstYmd();
    const hasPrice = await hasPriceInEffectOnOrBefore(serviceId, today);
    const gate = validateServiceActivation({
      nextActive: true,
      hasPriceInEffectOnOrBeforeToday: hasPrice,
    });
    if (!gate.ok) {
      throw new AppError(gate.error, 400);
    }
  }

  const result = await pool.query(
    `UPDATE services SET
       name = COALESCE($3, name),
       family = COALESCE($4, family),
       billing_type = COALESCE($5, billing_type),
       unit = COALESCE($6, unit),
       gst_rate_percent = COALESCE($7, gst_rate_percent),
       requires_acceptance_check = COALESCE($8, requires_acceptance_check),
       active = COALESCE($9, active)
     WHERE id = $1 AND firm_id = $2
     RETURNING *`,
    [
      serviceId,
      DEFAULT_FIRM_ID,
      input.name?.trim() ?? null,
      input.family ?? null,
      input.billingType ?? null,
      input.unit?.trim() ?? null,
      input.gstRatePercent ?? null,
      input.requiresAcceptanceCheck ?? null,
      input.active ?? null,
    ]
  );
  const after = mapServiceRow(result.rows[0] as Record<string, unknown>);
  await createActivityLog({
    leadId: 'system',
    actorId: actor.id,
    action: 'Service Updated',
    details: `Updated service "${after.name}".`,
    oldValue: JSON.stringify(before),
    newValue: JSON.stringify(after),
  });
  return after;
}

export async function listServicePrices(
  actor: RequestUser,
  serviceId: string
): Promise<ServicePrice[]> {
  assertAdmin(actor);
  const service = await pool.query(`SELECT id FROM services WHERE id = $1 AND firm_id = $2`, [
    serviceId,
    DEFAULT_FIRM_ID,
  ]);
  if (service.rowCount === 0) {
    throw new AppError('Service not found', 404);
  }
  const result = await pool.query(
    `SELECT * FROM service_prices
     WHERE service_id = $1 AND firm_id = $2
     ORDER BY effective_from DESC`,
    [serviceId, DEFAULT_FIRM_ID]
  );
  return result.rows.map((row) => mapPriceRow(row as Record<string, unknown>));
}

export async function addServicePrice(
  actor: RequestUser,
  serviceId: string,
  input: AddPriceInput
): Promise<ServicePrice> {
  assertAdmin(actor);

  const service = await pool.query(`SELECT * FROM services WHERE id = $1 AND firm_id = $2`, [
    serviceId,
    DEFAULT_FIRM_ID,
  ]);
  if (service.rowCount === 0) {
    throw new AppError('Service not found', 404);
  }
  const serviceName = String(service.rows[0].name);

  const latestRes = await pool.query(
    `SELECT effective_from FROM service_prices
     WHERE service_id = $1
     ORDER BY effective_from DESC
     LIMIT 1`,
    [serviceId]
  );
  const latestEffectiveFrom =
    latestRes.rowCount && latestRes.rows[0]
      ? isoDate(latestRes.rows[0].effective_from)
      : null;

  const validation = validatePriceRecord({
    standardPaise: input.standardPaise,
    minimumPaise: input.minimumPaise,
    effectiveFrom: input.effectiveFrom,
    latestEffectiveFrom,
  });
  if (!validation.ok) {
    throw new AppError(validation.error, 400);
  }

  let result;
  try {
    result = await pool.query(
      `INSERT INTO service_prices (
         firm_id, service_id, standard_paise, minimum_paise, effective_from, created_by
       ) VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING *`,
      [
        DEFAULT_FIRM_ID,
        serviceId,
        input.standardPaise,
        input.minimumPaise,
        input.effectiveFrom,
        actor.id,
      ]
    );
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === '23505') {
      throw new AppError(
        `A price already exists for ${input.effectiveFrom}. Choose a later effective date.`,
        400
      );
    }
    throw err;
  }

  const created = mapPriceRow(result.rows[0] as Record<string, unknown>);
  await createActivityLog({
    leadId: 'system',
    actorId: actor.id,
    action: 'Service Price Added',
    details: `Added price for "${serviceName}" effective ${created.effectiveFrom}.`,
    oldValue: latestEffectiveFrom
      ? JSON.stringify({ latestEffectiveFrom })
      : undefined,
    newValue: JSON.stringify(created),
  });
  return created;
}
