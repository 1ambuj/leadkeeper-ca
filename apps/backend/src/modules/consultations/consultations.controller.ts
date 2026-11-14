import { Router } from "express";
import { asyncHandler } from "../../middleware/asyncHandler";
import { AppError } from "../../lib/errors";
import { resolveLeadEditAccess } from "../../lib/leadEditPermission";
import {
  createConsultationBodySchema,
  parseStrictBody,
} from "../../lib/requestSchemas";
import {
  createConsultation,
  getConsultationsByLeadId,
} from "./consultations.service";

export const consultationsRouter = Router({ mergeParams: true });

function sendDbError(res: { status: (code: number) => { json: (body: unknown) => void } }, error: unknown) {
  if (typeof error === "object" && error && "statusCode" in error) {
    const statusCode = Number(error.statusCode);
    const message = "message" in error ? String(error.message) : "Could not save the consultation.";
    res.status(statusCode).json({ error: message });
    return;
  }
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  if (code === "23503") {
    res.status(400).json({ error: "That lead or user does not exist." });
    return;
  }
  if (code === "23514" || code === "23502" || code === "22P02") {
    res.status(400).json({ error: "Consultation data does not match the table rules." });
    return;
  }
  res.status(500).json({ error: "Could not save the consultation." });
}

function leadIdOf(params: object): string {
  const leadId = "leadId" in params ? params.leadId : "";
  return typeof leadId === "string" ? leadId : "";
}

function viewerOf(req: { user?: { id: string; role: "admin" | "consultant" } }) {
  if (!req.user) throw new AppError("Authentication required", 401);
  return { id: req.user.id, role: req.user.role };
}

consultationsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const consultations = await getConsultationsByLeadId(leadIdOf(req.params), viewerOf(req));
    if (consultations === null) {
      res.status(404).json({ error: "Lead not found" });
      return;
    }
    res.json(consultations);
  })
);

consultationsRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    if (!req.user) {
      throw new AppError("Authentication required", 401);
    }
    const body = parseStrictBody(
      createConsultationBodySchema,
      req.body,
      "Invalid consultation create payload."
    );

    const leadId = leadIdOf(req.params);
    const access = await resolveLeadEditAccess(leadId, viewerOf(req));
    if (access.status === "not_found") {
      res.status(404).json({ error: "Lead not found" });
      return;
    }
    if (access.status === "forbidden") {
      res.status(403).json({ error: access.error });
      return;
    }

    try {
      const consultation = await createConsultation(
        leadId,
        body,
        { id: req.user.id, name: req.user.name },
        viewerOf(req)
      );
      if (!consultation) {
        res.status(404).json({ error: "Lead not found" });
        return;
      }
      res.status(201).json(consultation);
    } catch (error) {
      sendDbError(res, error);
    }
  })
);
