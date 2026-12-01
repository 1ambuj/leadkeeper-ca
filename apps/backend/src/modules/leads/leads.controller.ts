import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../middleware/asyncHandler";
import { AppError } from "../../lib/errors";
import { requireAdmin } from "../../middleware/requireAuth";
import { resolveLeadCreateOwnerId } from "../../lib/activeUser";
import { resolveLeadEditAccess } from "../../lib/leadEditPermission";
import {
  assertLeadContactFields,
  assertLeadPipelineFields,
  assertNoProtectedLeadPatchFields,
  createLeadBodySchema,
  parseStrictBody,
  patchLeadBodySchema,
} from "../../lib/requestSchemas";
import {
  archiveLead,
  changeLeadOwners,
  closeLead,
  createLead,
  getLeadById,
  getLeads,
  reopenLead,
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

const closeBodySchema = z
  .object({
    reason: z.enum(["Price", "Went elsewhere", "No need", "No response", "Other"]),
    note: z.string().nullable().optional(),
  })
  .strict();

const archiveBodySchema = z
  .object({
    archiveRevisitDate: z.string().min(1),
    archiveReason: z.string().min(1),
  })
  .strict();

const reopenBodySchema = z
  .object({
    reason: z.string().min(1),
    followUpDate: z.string().min(1),
    followUpPurpose: z.string().min(1),
  })
  .strict();

const ownerBodySchema = z
  .object({
    newOwnerId: z.string().uuid(),
    reason: z.string().min(1),
    movePendingFollowUps: z.boolean().optional(),
  })
  .strict();

const bulkOwnerBodySchema = z
  .object({
    leadIds: z.array(z.string().uuid()).min(1),
    newOwnerId: z.string().uuid(),
    reason: z.string().min(1),
    movePendingFollowUps: z.boolean().optional(),
  })
  .strict();

leadsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const leads = await getLeads(viewerOf(req));
    res.json(leads);
  })
);

leadsRouter.post(
  "/bulk-owner",
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const body = parseStrictBody(bulkOwnerBodySchema, req.body, "Invalid bulk owner payload.");
    try {
      const result = await changeLeadOwners({
        actor: { id: req.user.id, role: req.user.role, name: req.user.name },
        leadIds: body.leadIds,
        newOwnerId: body.newOwnerId,
        reason: body.reason,
        movePendingFollowUps: body.movePendingFollowUps ?? false,
      });
      res.json(result);
    } catch (error) {
      if (error instanceof AppError) throw error;
      sendDbError(res, error);
    }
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
    const today = new Date().toISOString().slice(0, 10);
    assertLeadPipelineFields({
      estimatedFeePaise: body.estimatedFeePaise,
      expectedCloseDate: body.expectedCloseDate,
      statutoryDeadline: body.statutoryDeadline,
      createdDate: today,
      today,
      isCreate: true,
    });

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
      email: (body.email ?? '').trim(),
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

    const existing = await getLeadById(paramId(req.params.id), viewerOf(req));
    assertLeadPipelineFields({
      estimatedFeePaise: body.estimatedFeePaise,
      expectedCloseDate: body.expectedCloseDate,
      statutoryDeadline: body.statutoryDeadline,
      createdDate: existing?.createdAt?.slice(0, 10),
      today: new Date().toISOString().slice(0, 10),
      isCreate: false,
    });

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

leadsRouter.post(
  "/:id/close",
  asyncHandler(async (req, res) => {
    const body = parseStrictBody(closeBodySchema, req.body, "Invalid close payload.");
    const access = await resolveLeadEditAccess(paramId(req.params.id), viewerOf(req));
    if (access.status === "not_found") {
      res.status(404).json({ error: "Lead not found" });
      return;
    }
    if (access.status === "forbidden") {
      res.status(403).json({ error: access.error });
      return;
    }
    const lead = await closeLead(paramId(req.params.id), body, viewerOf(req));
    res.json(lead);
  })
);

leadsRouter.post(
  "/:id/archive",
  asyncHandler(async (req, res) => {
    const body = parseStrictBody(archiveBodySchema, req.body, "Invalid archive payload.");
    const access = await resolveLeadEditAccess(paramId(req.params.id), viewerOf(req));
    if (access.status === "not_found") {
      res.status(404).json({ error: "Lead not found" });
      return;
    }
    if (access.status === "forbidden") {
      res.status(403).json({ error: access.error });
      return;
    }
    const lead = await archiveLead(paramId(req.params.id), body, viewerOf(req));
    res.json(lead);
  })
);

leadsRouter.post(
  "/:id/reopen",
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const body = parseStrictBody(reopenBodySchema, req.body, "Invalid reopen payload.");
    const access = await resolveLeadEditAccess(paramId(req.params.id), viewerOf(req));
    if (access.status === "not_found") {
      res.status(404).json({ error: "Lead not found" });
      return;
    }
    if (access.status === "forbidden") {
      res.status(403).json({ error: access.error });
      return;
    }
    try {
      const result = await reopenLead(
        paramId(req.params.id),
        body,
        req.user.id,
        viewerOf(req)
      );
      res.json(result);
    } catch (error) {
      if (error instanceof AppError) throw error;
      sendDbError(res, error);
    }
  })
);

leadsRouter.post(
  "/:id/owner",
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const body = parseStrictBody(ownerBodySchema, req.body, "Invalid owner payload.");
    try {
      const result = await changeLeadOwners({
        actor: { id: req.user.id, role: req.user.role, name: req.user.name },
        leadIds: [paramId(req.params.id)],
        newOwnerId: body.newOwnerId,
        reason: body.reason,
        movePendingFollowUps: body.movePendingFollowUps ?? false,
      });
      res.json({
        lead: result.leads[0] ?? null,
        followUps: result.followUps,
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      sendDbError(res, error);
    }
  })
);
