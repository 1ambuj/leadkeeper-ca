import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../middleware/asyncHandler";
import { AppError } from "../../lib/errors";
import { parseStrictBody } from "../../lib/requestSchemas";
import { createNote, listNotes } from "./notes.service";

export const notesRouter = Router();

const createSchema = z
  .object({
    leadId: z.string().uuid(),
    content: z.string().min(1),
  })
  .strict();

notesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const leadId = typeof req.query.leadId === "string" ? req.query.leadId : undefined;
    const notes = await listNotes(
      { id: req.user.id, role: req.user.role },
      leadId
    );
    res.json(notes);
  })
);

notesRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const body = parseStrictBody(createSchema, req.body, "Invalid note payload.");
    const note = await createNote(body, {
      id: req.user.id,
      name: req.user.name,
      role: req.user.role,
    });
    res.status(201).json(note);
  })
);
