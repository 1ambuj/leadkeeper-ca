/**
 * Firm lead visibility (server).
 *
 * Admin: every lead.
 * Consultant: (a) leads they own, OR (b) leads with a Pending follow-up assigned to them.
 * Ignores consultantsCanViewOtherLeads — that setting must not widen server access.
 *
 * Leave-cover exception is not implemented yet: when the firm confirms it,
 * change only this function (do not copy the rule into each query).
 */
export type VisibilityActor = {
  id: string;
  role: 'admin' | 'consultant';
};

export type SqlCondition = {
  /** Boolean SQL fragment (no leading AND/WHERE). Use TRUE for admin. */
  sql: string;
  /** Bind values for placeholders in `sql` (usually the actor id once). */
  params: unknown[];
};

/**
 * SQL condition that a lead row (`leadAlias`) is visible to `user`.
 * `paramStart` is the next `$n` index in the surrounding query.
 */
export function visibleLeadsCondition(
  user: VisibilityActor,
  leadAlias = 'leads',
  paramStart = 1
): SqlCondition {
  if (user.role === 'admin') {
    return { sql: 'TRUE', params: [] };
  }

  const p = `$${paramStart}`;
  return {
    sql: `(
      ${leadAlias}.owner_id = ${p}
      OR EXISTS (
        SELECT 1
        FROM follow_ups _vis_fu
        WHERE _vis_fu.lead_id = ${leadAlias}.id
          AND _vis_fu.assigned_to_id = ${p}
          AND _vis_fu.status = 'Pending'
      )
    )`,
    params: [user.id],
  };
}
