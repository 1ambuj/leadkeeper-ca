import { Router } from "express";
import { createUser, getUsers, type NewUser } from "./users.service";

export const usersRouter = Router();

usersRouter.get("/", async (_req, res) => {
  const users = await getUsers();
  res.json(users);
});

usersRouter.post("/", async (req, res) => {
  const user = await createUser(req.body as NewUser);
  res.status(201).json(user);
});
