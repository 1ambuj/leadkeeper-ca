import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../middleware/asyncHandler";
import { AppError } from "../../lib/errors";
import { parseStrictBody } from "../../lib/requestSchemas";
import { addImportHistory, listImportHistory } from "./importHistory.service";

export const importHistoryRouter = Router();

const createSchema = z
  .object({
    fileName: z.string().min(1),
    fileHash: z.string().min(1),
    importedCount: z.number().int().nonnegative(),
    skippedCount: z.number().int().nonnegative(),
    errorCount: z.number().int().nonnegative(),
  })
  .strict();

importHistoryRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    res.json(
      await listImportHistory({ id: req.user.id, role: req.user.role })
    );
  })
);

importHistoryRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const body = parseStrictBody(createSchema, req.body, "Invalid import history payload.");
    const record = await addImportHistory({
      ...body,
      userId: req.user.id,
      userName: req.user.name,
    });
    res.status(201).json(record);
  })
);
