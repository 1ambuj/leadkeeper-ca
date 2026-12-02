/**
 * Pure pricing / proposal money rules. Amounts are integer paise (1 rupee = 100 paise).
 * No database or browser imports.
 */

export type QuotedPriceStatus = 'ok' | 'below_standard' | 'below_minimum';

export type ServicePriceRecord = {
  serviceId: string;
  standardPaise: number;
  minimumPaise: number;
  /** YYYY-MM-DD */
  effectiveFrom: string;
};

export type ProposalLineInput = {
  quantity: number;
  quotedPaise: number;
  gstRatePercent: number;
};

export type ProposalLineTotals = {
  lineSubtotalPaise: number;
  lineGstPaise: number;
  lineTotalPaise: number;
};

export type ProposalTotals = {
  subtotalPaise: number;
  gstPaise: number;
  totalPaise: number;
};

/** Allowed below-minimum reason codes (domain whitelist). */
export const BELOW_MINIMUM_REASON_CODES = [
  'client_budget',
  'strategic_account',
  'competitive_match',
  'partner_instruction',
  'other',
] as const;

export type BelowMinimumReasonCode = (typeof BELOW_MINIMUM_REASON_CODES)[number];

/** Round half away from zero to nearest integer paisa (half up for positives). */
export function roundHalfUpPaise(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value >= 0) return Math.floor(value + 0.5);
  return -Math.floor(-value + 0.5);
}

/**
 * Latest price for a service whose effective_from is on or before onDate (YYYY-MM-DD).
 */
export function getEffectivePrice(
  prices: ServicePriceRecord[],
  serviceId: string,
  onDate: string
): ServicePriceRecord | null {
  const eligible = prices
    .filter((row) => row.serviceId === serviceId && row.effectiveFrom <= onDate)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  return eligible[0] ?? null;
}

/**
 * Compare a quoted unit price to the effective standard/minimum.
 * Equal to minimum is ok (not below_minimum). Discount = standard − quoted (not a field).
 */
export function checkQuotedPrice(
  quotedPaise: number,
  price: Pick<ServicePriceRecord, 'standardPaise' | 'minimumPaise'>
): { status: QuotedPriceStatus; shortfallPaise: number } {
  if (quotedPaise < price.minimumPaise) {
    return {
      status: 'below_minimum',
      shortfallPaise: price.minimumPaise - quotedPaise,
    };
  }
  if (quotedPaise < price.standardPaise) {
    return {
      status: 'below_standard',
      shortfallPaise: price.standardPaise - quotedPaise,
    };
  }
  return { status: 'ok', shortfallPaise: 0 };
}

export function validateBelowMinimumReason(
  code: string | null | undefined,
  comment: string | null | undefined
): { ok: true } | { ok: false; error: string } {
  const trimmedCode = (code || '').trim();
  if (!trimmedCode) {
    return { ok: false, error: 'Below-minimum reason code is required.' };
  }
  if (!(BELOW_MINIMUM_REASON_CODES as readonly string[]).includes(trimmedCode)) {
    return { ok: false, error: 'Below-minimum reason code is not recognised.' };
  }
  const trimmedComment = (comment || '').trim();
  if (trimmedComment.length < 20) {
    return {
      ok: false,
      error: 'Below-minimum comment must be at least 20 characters.',
    };
  }
  return { ok: true };
}

/**
 * Line: professional fee = quantity × unit quoted (paise), GST on that fee, both rounded half-up.
 */
export function computeLine(
  quantity: number,
  quotedPaise: number,
  gstRatePercent: number
): ProposalLineTotals {
  const lineSubtotalPaise = roundHalfUpPaise(quantity * quotedPaise);
  const lineGstPaise = roundHalfUpPaise(lineSubtotalPaise * (gstRatePercent / 100));
  return {
    lineSubtotalPaise,
    lineGstPaise,
    lineTotalPaise: lineSubtotalPaise + lineGstPaise,
  };
}

/** Sum of already-rounded line amounts (GST is not recomputed on the grand total). */
export function computeProposalTotals(lines: ProposalLineTotals[]): ProposalTotals {
  const subtotalPaise = lines.reduce((sum, line) => sum + line.lineSubtotalPaise, 0);
  const gstPaise = lines.reduce((sum, line) => sum + line.lineGstPaise, 0);
  return {
    subtotalPaise,
    gstPaise,
    totalPaise: subtotalPaise + gstPaise,
  };
}

/** Indian digit grouping for the rupee integer part (e.g. 12,34,567). */
export function formatIndianInteger(rupees: number): string {
  const abs = Math.floor(Math.abs(rupees)).toString();
  if (abs.length <= 3) return abs;
  const last3 = abs.slice(-3);
  let rest = abs.slice(0, -3);
  const parts: string[] = [];
  while (rest.length > 2) {
    parts.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest.length) parts.unshift(rest);
  return `${parts.join(',')},${last3}`;
}

