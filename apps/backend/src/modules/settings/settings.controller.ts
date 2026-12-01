import { Router } from "express";
import { asyncHandler } from "../../middleware/asyncHandler";
import { AppError } from "../../lib/errors";
import { requireAdmin } from "../../middleware/requireAuth";
import { getSettings, updateSettings } from "./settings.service";

export const settingsRouter = Router();

settingsRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    res.json(await getSettings());
  })
);

settingsRouter.patch(
  "/",
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const updated = await updateSettings(req.body ?? {});
    res.json(updated);
  })
);
