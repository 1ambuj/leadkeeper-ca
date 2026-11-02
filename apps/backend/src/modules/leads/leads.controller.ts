import { Router } from "express";
import { createLead, getLeadById, getLeads, updateLead, type NewLead } from "./leads.service";

export const leadsRouter = Router();

const requiredFields: (keyof NewLead)[] = [
  "companyName",
  "contactPerson",
  "mobile",
  "email",
  "city",
  "source",
  "services",
  "priority",
  "ownerId",
  "createdById",
];

function missingFields(body: Partial<NewLead>) {
  return requiredFields.filter((field) => {
    const value = body[field];
    if (Array.isArray(value)) return value.length === 0;
    return value === undefined || value === null || value === "";
  });
}

function sendDbError(res: { status: (code: number) => { json: (body: unknown) => void } }, error: unknown) {
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  if (code === "23503") {
    res.status(400).json({ error: "ownerId or createdById is not a real user." });
    return;
  }
  if (code === "23514" || code === "23502") {
    res.status(400).json({ error: "Lead data does not match the table rules." });
    return;
  }
  res.status(500).json({ error: "Could not save the lead." });
}

leadsRouter.get("/", async (_req, res) => {
  const leads = await getLeads();
  res.json(leads);
});

leadsRouter.get("/:id", async (req, res) => {
  const lead = await getLeadById(req.params.id);
  if (!lead) {
    res.status(404).json({ error: "Lead not found" });
    return;
  }
  res.json(lead);
});

leadsRouter.post("/", async (req, res) => {
  const body = req.body as Partial<NewLead>;
  const missing = missingFields(body);
  if (missing.length > 0) {
    res.status(400).json({ error: `Missing fields: ${missing.join(", ")}` });
    return;
  }

  try {
    const lead = await createLead(body as NewLead);
    res.status(201).json(lead);
  } catch (error) {
    sendDbError(res, error);
  }
});

leadsRouter.patch("/:id", async (req, res) => {
  try {
    const lead = await updateLead(req.params.id, req.body as Partial<NewLead>);
    if (!lead) {
      res.status(404).json({ error: "Lead not found" });
      return;
    }
    res.json(lead);
  } catch (error) {
    sendDbError(res, error);
  }
});
