import { Router } from "express";
import {
  completeFollowUp,
  createFollowUp,
  getFollowUpById,
  getFollowUps,
  reassignFollowUp,
  updateFollowUp,
  type CompleteFollowUpInput,
  type FollowUpOutcome,
  type NewFollowUp,
} from "./followUps.service";

export const followUpsRouter = Router();

const requiredFields: (keyof NewFollowUp)[] = [
  "leadId",
  "dueDate",
  "type",
  "purpose",
  "assignedToId",
  "createdById",
];

const outcomes = new Set<FollowUpOutcome>([
  "Spoke, interested",
  "Asked to call later",
  "No answer",
  "Wants a proposal",
  "Not interested",
  "Not now",
]);

function missingFields(body: Partial<NewFollowUp>) {
  return requiredFields.filter((field) => {
    const value = body[field];
    return value === undefined || value === null || value === "";
  });
}

function sendDbError(res: { status: (code: number) => { json: (body: unknown) => void } }, error: unknown) {
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  if (code === "23505") {
    res.status(400).json({ error: "This lead already has a pending follow-up." });
    return;
  }
  if (code === "23503") {
    res.status(400).json({ error: "leadId, assignedToId, or createdById is not a real record." });
    return;
  }
  if (code === "23514" || code === "23502" || code === "22P02") {
    res.status(400).json({ error: "Follow-up data does not match the table rules." });
    return;
  }
  res.status(500).json({ error: "Could not save the follow-up." });
}

followUpsRouter.get("/", async (req, res) => {
  const followUps = await getFollowUps({
    leadId: typeof req.query.leadId === "string" ? req.query.leadId : undefined,
    status: typeof req.query.status === "string" ? req.query.status : undefined,
    assignedToId: typeof req.query.assignedToId === "string" ? req.query.assignedToId : undefined,
    dueDate: typeof req.query.dueDate === "string" ? req.query.dueDate : undefined,
  });
  res.json(followUps);
});

followUpsRouter.get("/:id", async (req, res) => {
  const followUp = await getFollowUpById(req.params.id);
  if (!followUp) {
    res.status(404).json({ error: "Follow-up not found" });
    return;
  }
  res.json(followUp);
});

followUpsRouter.post("/", async (req, res) => {
  const body = req.body as Partial<NewFollowUp>;
  const missing = missingFields(body);
  if (missing.length > 0) {
    res.status(400).json({ error: `Missing fields: ${missing.join(", ")}` });
    return;
  }

  try {
    const followUp = await createFollowUp(body as NewFollowUp);
    res.status(201).json(followUp);
  } catch (error) {
    sendDbError(res, error);
  }
});

followUpsRouter.patch("/:id", async (req, res) => {
  try {
    const followUp = await updateFollowUp(req.params.id, req.body);
    if (!followUp) {
      res.status(404).json({ error: "Follow-up not found" });
      return;
    }
    res.json(followUp);
  } catch (error) {
    sendDbError(res, error);
  }
});

followUpsRouter.post("/:id/reassign", async (req, res) => {
  const newAssigneeId = req.body?.newAssigneeId;
  if (!newAssigneeId) {
    res.status(400).json({ error: "Missing fields: newAssigneeId" });
    return;
  }

  try {
    const followUp = await reassignFollowUp(req.params.id, newAssigneeId);
    if (!followUp) {
      res.status(404).json({ error: "Follow-up not found" });
      return;
    }
    res.json(followUp);
  } catch (error) {
    sendDbError(res, error);
  }
});

followUpsRouter.post("/:id/complete", async (req, res) => {
  const body = req.body as Partial<CompleteFollowUpInput>;
  if (!body.outcome || !outcomes.has(body.outcome)) {
    res.status(400).json({ error: "Outcome is required." });
    return;
  }

  const needsNext = body.outcome === "Spoke, interested" || body.outcome === "Asked to call later";
  if (needsNext && (!body.nextFollowUpDate || !body.nextFollowUpPurpose)) {
    res.status(400).json({ error: "Next follow-up date and purpose are required for this outcome." });
    return;
  }

  try {
    const result = await completeFollowUp(req.params.id, body as CompleteFollowUpInput);
    if (!result) {
      res.status(404).json({ error: "Follow-up not found" });
      return;
    }
    res.json(result);
  } catch (error) {
    sendDbError(res, error);
  }
});
