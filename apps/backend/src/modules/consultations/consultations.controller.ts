import { Router } from "express";
import { createConsultation, getConsultationsByLeadId, type ConsultationMode, type NewConsultation } from "./consultations.service";

export const consultationsRouter = Router({ mergeParams: true });

const modes = new Set<ConsultationMode>(["Call", "Meeting", "Video"]);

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

consultationsRouter.get("/", async (req, res) => {
  const consultations = await getConsultationsByLeadId(leadIdOf(req.params));
  res.json(consultations);
});

consultationsRouter.post("/", async (req, res) => {
  const body = req.body as Partial<NewConsultation>;
  const missing = ["conductedById", "mode", "nextFollowUpDate", "nextFollowUpPurpose"].filter((field) => {
    const value = body[field as keyof NewConsultation];
    return value === undefined || value === null || value === "";
  });
  if (missing.length > 0) {
    res.status(400).json({ error: `Missing fields: ${missing.join(", ")}` });
    return;
  }
  if (!modes.has(body.mode as ConsultationMode)) {
    res.status(400).json({ error: "mode must be Call, Meeting, or Video." });
    return;
  }

  try {
    const consultation = await createConsultation(leadIdOf(req.params), body as NewConsultation);
    if (!consultation) {
      res.status(404).json({ error: "Lead not found" });
      return;
    }
    res.status(201).json(consultation);
  } catch (error) {
    sendDbError(res, error);
  }
});
