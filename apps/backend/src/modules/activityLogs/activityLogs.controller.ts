import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../middleware/asyncHandler";
import { AppError } from "../../lib/errors";
import { parseStrictBody } from "../../lib/requestSchemas";
import {
  createActivityLog,
  createActivityLogsBatch,
  listActivityLogs,
} from "./activityLogs.service";

export const activityLogsRouter = Router();

const createSchema = z
  .object({
    leadId: z.string().min(1),
    action: z.string().min(1),
    details: z.string().optional(),
    oldValue: z.string().optional(),
    newValue: z.string().optional(),
  })
  .strict();

const batchSchema = z
  .object({
    logs: z
      .array(
        z.object({
          leadId: z.string().min(1),
          action: z.string().min(1),
          details: z.string().optional(),
          oldValue: z.string().optional(),
          newValue: z.string().optional(),
        })
      )
      .min(1),
  })
  .strict();

activityLogsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const leadId = typeof req.query.leadId === "string" ? req.query.leadId : undefined;
    res.json(await listActivityLogs(leadId));
  })
);

activityLogsRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const body = parseStrictBody(createSchema, req.body, "Invalid activity log payload.");
    const log = await createActivityLog({
      leadId: body.leadId,
      action: body.action,
      details: body.details ?? "",
      oldValue: body.oldValue,
      newValue: body.newValue,
      actorId: req.user.id,
    });
    res.status(201).json(log);
  })
);

activityLogsRouter.post(
  "/batch",
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const body = parseStrictBody(batchSchema, req.body, "Invalid batch payload.");
    const logs = await createActivityLogsBatch(
      body.logs.map((l) => ({
        leadId: l.leadId,
        action: l.action,
        details: l.details ?? "",
        oldValue: l.oldValue,
        newValue: l.newValue,
      })),
      req.user.id
    );
    res.status(201).json(logs);
  })
);
