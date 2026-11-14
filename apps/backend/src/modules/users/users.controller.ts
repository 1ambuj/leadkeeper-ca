import { Router } from "express";
import { asyncHandler } from "../../middleware/asyncHandler";
import { AppError } from "../../lib/errors";
import { requireAdmin } from "../../middleware/requireAuth";
import { createUser, getUsers, type NewUser } from "./users.service";

export const usersRouter = Router();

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
    const user = await createUser(req.body as NewUser);
    res.status(201).json(user);
  })
);
