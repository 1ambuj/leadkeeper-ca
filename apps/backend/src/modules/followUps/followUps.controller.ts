import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../middleware/asyncHandler";
import { AppError } from "../../lib/errors";
import { assertActiveUserId } from "../../lib/activeUser";
import { resolveLeadEditAccess } from "../../lib/leadEditPermission";
import {
  assertNoForbiddenFollowUpPatchFields,
  completeFollowUpBodySchema,
  createFollowUpBodySchema,
  parseStrictBody,
  patchFollowUpBodySchema,
  reassignFollowUpBodySchema,
} from "../../lib/requestSchemas";
import {
  completeFollowUp,
  createFollowUp,
  getFollowUpById,
  getFollowUpRowById,
  getFollowUps,
  reassignFollowUp,
  rescheduleFollowUp,
  updateFollowUp,
} from "./followUps.service";

export const followUpsRouter = Router();

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value;
}

function viewerOf(req: { user?: { id: string; role: "admin" | "consultant" } }) {
  if (!req.user) throw new AppError("Authentication required", 401);
  return { id: req.user.id, role: req.user.role };
}

function sendDbError(res: { status: (code: number) => { json: (body: unknown) => void } }, error: unknown) {
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  if (code === "23505") {
    res.status(400).json({ error: "This lead already has a pending follow-up." });
    return;
  }
  if (code === "23503") {
    res.status(400).json({ error: "leadId or assignedToId is not a real record." });
    return;
  }
  if (code === "23514" || code === "23502" || code === "22P02") {
    res.status(400).json({ error: "Follow-up data does not match the table rules." });
    return;
  }
  res.status(500).json({ error: "Could not save the follow-up." });
}

const rescheduleBodySchema = z
  .object({
    dueDate: z.string().min(1),
    purpose: z.string().min(1).optional(),
    snoozeReason: z.string().nullable().optional(),
  })
  .strict();

async function requireEditOnFollowUpLead(
  followUpId: string,
  viewer: { id: string; role: "admin" | "consultant" },
  res: { status: (code: number) => { json: (body: unknown) => void } }
) {
  const followUp = await getFollowUpRowById(followUpId, viewer);
  if (!followUp) {
    res.status(404).json({ error: "Follow-up not found" });
    return null;
  }
  const access = await resolveLeadEditAccess(String(followUp.lead_id), viewer);
  if (access.status === "not_found") {
    res.status(404).json({ error: "Follow-up not found" });
    return null;
  }
  if (access.status === "forbidden") {
    res.status(403).json({ error: access.error });
    return null;
  }
  return followUp;
}

followUpsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const leadId = typeof req.query.leadId === "string" ? req.query.leadId : undefined;
    const followUps = await getFollowUps(
      {
        leadId,
        status: typeof req.query.status === "string" ? req.query.status : undefined,
        assignedToId: typeof req.query.assignedToId === "string" ? req.query.assignedToId : undefined,
        dueDate: typeof req.query.dueDate === "string" ? req.query.dueDate : undefined,
      },
      viewerOf(req)
    );
    if (followUps === null) {
      res.status(404).json({ error: "Lead not found" });
      return;
    }
    res.json(followUps);
  })
);

followUpsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const followUp = await getFollowUpById(paramId(req.params.id), viewerOf(req));
    if (!followUp) {
      res.status(404).json({ error: "Follow-up not found" });
      return;
    }
    res.json(followUp);
  })
);

followUpsRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    if (!req.user) {
      throw new AppError("Authentication required", 401);
    }
    const body = parseStrictBody(
      createFollowUpBodySchema,
      req.body,
      "Invalid follow-up create payload."
    );

    const access = await resolveLeadEditAccess(body.leadId, viewerOf(req));
    if (access.status === "not_found") {
      res.status(404).json({ error: "Lead not found" });
      return;
    }
    if (access.status === "forbidden") {
      res.status(403).json({ error: access.error });
      return;
    }

    await assertActiveUserId(body.assignedToId, "assignedToId");

    try {
      const followUp = await createFollowUp(body, req.user.id, viewerOf(req));
      if (!followUp) {
        res.status(404).json({ error: "Lead not found" });
        return;
      }
      res.status(201).json(followUp);
    } catch (error) {
      sendDbError(res, error);
    }
  })
);

followUpsRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const raw = (req.body ?? {}) as Record<string, unknown>;
    assertNoForbiddenFollowUpPatchFields(raw);
    const body = parseStrictBody(
      patchFollowUpBodySchema,
      raw,
      "Invalid follow-up update payload."
    );

    const viewer = viewerOf(req);
    const existing = await requireEditOnFollowUpLead(paramId(req.params.id), viewer, res);
    if (!existing) return;

    try {
      const followUp = await updateFollowUp(paramId(req.params.id), body, viewer);
      if (!followUp) {
        res.status(404).json({ error: "Follow-up not found" });
        return;
      }
      res.json(followUp);
    } catch (error) {
      sendDbError(res, error);
    }
  })
);

followUpsRouter.post(
  "/:id/reschedule",
  asyncHandler(async (req, res) => {
    const body = parseStrictBody(rescheduleBodySchema, req.body, "Invalid reschedule payload.");
    const viewer = viewerOf(req);
    const existing = await requireEditOnFollowUpLead(paramId(req.params.id), viewer, res);
    if (!existing) return;

    try {
      const followUp = await rescheduleFollowUp(paramId(req.params.id), body, viewer);
      if (!followUp) {
        res.status(404).json({ error: "Follow-up not found" });
        return;
      }
      res.json(followUp);
    } catch (error) {
      sendDbError(res, error);
    }
  })
);

followUpsRouter.post(
  "/:id/reassign",
  asyncHandler(async (req, res) => {
    const body = parseStrictBody(
      reassignFollowUpBodySchema,
      req.body,
      "Invalid reassign payload."
    );
    const viewer = viewerOf(req);
    const existing = await requireEditOnFollowUpLead(paramId(req.params.id), viewer, res);
    if (!existing) return;

    await assertActiveUserId(body.newAssigneeId, "newAssigneeId");

    try {
      const followUp = await reassignFollowUp(
        paramId(req.params.id),
        body.newAssigneeId,
        viewer
      );
      if (!followUp) {
        res.status(404).json({ error: "Follow-up not found" });
        return;
      }
      res.json(followUp);
    } catch (error) {
      sendDbError(res, error);
    }
  })
);

followUpsRouter.post(
  "/:id/complete",
  asyncHandler(async (req, res) => {
    if (!req.user) {
      throw new AppError("Authentication required", 401);
    }
    const body = parseStrictBody(
      completeFollowUpBodySchema,
      req.body,
      "Invalid complete payload."
    );

    const needsNext = body.outcome === "Spoke, interested" || body.outcome === "Asked to call later";
    if (needsNext && (!body.nextFollowUpDate || !body.nextFollowUpPurpose)) {
      res.status(400).json({
        error: "Next follow-up date and purpose are required for this outcome.",
        fields: {
          nextFollowUpDate: "Required for this outcome.",
          nextFollowUpPurpose: "Required for this outcome.",
        },
      });
      return;
    }

    const viewer = viewerOf(req);
    const existing = await requireEditOnFollowUpLead(paramId(req.params.id), viewer, res);
    if (!existing) return;

    if (body.nextFollowUpAssigneeId) {
      await assertActiveUserId(body.nextFollowUpAssigneeId, "nextFollowUpAssigneeId");
    }

    try {
      const result = await completeFollowUp(
        paramId(req.params.id),
        body,
        req.user.id,
        viewer
      );
      if (!result) {
        res.status(404).json({ error: "Follow-up not found" });
        return;
      }
      res.json(result);
    } catch (error) {
      sendDbError(res, error);
    }
  })
);
