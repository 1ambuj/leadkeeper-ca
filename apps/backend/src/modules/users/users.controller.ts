import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../middleware/asyncHandler";
import { AppError } from "../../lib/errors";
import { requireAdmin } from "../../middleware/requireAuth";
import { parseStrictBody } from "../../lib/requestSchemas";
import { createUser, getUsers, updateUser, type NewUser } from "./users.service";

export const usersRouter = Router();

const createUserSchema = z
  .object({
    name: z.string().min(1),
    shortName: z.string().min(1),
    email: z.string().email(),
    mobile: z.string().min(1),
    role: z.enum(["consultant", "admin"]),
    designation: z.string().min(1),
    active: z.boolean().optional(),
    avatarColor: z.string().min(1),
    backupUserId: z.string().uuid().nullable().optional(),
    onLeaveFrom: z.string().nullable().optional(),
    onLeaveTo: z.string().nullable().optional(),
  })
  .strict();

const patchUserSchema = z
  .object({
    name: z.string().min(1).optional(),
    shortName: z.string().min(1).optional(),
    email: z.string().email().optional(),
    mobile: z.string().min(1).optional(),
    role: z.enum(["consultant", "admin"]).optional(),
    designation: z.string().min(1).optional(),
    active: z.boolean().optional(),
    avatarColor: z.string().min(1).optional(),
    backupUserId: z.string().uuid().nullable().optional(),
    onLeaveFrom: z.string().nullable().optional(),
    onLeaveTo: z.string().nullable().optional(),
    notificationPreferences: z
      .object({
        emailDigest: z.boolean().optional(),
        emailReminders: z.boolean().optional(),
      })
      .optional(),
  })
  .strict();

usersRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    if (!req.user) {
      throw new AppError("Authentication required", 401);
    }
    const users = await getUsers(req.user.role);
    res.json(users);
  })
);

usersRouter.post(
  "/",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const body = parseStrictBody(createUserSchema, req.body, "Invalid user payload.");
    const user = await createUser(body as NewUser);
    res.status(201).json(user);
  })
);

usersRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const body = parseStrictBody(patchUserSchema, req.body, "Invalid user patch.");

    const isSelf = req.user.id === id;
    const isAdmin = req.user.role === "admin";
    if (!isSelf && !isAdmin) {
      throw new AppError("Forbidden", 403);
    }
    if (!isAdmin) {
      const allowed = new Set(["notificationPreferences"]);
      for (const key of Object.keys(body)) {
        if (!allowed.has(key)) {
          throw new AppError("Consultants can only update notification preferences.", 403);
        }
      }
    }

    const user = await updateUser(id, body);
    res.json(user);
  })
);
