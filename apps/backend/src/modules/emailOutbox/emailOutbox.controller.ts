import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../middleware/asyncHandler";
import { AppError } from "../../lib/errors";
import { requireAdmin } from "../../middleware/requireAuth";
import { parseStrictBody } from "../../lib/requestSchemas";
import { enqueueOutboxEmail, listOutbox } from "./emailOutbox.service";

export const emailOutboxRouter = Router();

const sendSchema = z
  .object({
    to: z.string().email(),
    subject: z.string().min(1),
    body: z.string(),
    relatedType: z.string().optional(),
    relatedId: z.string().optional(),
    userId: z.string().uuid().optional(),
  })
  .strict();

emailOutboxRouter.get(
  "/",
  requireAdmin,
  asyncHandler(async (_req, res) => {
    res.json(await listOutbox());
  })
);

emailOutboxRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const body = parseStrictBody(sendSchema, req.body, "Invalid email payload.");
    const record = await enqueueOutboxEmail({
      to: body.to,
      subject: body.subject,
      body: body.body,
      relatedType: body.relatedType ?? "",
      relatedId: body.relatedId ?? "",
      userId: body.userId ?? req.user.id,
    });
    res.status(201).json(record);
  })
);
