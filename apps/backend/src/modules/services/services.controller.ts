import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/asyncHandler';
import { AppError } from '../../lib/errors';
import { requireAdmin } from '../../middleware/requireAuth';
import { parseStrictBody } from '../../lib/requestSchemas';
import {
  addServicePrice,
  createService,
  listServicePrices,
  listServices,
  patchService,
} from './services.service';

export const servicesRouter = Router();

const families = ['Recurring', 'Annual', 'One-time', 'Notice', 'Advisory'] as const;
const billingTypes = ['One-time', 'Monthly', 'Yearly'] as const;

const initialPriceSchema = z
  .object({
    standardPaise: z.number().int().positive(),
    minimumPaise: z.number().int().positive(),
    effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict();

const createServiceSchema = z
  .object({
    name: z.string().min(1),
    family: z.enum(families),
    billingType: z.enum(billingTypes),
    unit: z.string().min(1),
    gstRatePercent: z.number().min(0).max(100),
    requiresAcceptanceCheck: z.boolean().optional(),
    initialPrice: initialPriceSchema,
  })
  .strict();

const patchServiceSchema = z
  .object({
    name: z.string().min(1).optional(),
    family: z.enum(families).optional(),
    billingType: z.enum(billingTypes).optional(),
    unit: z.string().min(1).optional(),
    gstRatePercent: z.number().min(0).max(100).optional(),
    requiresAcceptanceCheck: z.boolean().optional(),
    active: z.boolean().optional(),
  })
  .strict();

const addPriceSchema = z
  .object({
    standardPaise: z.number().int().positive(),
    minimumPaise: z.number().int().positive(),
    effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict();

function paramId(raw: string | string[] | undefined): string {
  return Array.isArray(raw) ? raw[0] : String(raw || '');
}

servicesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError('Authentication required', 401);
    res.json({ services: await listServices(req.user) });
  })
);

servicesRouter.post(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const body = parseStrictBody(createServiceSchema, req.body, 'Invalid service payload.');
    const service = await createService(req.user, body);
    res.status(201).json({ service });
  })
);

servicesRouter.patch(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const id = paramId(req.params.id);
    const body = parseStrictBody(patchServiceSchema, req.body, 'Invalid service patch.');
    if (Object.keys(body).length === 0) {
      throw new AppError('No fields to update.', 400);
    }
    const service = await patchService(req.user, id, body);
    res.json({ service });
  })
);

servicesRouter.get(
  '/:id/prices',
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const id = paramId(req.params.id);
    res.json({ prices: await listServicePrices(req.user, id) });
  })
);

servicesRouter.post(
  '/:id/prices',
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const id = paramId(req.params.id);
    const body = parseStrictBody(addPriceSchema, req.body, 'Invalid price payload.');
    const price = await addServicePrice(req.user, id, body);
    res.status(201).json({ price });
  })
);
