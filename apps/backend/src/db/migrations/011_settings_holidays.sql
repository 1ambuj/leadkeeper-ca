-- Firm settings (AppSettings shape as JSONB) and holidays calendar.
CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO settings (id, data) VALUES (
    1,
    '{
      "staleLimits": { "Hot": 3, "Warm": 7, "Cold": 30 },
      "escalationDays": {
        "assigneeReminderDays": 1,
        "ownerEscalationDays": 3,
        "adminEscalationDays": 7
      },
      "workingDays": [1, 2, 3, 4, 5, 6],
      "holidays": [],
      "reminderTimes": {
        "morningDigestTime": "09:00",
        "defaultFollowUpTime": "11:00",
        "meetingReminderMinutes": 60,
        "quietHoursStart": "20:00",
        "quietHoursEnd": "08:00"
      },
      "leadSources": [],
      "closedReasons": [],
      "priorityProbabilities": { "Hot": 70, "Warm": 40, "Cold": 10 },
      "visibility": { "consultantsCanViewOtherLeads": true }
    }'::jsonb
)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS holidays (
    date DATE PRIMARY KEY,
    name TEXT NOT NULL
);

INSERT INTO holidays (date, name) VALUES
    ('2026-01-26', 'Republic Day'),
    ('2026-08-15', 'Independence Day'),
    ('2026-10-02', 'Mahatma Gandhi Jayanti'),
    ('2026-10-20', 'Dussehra / Vijayadashami'),
    ('2026-11-08', 'Diwali / Deepavali')
ON CONFLICT (date) DO NOTHING;
