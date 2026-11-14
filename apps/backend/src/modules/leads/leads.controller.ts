import { Router } from "express";
import { asyncHandler } from "../../middleware/asyncHandler";
import { AppError } from "../../lib/errors";
import { resolveLeadCreateOwnerId } from "../../lib/activeUser";
import { resolveLeadEditAccess } from "../../lib/leadEditPermission";
import {
  assertLeadContactFields,
  assertNoProtectedLeadPatchFields,
  createLeadBodySchema,
  parseStrictBody,
  patchLeadBodySchema,
} from "../../lib/requestSchemas";
import {
  createLead,
  getLeadById,
  getLeads,
  updateLead,
  type CreateLeadInput,
} from "./leads.service";

export const leadsRouter = Router();

function sendDbError(res: { status: (code: number) => { json: (body: unknown) => void } }, error: unknown) {
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  if (code === "23503") {
    res.status(400).json({ error: "ownerId is not a real user." });
    return;
  }
  if (code === "23514" || code === "23502") {
    res.status(400).json({ error: "Lead data does not match the table rules." });
    return;
  }
  res.status(500).json({ error: "Could not save the lead." });
}

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value;
}

function viewerOf(req: { user?: { id: string; role: "admin" | "consultant" } }) {
  if (!req.user) throw new AppError("Authentication required", 401);
  return { id: req.user.id, role: req.user.role };
}

leadsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const leads = await getLeads(viewerOf(req));
    res.json(leads);
  })
);

leadsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const lead = await getLeadById(paramId(req.params.id), viewerOf(req));
    if (!lead) {
      res.status(404).json({ error: "Lead not found" });
      return;
    }
    res.json(lead);
  })
);

leadsRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    if (!req.user) {
      throw new AppError("Authentication required", 401);
    }
    const body = parseStrictBody(
      createLeadBodySchema,
      req.body,
      "Invalid lead create payload."
    );
    assertLeadContactFields(body);

    const ownerId = await resolveLeadCreateOwnerId(
      { id: req.user.id, role: req.user.role },
      body.ownerId
    );

    const mobileClean = body.mobile.trim().replace(/\D/g, "").slice(-10);
    const payload: CreateLeadInput = {
      ...body,
      ownerId,
      mobile: mobileClean,
      pan: body.pan?.trim() ? body.pan.trim().toUpperCase() : body.pan ?? null,
      email: body.email.trim(),
    };

    try {
      const lead = await createLead(payload, req.user.id);
      res.status(201).json(lead);
    } catch (error) {
      sendDbError(res, error);
    }
  })
);

leadsRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const raw = (req.body ?? {}) as Record<string, unknown>;
    assertNoProtectedLeadPatchFields(raw);
    const body = parseStrictBody(
      patchLeadBodySchema,
      raw,
      "Invalid lead update payload."
    );
    assertLeadContactFields(body);

    const access = await resolveLeadEditAccess(paramId(req.params.id), viewerOf(req));
    if (access.status === "not_found") {
      res.status(404).json({ error: "Lead not found" });
      return;
    }
    if (access.status === "forbidden") {
      res.status(403).json({ error: access.error });
      return;
    }

    const patch = {
      ...body,
      ...(body.mobile !== undefined
        ? { mobile: body.mobile.trim().replace(/\D/g, "").slice(-10) }
        : {}),
      ...(body.pan !== undefined
        ? { pan: body.pan?.trim() ? body.pan.trim().toUpperCase() : body.pan }
        : {}),
      ...(body.email !== undefined ? { email: body.email.trim() } : {}),
    };

    try {
      const lead = await updateLead(paramId(req.params.id), patch);
      if (!lead) {
        res.status(404).json({ error: "Lead not found" });
        return;
      }
      res.json(lead);
    } catch (error) {
      sendDbError(res, error);
    }
  })
);