/**
 * Convert a rupee string (e.g. "1234.56", "0.30", "100") to integer paise.
 * Uses string/bigint maths — no floating-point.
 */
export function rupeesStringToPaise(raw: string): number | null {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/,/g, '')
    .replace(/^₹/, '')
    .trim();
  if (!cleaned) return null;
  // Reject signed amounts and more than two decimal places (no silent rounding).
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [wholePart, fracPart = ''] = cleaned.split('.');
  const frac = `${fracPart}00`.slice(0, 2);
  const paise = BigInt(wholePart || '0') * 100n + BigInt(frac || '0');
  if (paise <= 0n) return null;
  if (paise > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(paise);
}

/** Message when activating a service that has no price in effect today (IST). */
export const SERVICE_ACTIVATE_NEEDS_PRICE =
  'Add a price that is in effect today first';

/**
 * Deactivating is always allowed. Activating requires a price with
 * effective_from on or before today (caller supplies the IST “today” check).
 */
export function validateServiceActivation(input: {
  nextActive: boolean;
  hasPriceInEffectOnOrBeforeToday: boolean;
}): { ok: true } | { ok: false; error: string } {
  if (!input.nextActive) return { ok: true };
  if (!input.hasPriceInEffectOnOrBeforeToday) {
    return { ok: false, error: SERVICE_ACTIVATE_NEEDS_PRICE };
  }
  return { ok: true };
}

/** Format paise as ₹ with Indian grouping and two decimal places. */
export function formatRupees(paise: number): string {
  const negative = paise < 0;
  const abs = Math.abs(Math.trunc(paise));
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  const body = `${formatIndianInteger(rupees)}.${rem.toString().padStart(2, '0')}`;
  return `${negative ? '-' : ''}₹${body}`;
}

/**
 * Compact Indian money label for dashboards, e.g. ₹4.2L or ₹1.2Cr.
 * Input is integer paise; values under ₹1,000 show as ₹N (whole rupees).
 */
export function shortRupees(paise: number): string {
  const negative = paise < 0;
  const rupees = Math.abs(Math.trunc(paise)) / 100;
  const sign = negative ? '-' : '';
  if (rupees >= 1_00_00_000) {
    const cr = rupees / 1_00_00_000;
    const body = cr >= 10 ? cr.toFixed(1).replace(/\.0$/, '') : cr.toFixed(1);
    return `${sign}₹${body}Cr`;
  }
  if (rupees >= 1_00_000) {
    const lakh = rupees / 1_00_000;
    const body = lakh >= 10 ? lakh.toFixed(1).replace(/\.0$/, '') : lakh.toFixed(1);
    return `${sign}₹${body}L`;
  }
  if (rupees >= 1_000) {
    const k = rupees / 1_000;
    const body = k >= 10 ? k.toFixed(1).replace(/\.0$/, '') : k.toFixed(1);
    return `${sign}₹${body}K`;
  }
  return `${sign}₹${Math.round(rupees)}`;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validate a new append-only price row before insert.
 * Does not mutate existing rows; enforces minimum ≤ standard and effective-from order.
 */
export function validatePriceRecord(input: {
  standardPaise: number;
  minimumPaise: number;
  effectiveFrom: string;
  /** Latest existing effective_from for this service, if any. */
  latestEffectiveFrom?: string | null;
}): { ok: true } | { ok: false; error: string } {
  const { standardPaise, minimumPaise, effectiveFrom, latestEffectiveFrom } = input;

  if (!Number.isInteger(standardPaise) || standardPaise <= 0) {
    return { ok: false, error: 'Standard price must be a whole number of paise greater than zero.' };
  }
  if (!Number.isInteger(minimumPaise) || minimumPaise <= 0) {
    return { ok: false, error: 'Minimum price must be a whole number of paise greater than zero.' };
  }
  if (minimumPaise > standardPaise) {
    return { ok: false, error: 'Minimum cannot be above the standard price.' };
  }
  if (!DATE_RE.test(effectiveFrom)) {
    return { ok: false, error: 'Effective from must be a date in YYYY-MM-DD form.' };
  }
  if (latestEffectiveFrom && effectiveFrom < latestEffectiveFrom) {
    return {
      ok: false,
      error: `Effective from cannot be earlier than the latest price (${latestEffectiveFrom}).`,
    };
  }
  if (latestEffectiveFrom && effectiveFrom === latestEffectiveFrom) {
    return {
      ok: false,
      error: `A price already exists for ${effectiveFrom}. Choose a later effective date.`,
    };
  }
  return { ok: true };
}
