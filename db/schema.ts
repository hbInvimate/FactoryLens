import { sql } from "drizzle-orm";
import { boolean, check, doublePrecision, foreignKey, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/** One first-off check. Summary columns are rebuilt from the action journal on every save. */
export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    startedAt: ts("started_at").notNull(),
    endedAt: ts("ended_at"),
    status: text("status").notNull(),
    part: text("part").notNull(),
    sop: text("sop").notNull(),
    /** "Cell and fixture" as typed when the session started. Kept as is. */
    fixture: text("fixture").notNull(),
    /** The station picked from the list. Older sessions: backfilled from fixture. */
    station: text("station"),
    operatorLabel: text("operator_label").notNull(),
    /** Percent, steps correct first time / 12. Null until complete, and for a held part. */
    conformance: integer("conformance"),
    correctFirstTime: integer("correct_first_time").notNull().default(0),
    currentStep: integer("current_step").notNull().default(1),
    stepsDone: integer("steps_done").notNull().default(0),
    checkPoints: integer("check_points").notNull().default(0),
    deviations: integer("deviations").notNull().default(0),
    discrepancies: integer("discrepancies").notNull().default(0),
    /** Check time: start to step 12 done, without paused time. Null unless complete. */
    activeSeconds: integer("active_seconds"),
    /** Duration for lists: the check time when complete, else active time to leaving or the last action. Null before any. */
    durationSeconds: integer("duration_seconds"),
    /** Fake sessions from `npm run db:seed-sample`. Removed by `npm run db:clear-sample`. */
    isSample: boolean("is_sample").default(false),
    /** The signed-in person who started it (users.id). Null for sessions from before sign-in and for sample data. */
    userId: text("user_id"),
    /** The SOP revision the check ran on (sop_revisions.id). Null for older sessions: they count as revision A. */
    sopRevisionId: text("sop_revision_id"),
    updatedAt: ts("updated_at").notNull(),
  },
  (t) => [
    index("sessions_started_idx").on(t.startedAt),
    index("sessions_station_idx").on(t.station, t.startedAt),
    index("sessions_user_idx").on(t.userId, t.startedAt),
    index("sessions_sop_revision_idx").on(t.sopRevisionId),
  ],
);

/** Stations: a cell and fixture where first-off checks are run. */
export const stations = pgTable("stations", {
  name: text("name").primaryKey(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

/** Append-only log of what the Quality Technician did. The source of truth. */
export const sessionActions = pgTable(
  "session_actions",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    at: ts("at").notNull(),
    type: text("type").notNull(),
    payload: jsonb("payload").notNull(),
    receivedAt: ts("received_at").notNull().defaultNow(),
  },
  (t) => [index("session_actions_session_idx").on(t.sessionId, t.seq)],
);

/** Step events: done, wrong order, skipped, fixed, cannot do. */
export const stepEvents = pgTable(
  "step_events",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
    step: integer("step").notNull(),
    kind: text("kind").notNull(),
    attempt: integer("attempt").notNull(),
    detail: text("detail").notNull().default(""),
    /** Feature IDs: missed points of a skipped step, or [tapped, expected] for a wrong order. */
    points: jsonb("points").$type<string[]>(),
    at: ts("at").notNull(),
  },
  (t) => [index("step_events_session_idx").on(t.sessionId, t.at)],
);

/** Feature IDs confirmed by tap. Never a measured value. */
export const pointConfirmations = pgTable(
  "point_confirmations",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
    step: integer("step").notNull(),
    pointId: text("point_id").notNull(),
    confirmedAt: ts("confirmed_at").notNull(),
    sequence: integer("sequence").notNull(),
  },
  (t) => [index("point_confirmations_session_idx").on(t.sessionId, t.step)],
);

/** Something wrong with the part, fixture, gauge or setup, lodged by the Quality Technician. */
export const discrepancies = pgTable(
  "discrepancies",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
    step: integer("step").notNull(),
    issueLabel: text("issue_label").notNull(),
    kind: text("kind").notNull(),
    whoToCall: jsonb("who_to_call").$type<string[]>().notNull(),
    effect: text("effect").notNull(),
    status: text("status").notNull(),
    loggedAt: ts("logged_at").notNull(),
    whatWasDone: text("what_was_done").notNull().default(""),
    clearedBy: text("cleared_by"),
    clearReason: text("clear_reason"),
    closedAt: ts("closed_at"),
    /** From docs/dashboard/issue_categories.json. */
    category: text("category"),
    /** The hold decision, recorded by the Quality Technician, made by others. Null for older rows. */
    decisionOutcome: text("decision_outcome"),
    decidedBy: text("decided_by"),
    decisionReason: text("decision_reason"),
    decidedAt: ts("decided_at"),
  },
  (t) => [index("discrepancies_session_idx").on(t.sessionId)],
);

// ---------- Sign-in (Better Auth). New tables only; "sessions" above stays the first-off check. ----------

/**
 * People who can sign in. Created with `npm run user:create`; there is no public sign-up.
 * role: technician (Quality Technician), engineer (Quality Engineer, the dashboard) or admin.
 */
export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("quality_technician"),
  /** `npm run user:disable`: cannot sign in, and their sessions are ended. */
  disabled: boolean("disabled").notNull().default(false),
  /** The "Show demo data" switch: maintenance lists, badges and counts include rows marked demo (is_sample). */
  showDemo: boolean("show_demo").notNull().default(false),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/** Signed-in browsers. Length depends on the role (lib/auth/roles.ts). */
export const authSessions = pgTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("auth_sessions_user_idx").on(t.userId)],
);

/** The password hash (argon2id) lives here, provider "credential". */
export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: ts("access_token_expires_at"),
    refreshTokenExpiresAt: ts("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("auth_accounts_user_idx").on(t.userId)],
);

/** Required by Better Auth. Unused while there are no emailed links. */
export const authVerifications = pgTable("auth_verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: ts("expires_at").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/** Failed sign-ins, for the limit of 5 per 15 minutes per account and address. The address is stored hashed. */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    addressHash: text("address_hash").notNull(),
    at: ts("at").notNull().defaultNow(),
  },
  (t) => [index("login_attempts_key_idx").on(t.email, t.addressHash, t.at)],
);

/** Marks, photos, handoff sheet, handed over, waiting time and outcome for a lodged discrepancy. */
export const handoffItems = pgTable(
  "handoff_items",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
    discrepancyId: text("discrepancy_id").notNull().references(() => discrepancies.id, { onDelete: "cascade" }),
    marks: boolean("marks").notNull().default(false),
    photos: integer("photos").notNull().default(0),
    sheet: boolean("sheet").notNull().default(false),
    handedOverAt: ts("handed_over_at"),
    waitingSeconds: integer("waiting_seconds").notNull().default(0),
    outcome: text("outcome"),
    clearedBy: text("cleared_by"),
    reason: text("reason"),
  },
  (t) => [index("handoff_items_session_idx").on(t.sessionId)],
);

// ---------- SOP management (docs/sop-management). New tables only. ----------

/**
 * A numbered version of the SOP: A, B, C. Exactly one is Active per scope. Revision A is copied once
 * from lib/sop.ts (drizzle/0006_sop_revisions.sql) and never edited. Nothing is ever deleted.
 */
export const sopRevisions = pgTable(
  "sop_revisions",
  {
    id: text("id").primaryKey(),
    label: text("label").notNull(),
    /** draft, active or retired. */
    status: text("status").notNull(),
    scope: text("scope").notNull(),
    createdBy: text("created_by"),
    createdAt: ts("created_at").notNull().defaultNow(),
    activatedBy: text("activated_by"),
    activatedAt: ts("activated_at"),
    effectiveFrom: ts("effective_from"),
    approvedBy: text("approved_by"),
    approvedAt: ts("approved_at"),
    changeReason: text("change_reason"),
    /** One-click flow: whose checks the draft was built from (the Quality Technician label) and which sessions. */
    sourceLabel: text("source_label"),
    sourceSessionIds: jsonb("source_session_ids").$type<string[]>(),
    /** Last change to a draft: a `Check again` older than this is stale. */
    updatedAt: ts("updated_at"),
  },
  (t) => [
    uniqueIndex("sop_revisions_scope_label_idx").on(t.scope, t.label),
    uniqueIndex("sop_revisions_one_active_idx").on(t.scope).where(sql`status = 'active'`),
  ],
);

/**
 * The text and target CT of each of the 12 steps in a revision. Only these fields may change; the step
 * names, order and check points stay in lib/sop.ts.
 */
export const sopStepRevisions = pgTable(
  "sop_step_revisions",
  {
    revisionId: text("revision_id").notNull().references(() => sopRevisions.id),
    step: integer("step").notNull(),
    todo: text("todo").notNull(),
    correct: text("correct").notNull(),
    mistake: text("mistake").notNull(),
    rule: text("rule").notNull(),
    spoken: text("spoken").notNull(),
    referenceNote: text("reference_note"),
    /** Target CT for the step in seconds. Null: not set (revision A, "[set by plant]"). */
    targetCtSeconds: integer("target_ct_seconds"),
  },
  (t) => [primaryKey({ columns: [t.revisionId, t.step] })],
);

/** The Quality Engineer's CT decision for a step in a revision, with its evidence. */
export const sopChangeRecords = pgTable(
  "sop_change_records",
  {
    id: text("id").primaryKey(),
    revisionId: text("revision_id").notNull().references(() => sopRevisions.id),
    step: integer("step").notNull(),
    previousCtSeconds: integer("previous_ct_seconds"),
    newCtSeconds: integer("new_ct_seconds"),
    reason: text("reason").notNull(),
    decidedBy: text("decided_by").notNull(),
    decidedAt: ts("decided_at").notNull(),
    evidenceSessionIds: jsonb("evidence_session_ids").$type<string[]>().notNull(),
    evidenceOverrideReason: text("evidence_override_reason"),
  },
  (t) => [index("sop_change_records_revision_idx").on(t.revisionId)],
);

/** Append-only: who did what to which revision, when and why. Never updated or deleted. */
export const sopAudit = pgTable(
  "sop_audit",
  {
    id: text("id").primaryKey(),
    at: ts("at").notNull().defaultNow(),
    actorId: text("actor_id"),
    actorName: text("actor_name").notNull(),
    action: text("action").notNull(),
    revisionId: text("revision_id"),
    step: integer("step"),
    reason: text("reason"),
    detail: jsonb("detail").$type<Record<string, unknown>>(),
  },
  (t) => [index("sop_audit_revision_idx").on(t.revisionId, t.at)],
);

/** A Quality Technician pressed "I have read this" for a revision. */
export const sopAcknowledgements = pgTable(
  "sop_acknowledgements",
  {
    userId: text("user_id").notNull(),
    revisionId: text("revision_id").notNull().references(() => sopRevisions.id),
    at: ts("at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.revisionId] })],
);

/**
 * One-click flow: a change the app proposes for one step of a draft, from a candidate's checks. Nothing is
 * applied to the draft until the Quality Engineer accepts or edits it. Rejected suggestions change nothing.
 */
export const sopSuggestions = pgTable(
  "sop_suggestions",
  {
    id: text("id").primaryKey(),
    revisionId: text("revision_id").notNull().references(() => sopRevisions.id),
    step: integer("step").notNull(),
    /** time (target CT, seconds as text) or order (the "What to do" text). */
    type: text("type").notNull(),
    oldValue: text("old_value"),
    /** What the app proposed. Never changed. */
    proposedValue: text("proposed_value").notNull(),
    /** What applies if accepted: the proposal, or the Quality Engineer's edit. */
    newValue: text("new_value").notNull(),
    why: text("why").notNull(),
    /** The numbers behind the why. */
    detail: jsonb("detail").$type<Record<string, unknown>>(),
    /** "Check it is realistic", when set. */
    warning: text("warning"),
    sourceSessionIds: jsonb("source_session_ids").$type<string[]>().notNull(),
    /** proposed, accepted, edited or rejected. */
    status: text("status").notNull(),
    decidedBy: text("decided_by"),
    decidedAt: ts("decided_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("sop_suggestions_revision_idx").on(t.revisionId, t.step)],
);

/** "Check again": the draft tested against the other completed real checks. Kept, never overwritten. */
export const sopValidations = pgTable(
  "sop_validations",
  {
    id: text("id").primaryKey(),
    revisionId: text("revision_id").notNull().references(() => sopRevisions.id),
    runAt: ts("run_at").notNull().defaultNow(),
    runBy: text("run_by"),
    settings: jsonb("settings").$type<Record<string, unknown>>().notNull(),
    results: jsonb("results").$type<Record<string, unknown>>().notNull(),
  },
  (t) => [index("sop_validations_revision_idx").on(t.revisionId, t.runAt)],
);

/** Where each step is in a recorded check, so real video can be attached later. Seconds from the check's start. */
export const sopClipRefs = pgTable(
  "sop_clip_refs",
  {
    id: text("id").primaryKey(),
    revisionId: text("revision_id").notNull().references(() => sopRevisions.id),
    sessionId: text("session_id").notNull(),
    step: integer("step").notNull(),
    startSecond: integer("start_second").notNull(),
    endSecond: integer("end_second").notNull(),
  },
  (t) => [index("sop_clip_refs_revision_idx").on(t.revisionId, t.step)],
);

/**
 * Values the Quality Technician spoke or typed for a check point at steps 7 to 10. Recorded, never judged:
 * no tolerance, no pass or fail. "Voice-entered, not a validated record": the tablet stays the validated record.
 * One row per measure action (the id); a correction is a new row and the old one stays. No audio is kept.
 */
export const measurements = pgTable(
  "measurements",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
    step: integer("step").notNull(),
    pointId: text("point_id").notNull(),
    value: doublePrecision("value"),
    unit: text("unit").notNull(),
    /** voice or typed. */
    source: text("source").notNull(),
    /** What the speech recognition heard (or what was typed). */
    textHeard: text("text_heard").notNull().default(""),
    confidence: real("confidence"),
    /** recorded, missing or unclear. */
    status: text("status").notNull(),
    recordedAt: ts("recorded_at").notNull(),
  },
  (t) => [index("measurements_session_idx").on(t.sessionId, t.step), index("measurements_recorded_idx").on(t.recordedAt)],
);

/**
 * A task: one first-off check to do, made with "New Task" on /tasks. Its status is never stored: it follows
 * the linked check (none: Not started; running: In progress; finished: Completed; ended without a check: Closed).
 */
export const tasks = pgTable(
  "tasks",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    part: text("part").notNull(),
    station: text("station").notNull(),
    /** high, medium or low. */
    priority: text("priority").notNull(),
    /** users.id of the Quality Technician who does it. */
    assignedTo: text("assigned_to").notNull(),
    assignedName: text("assigned_name").notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
    /** The check started from this task (sessions.id). Null until it is opened. */
    sessionId: text("session_id"),
  },
  (t) => [index("tasks_assigned_idx").on(t.assignedTo, t.createdAt), uniqueIndex("tasks_session_idx").on(t.sessionId)],
);

// ---------- Maintenance (drizzle/0013_maintenance.sql). Separate from every Quality table. ----------

/** A machine that can break down. */
export const mntAssets = pgTable("mnt_assets", {
  id: text("id").primaryKey(),
  /** "Cold press line 2" */
  name: text("name").notNull(),
  /** "Cold press 2" */
  shortName: text("short_name").notNull(),
  /** The hydraulic unit or module: "HU-2". Empty when the asset has none. */
  unit: text("unit").notNull().default(""),
  area: text("area").notNull(),
  /** Running hours, for PM plans by hours (500 h, 2,000 h). Null when the machine has no counter. */
  hourCounter: doublePrecision("hour_counter"),
  hourCounterAt: ts("hour_counter_at"),
});

/** A fault code an asset can raise. */
export const mntFaults = pgTable("mnt_faults", {
  code: text("code").primaryKey(),
  /** "hydraulic pressure low" */
  label: text("label").notNull(),
  /** "pressure low" */
  shortLabel: text("short_label").notNull(),
});

/** A repair guide for one fault, at one revision. */
export const mntGuides = pgTable("mnt_guides", {
  id: text("id").primaryKey(),
  faultCode: text("fault_code").notNull(),
  revision: text("revision").notNull(),
  name: text("name").notNull(),
  updatedAt: ts("updated_at").notNull(),
});

/** The steps of a guide. kind: plain, lockout (points in `points`) or readings. */
export const mntGuideSteps = pgTable(
  "mnt_guide_steps",
  {
    guideId: text("guide_id").notNull().references(() => mntGuides.id, { onDelete: "cascade" }),
    n: integer("n").notNull(),
    phase: text("phase").notNull(),
    title: text("title").notNull(),
    todo: text("todo").notNull(),
    correct: text("correct").notNull(),
    targetSeconds: integer("target_seconds").notNull(),
    kind: text("kind").notNull().default("plain"),
    points: jsonb("points").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  },
  (t) => [primaryKey({ columns: [t.guideId, t.n] })],
);

/** One breakdown repair: a work order, from the andon call to closing it. */
export const mntRepairs = pgTable(
  "mnt_repairs",
  {
    id: text("id").primaryKey(),
    workOrder: text("work_order").notNull(),
    assetId: text("asset_id").notNull(),
    faultCode: text("fault_code").notNull(),
    /** Null for older repairs done without a guide. */
    guideId: text("guide_id"),
    /** users.id of the Maintenance Technician. Null for demo history by other people. */
    userId: text("user_id"),
    /** Null while the ticket is not assigned yet. */
    technicianName: text("technician_name"),
    /** not_started, in_progress, paused or complete. */
    status: text("status").notNull(),
    /** low, normal, high or urgent. */
    priority: text("priority").notNull().default("normal"),
    /** users.id of whoever assigned the ticket, and when. Null until assigned. */
    assignedBy: text("assigned_by"),
    assignedAt: ts("assigned_at"),
    andonAt: ts("andon_at").notNull(),
    startedAt: ts("started_at"),
    endedAt: ts("ended_at"),
    currentStep: integer("current_step").notNull().default(1),
    stepsDone: integer("steps_done").notNull().default(0),
    /** Steps not right first time (gone back to and done again). */
    deviations: integer("deviations").notNull().default(0),
    discrepancies: integer("discrepancies").notNull().default(0),
    /** Visits to fix it: 1 is a first-time fix. */
    visits: integer("visits").notNull().default(1),
    /** Andon call to work order closed, seconds. Null until complete. */
    lineDownSeconds: integer("line_down_seconds"),
    /** The repair itself (the "replace the part" step), seconds. Null until complete. */
    repairSeconds: integer("repair_seconds"),
    /** "Pressure sensor PS-3" */
    cause: text("cause"),
    /** For lists: "PS-3 sensor", "Guard switch". */
    summary: text("summary"),
    partUsed: text("part_used"),
    clips: integer("clips").notNull().default(0),
    /** Paused spans: [{ from, to }] in ms; `to` null while paused. */
    pauses: jsonb("pauses").$type<{ from: number; to: number | null }[]>().notNull().default(sql`'[]'::jsonb`),
    /** Demo data from npm run maint:seed. Removed by npm run maint:clear. */
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("mnt_repairs_work_order_idx").on(t.workOrder),
    index("mnt_repairs_user_idx").on(t.userId, t.andonAt),
    index("mnt_repairs_fault_idx").on(t.assetId, t.faultCode, t.endedAt),
    index("mnt_repairs_status_idx").on(t.status, t.andonAt),
    index("mnt_repairs_queue_idx").on(t.userId, t.status, t.priority, t.andonAt),
  ],
);

/** A repair's steps as done: times, and whether it was gone back to. `data`: readings at a readings step. */
export const mntRepairSteps = pgTable(
  "mnt_repair_steps",
  {
    repairId: text("repair_id").notNull().references(() => mntRepairs.id, { onDelete: "cascade" }),
    n: integer("n").notNull(),
    startedAt: ts("started_at"),
    doneAt: ts("done_at"),
    /** Time on the step without pauses, seconds, summed over every time it was open. */
    activeSeconds: integer("active_seconds").notNull().default(0),
    redone: boolean("redone").notNull().default(false),
    data: jsonb("data").$type<Record<string, unknown>>(),
  },
  (t) => [primaryKey({ columns: [t.repairId, t.n] })],
);

/** The lock-out points of a repair and when each was confirmed. */
export const mntLockoutPoints = pgTable(
  "mnt_lockout_points",
  {
    repairId: text("repair_id").notNull().references(() => mntRepairs.id, { onDelete: "cascade" }),
    point: integer("point").notNull(),
    label: text("label").notNull(),
    confirmedAt: ts("confirmed_at"),
    confirmedBy: text("confirmed_by"),
  },
  (t) => [primaryKey({ columns: [t.repairId, t.point] })],
);

/** Discrepancies lodged during or after a repair. */
export const mntDiscrepancies = pgTable(
  "mnt_discrepancies",
  {
    id: text("id").primaryKey(),
    repairId: text("repair_id").notNull().references(() => mntRepairs.id, { onDelete: "cascade" }),
    step: integer("step"),
    text: text("text").notNull(),
    userId: text("user_id"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("mnt_discrepancies_repair_idx").on(t.repairId)],
);

/**
 * Fixed "AI" hints, written in advance (no model is called). kind: before_start (Technician home), step (on the
 * repair screen at `step`), cause_confirmed (Repair complete), floor (Supervisor home), alert (Supervisor alerts).
 */
export const mntHints = pgTable(
  "mnt_hints",
  {
    id: text("id").primaryKey(),
    assetId: text("asset_id").notNull(),
    faultCode: text("fault_code").notNull(),
    kind: text("kind").notNull(),
    step: integer("step"),
    lead: text("lead").notNull(),
    text: text("text").notNull(),
  },
  (t) => [index("mnt_hints_key_idx").on(t.assetId, t.faultCode, t.kind)],
);

// ---------- TPM (docs/maintenance/tpm/screens) ----------

/**
 * A TPM checklist at one revision ("TPM-HU-2", rev B, "Daily TPM"). Written by the Engineer's checklist builder.
 * cadence: daily or shift.
 */
export const mntTpmChecklists = pgTable("mnt_tpm_checklists", {
  id: text("id").primaryKey(),
  code: text("code").notNull(),
  revision: text("revision").notNull(),
  name: text("name").notNull(),
  /** Null: for any machine. */
  assetId: text("asset_id"),
  cadence: text("cadence").notNull().default("daily"),
  /** tpm (daily / shift TPM), pm (a PM plan's checklist, docs/maintenance/pm) or pdm (a sensor alarm checksheet). */
  kind: text("kind").notNull().default("tpm"),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/** The steps of a checklist. kind: questions, or lockout (points in `points`). */
export const mntTpmChecklistSteps = pgTable(
  "mnt_tpm_checklist_steps",
  {
    checklistId: text("checklist_id").notNull().references(() => mntTpmChecklists.id, { onDelete: "cascade" }),
    n: integer("n").notNull(),
    /** "Clean & inspect" */
    phase: text("phase").notNull(),
    /** "Clean and inspect while cleaning" */
    title: text("title").notNull(),
    intro: text("intro").notNull().default(""),
    kind: text("kind").notNull().default("questions"),
    points: jsonb("points").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    /** PM only: the PM types that run this step ("monthly", "500h"). Empty: every type. */
    appliesTo: jsonb("applies_to").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    /** Stations shown as tabs on this step ("ST-10" … "ST-50"). Empty: none. */
    stations: jsonb("stations").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  },
  (t) => [primaryKey({ name: "mnt_tpm_checklist_steps_pk", columns: [t.checklistId, t.n] })],
);

/**
 * One question of a step. kind: done, yes_no, choice (`options`) or number (`min` to `max` `unit`).
 * `abnormal`: the answers that raise an abnormality tag ("Leak found", "No"); a number outside min to max does too.
 */
export const mntTpmChecklistQuestions = pgTable(
  "mnt_tpm_checklist_questions",
  {
    checklistId: text("checklist_id").notNull(),
    step: integer("step").notNull(),
    n: integer("n").notNull(),
    label: text("label").notNull(),
    /** For the Step checklist card: "Hoses". */
    shortLabel: text("short_label").notNull(),
    hint: text("hint").notNull().default(""),
    kind: text("kind").notNull(),
    options: jsonb("options").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    abnormal: jsonb("abnormal").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    min: doublePrecision("min"),
    max: doublePrecision("max"),
    unit: text("unit"),
    safety: boolean("safety").notNull().default(false),
    /** The station tab this question is on ("ST-20"). Null: the whole step. */
    station: text("station"),
  },
  (t) => [
    primaryKey({ name: "mnt_tpm_checklist_questions_pk", columns: [t.checklistId, t.step, t.n] }),
    foreignKey({ name: "mnt_tpm_checklist_questions_step_fk", columns: [t.checklistId, t.step], foreignColumns: [mntTpmChecklistSteps.checklistId, mntTpmChecklistSteps.n] }).onDelete("cascade"),
  ],
);

/** One TPM ticket ("TPM-1184"): a checklist run on one machine. status: not_started, in_progress, paused or closed. */
export const mntTpmTickets = pgTable(
  "mnt_tpm_tickets",
  {
    id: text("id").primaryKey(),
    ticketNo: text("ticket_no").notNull(),
    assetId: text("asset_id").notNull(),
    area: text("area").notNull(),
    /** "A", "B" or "C". */
    shift: text("shift").notNull(),
    checklistId: text("checklist_id").notNull().references(() => mntTpmChecklists.id),
    /** users.id of the assigned Maintenance Technician. Null until assigned. */
    userId: text("user_id"),
    technicianName: text("technician_name"),
    status: text("status").notNull().default("not_started"),
    currentStep: integer("current_step").notNull().default(1),
    stepsDone: integer("steps_done").notNull().default(0),
    /** Paused spans: [{ from, to }] in ms; `to` null while paused. */
    pauses: jsonb("pauses").$type<{ from: number; to: number | null }[]>().notNull().default(sql`'[]'::jsonb`),
    createdAt: ts("created_at").notNull().defaultNow(),
    startedAt: ts("started_at"),
    closedAt: ts("closed_at"),
    /** Started to closed, less pauses. Null until closed. */
    durationSeconds: integer("duration_seconds"),
    isSample: boolean("is_sample").notNull().default(false),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("mnt_tpm_tickets_no_idx").on(t.ticketNo),
    index("mnt_tpm_tickets_queue_idx").on(t.userId, t.status, t.createdAt),
    index("mnt_tpm_tickets_closed_idx").on(t.status, t.closedAt),
  ],
);

/** One answer per ticket, step and question. `value` for done, yes_no and choice; `number` for number. */
export const mntTpmAnswers = pgTable(
  "mnt_tpm_answers",
  {
    ticketId: text("ticket_id").notNull().references(() => mntTpmTickets.id, { onDelete: "cascade" }),
    step: integer("step").notNull(),
    question: integer("question").notNull(),
    value: text("value"),
    number: doublePrecision("number"),
    abnormal: boolean("abnormal").notNull().default(false),
    answeredAt: ts("answered_at").notNull().defaultNow(),
    userId: text("user_id"),
  },
  (t) => [primaryKey({ name: "mnt_tpm_answers_pk", columns: [t.ticketId, t.step, t.question] })],
);

/**
 * An abnormality tag raised during a TPM ticket. colour: red (maintenance repair needed) or yellow.
 * `photos`: [{ label, url }]. `repairId` and `repairWorkOrder`: the breakdown ticket created from it ("BR-0412").
 */
export const mntTpmTags = pgTable(
  "mnt_tpm_tags",
  {
    id: text("id").primaryKey(),
    ticketId: text("ticket_id").notNull().references(() => mntTpmTickets.id, { onDelete: "cascade" }),
    /** Tag 1, Tag 2, … on this ticket. */
    n: integer("n").notNull(),
    colour: text("colour").notNull(),
    text: text("text").notNull(),
    step: integer("step").notNull(),
    question: integer("question"),
    immediateStop: boolean("immediate_stop").notNull().default(false),
    photos: jsonb("photos").$type<{ label: string; url: string | null }[]>().notNull().default(sql`'[]'::jsonb`),
    repairId: text("repair_id").references(() => mntRepairs.id, { onDelete: "set null" }),
    repairWorkOrder: text("repair_work_order"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("mnt_tpm_tags_ticket_n_idx").on(t.ticketId, t.n)],
);


// ---------- Preventive maintenance (docs/maintenance/pm) ----------
// PM checklists are mnt_tpm_checklists with kind = "pm"; the machines are mnt_assets.

/**
 * A PM plan: one PM type on one machine ("500-hour PM" on HU-2), every `intervalDays` days or every
 * `intervalHours` running hours. A ticket appears `leadDays` before it is due.
 */
export const mntPmPlans = pgTable(
  "mnt_pm_plans",
  {
    id: text("id").primaryKey(),
    /** "PM-HU2-500" */
    code: text("code").notNull(),
    revision: text("revision").notNull(),
    assetId: text("asset_id").notNull(),
    checklistId: text("checklist_id").notNull().references(() => mntTpmChecklists.id),
    /** Matches a step's appliesTo: "weekly", "monthly", "quarterly", "6month", "500h", "2000h". */
    pmType: text("pm_type").notNull(),
    /** "500-hour PM" */
    pmTypeLabel: text("pm_type_label").notNull(),
    /** "lube, hoses, safety tests" */
    summary: text("summary").notNull().default(""),
    /** days or hours. */
    intervalKind: text("interval_kind").notNull(),
    intervalDays: integer("interval_days"),
    intervalHours: integer("interval_hours"),
    leadDays: integer("lead_days").notNull().default(7),
    estimatedMinutes: integer("estimated_minutes").notNull(),
    needsDowntime: boolean("needs_downtime").notNull().default(true),
    lastDoneAt: ts("last_done_at"),
    lastDoneHours: doublePrecision("last_done_hours"),
    /** Set by the app when a ticket closes. */
    nextDueAt: ts("next_due_at"),
    nextDueHours: doublePrecision("next_due_hours"),
    active: boolean("active").notNull().default(true),
    isSample: boolean("is_sample").notNull().default(false),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("mnt_pm_plans_code_idx").on(t.code),
    index("mnt_pm_plans_asset_idx").on(t.assetId, t.active),
    check("mnt_pm_plans_interval_ck", sql`(${t.intervalKind} = 'days' AND ${t.intervalDays} > 0) OR (${t.intervalKind} = 'hours' AND ${t.intervalHours} > 0)`),
  ],
);

/** A plan's parts kit from stores. `step`: where it is used; `spare`: taken along, not expected to be used. */
export const mntPmPlanParts = pgTable(
  "mnt_pm_plan_parts",
  {
    planId: text("plan_id").notNull().references(() => mntPmPlans.id, { onDelete: "cascade" }),
    n: integer("n").notNull(),
    partCode: text("part_code").notNull().default(""),
    name: text("name").notNull(),
    qty: doublePrecision("qty").notNull(),
    unit: text("unit").notNull().default(""),
    step: integer("step"),
    spare: boolean("spare").notNull().default(false),
  },
  (t) => [primaryKey({ name: "mnt_pm_plan_parts_pk", columns: [t.planId, t.n] })],
);

/**
 * One PM ticket ("PM-2050"). status: open, in_progress, paused, completed or missed.
 * Coming up / Today / Past due are not stored: the app works them out from dueAt and today.
 * daysLate: set on completion when done after the due date ("Done 4 days late").
 */
export const mntPmTickets = pgTable(
  "mnt_pm_tickets",
  {
    id: text("id").primaryKey(),
    ticketNo: text("ticket_no").notNull(),
    planId: text("plan_id").notNull().references(() => mntPmPlans.id),
    assetId: text("asset_id").notNull(),
    checklistId: text("checklist_id").notNull().references(() => mntTpmChecklists.id),
    pmType: text("pm_type").notNull(),
    pmTypeLabel: text("pm_type_label").notNull(),
    dueAt: ts("due_at").notNull(),
    /** By-hours plans: due at this counter ("due at 10,000 h"). */
    dueHours: doublePrecision("due_hours"),
    /** The downtime booked with production. Null: slot not booked. */
    slotStart: ts("slot_start"),
    slotEnd: ts("slot_end"),
    /** Hour counter when the ticket was opened, and at close (step 7.2). */
    counterHours: doublePrecision("counter_hours"),
    counterHoursAtClose: doublePrecision("counter_hours_at_close"),
    userId: text("user_id"),
    technicianName: text("technician_name"),
    assignedBy: text("assigned_by"),
    assignedAt: ts("assigned_at"),
    status: text("status").notNull().default("open"),
    currentStep: integer("current_step").notNull().default(1),
    stepsDone: integer("steps_done").notNull().default(0),
    pauses: jsonb("pauses").$type<{ from: number; to: number | null }[]>().notNull().default(sql`'[]'::jsonb`),
    startedAt: ts("started_at"),
    completedAt: ts("completed_at"),
    durationSeconds: integer("duration_seconds"),
    daysLate: integer("days_late"),
    supervisorAlertedAt: ts("supervisor_alerted_at"),
    missedAt: ts("missed_at"),
    /** A missed ticket re-planned as another: its ticket no. ("PM-1988"). */
    replannedAs: text("replanned_as"),
    /** Breakdown tickets raised from this PM (step 7.3). */
    repairWorkOrders: jsonb("repair_work_orders").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("mnt_pm_tickets_no_idx").on(t.ticketNo),
    index("mnt_pm_tickets_queue_idx").on(t.userId, t.status, t.dueAt),
    index("mnt_pm_tickets_done_idx").on(t.status, t.completedAt),
    index("mnt_pm_tickets_plan_idx").on(t.planId, t.dueAt),
    check("mnt_pm_tickets_status_ck", sql`${t.status} IN ('open', 'in_progress', 'paused', 'completed', 'missed')`),
  ],
);

/** One answer per ticket, step and question, as for TPM. */
export const mntPmAnswers = pgTable(
  "mnt_pm_answers",
  {
    ticketId: text("ticket_id").notNull().references(() => mntPmTickets.id, { onDelete: "cascade" }),
    step: integer("step").notNull(),
    question: integer("question").notNull(),
    value: text("value"),
    number: doublePrecision("number"),
    abnormal: boolean("abnormal").notNull().default(false),
    /** "Bottle label OS-HU2-1218" */
    note: text("note"),
    answeredAt: ts("answered_at").notNull().defaultNow(),
    userId: text("user_id"),
  },
  (t) => [primaryKey({ name: "mnt_pm_answers_pk", columns: [t.ticketId, t.step, t.question] })],
);

/** Parts used on a ticket, from the kit or extra. */
export const mntPmPartsUsed = pgTable(
  "mnt_pm_parts_used",
  {
    ticketId: text("ticket_id").notNull().references(() => mntPmTickets.id, { onDelete: "cascade" }),
    n: integer("n").notNull(),
    partCode: text("part_code").notNull().default(""),
    name: text("name").notNull(),
    qty: doublePrecision("qty").notNull(),
    unit: text("unit").notNull().default(""),
    fromKit: boolean("from_kit").notNull().default(true),
    step: integer("step"),
    userId: text("user_id"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: "mnt_pm_parts_used_pk", columns: [t.ticketId, t.n] })],
);

// ---------- Predictive maintenance (docs/maintenance/pdm) ----------
// The 12 checksheets are mnt_tpm_checklists with kind = "pdm"; the machines are mnt_assets.

/**
 * A sensor on a machine (station / gun on a line). direction: high (alarm above the level) or low (below).
 * Levels are in the sensor's unit; warningText / alarmText show the PDF's wording where a number is not enough.
 */
export const mntPdmSensors = pgTable(
  "mnt_pdm_sensors",
  {
    id: text("id").primaryKey(),
    /** "VIB-HU2-P1", "FLW-AL1-R31" */
    code: text("code").notNull(),
    assetId: text("asset_id").notNull(),
    /** "ST-30" on a line; null on a press. */
    station: text("station"),
    /** "main pump bearing", "gun R31 return line" */
    point: text("point").notNull().default(""),
    /** "Pump vibration", "Cooling water flow" */
    measures: text("measures").notNull(),
    /** "mm/s", "L/min", "% vs baseline" */
    unit: text("unit").notNull(),
    direction: text("direction").notNull().default("high"),
    warningLevel: doublePrecision("warning_level").notNull(),
    alarmLevel: doublePrecision("alarm_level").notNull(),
    warningText: text("warning_text"),
    alarmText: text("alarm_text"),
    baseline: doublePrecision("baseline"),
    /** The checksheet its tickets run. */
    checklistId: text("checklist_id").notNull().references(() => mntTpmChecklists.id),
    /** "Pump vibration high" */
    alarmTitle: text("alarm_title").notNull(),
    active: boolean("active").notNull().default(true),
    isSample: boolean("is_sample").notNull().default(false),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("mnt_pdm_sensors_code_idx").on(t.code),
    index("mnt_pdm_sensors_asset_idx").on(t.assetId, t.active),
    check("mnt_pdm_sensors_direction_ck", sql`${t.direction} IN ('high', 'low')`),
  ],
);

/** Readings over time: one value per sensor and instant. */
export const mntPdmReadings = pgTable(
  "mnt_pdm_readings",
  {
    sensorId: text("sensor_id").notNull().references(() => mntPdmSensors.id, { onDelete: "cascade" }),
    at: ts("at").notNull(),
    value: doublePrecision("value").notNull(),
    isSample: boolean("is_sample").notNull().default(false),
  },
  (t) => [primaryKey({ name: "mnt_pdm_readings_pk", columns: [t.sensorId, t.at] })],
);

/**
 * One PdM ticket ("PDM-311"), raised when a sensor reaches its warning or alarm level. status: open, in_progress,
 * paused or closed (as TPM and PM). A bigger job becomes a repair ticket (repairId / repairWorkOrder); the PdM ticket stays open until fixed.
 */
export const mntPdmTickets = pgTable(
  "mnt_pdm_tickets",
  {
    id: text("id").primaryKey(),
    ticketNo: text("ticket_no").notNull(),
    sensorId: text("sensor_id").notNull().references(() => mntPdmSensors.id),
    assetId: text("asset_id").notNull(),
    station: text("station"),
    checklistId: text("checklist_id").notNull().references(() => mntTpmChecklists.id),
    /** "Pump vibration high" */
    title: text("title").notNull(),
    /** warning or alarm. */
    level: text("level").notNull(),
    valueAtRaise: doublePrecision("value_at_raise").notNull(),
    raisedAt: ts("raised_at").notNull(),
    userId: text("user_id"),
    technicianName: text("technician_name"),
    assignedBy: text("assigned_by"),
    assignedAt: ts("assigned_at"),
    status: text("status").notNull().default("open"),
    currentStep: integer("current_step").notNull().default(1),
    stepsDone: integer("steps_done").notNull().default(0),
    /** Paused spans: [{ from, to }] in ms; `to` null while paused. */
    pauses: jsonb("pauses").$type<{ from: number; to: number | null }[]>().notNull().default(sql`'[]'::jsonb`),
    startedAt: ts("started_at"),
    closedAt: ts("closed_at"),
    durationSeconds: integer("duration_seconds"),
    /** What was found ("Kinked hose"), for "What usually causes this". */
    cause: text("cause"),
    /** What was done, for the Closed list ("Kinked hose replaced · 7.6 L/min"). */
    outcome: text("outcome"),
    repairId: text("repair_id").references(() => mntRepairs.id, { onDelete: "set null" }),
    repairWorkOrder: text("repair_work_order"),
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("mnt_pdm_tickets_no_idx").on(t.ticketNo),
    index("mnt_pdm_tickets_queue_idx").on(t.userId, t.status, t.raisedAt),
    index("mnt_pdm_tickets_closed_idx").on(t.status, t.closedAt),
    index("mnt_pdm_tickets_sensor_idx").on(t.sensorId, t.status),
    check("mnt_pdm_tickets_level_ck", sql`${t.level} IN ('warning', 'alarm')`),
    check("mnt_pdm_tickets_status_ck", sql`${t.status} IN ('open', 'in_progress', 'paused', 'closed')`),
  ],
);

/** One answer per ticket, step and question, as for TPM and PM. */
export const mntPdmAnswers = pgTable(
  "mnt_pdm_answers",
  {
    ticketId: text("ticket_id").notNull().references(() => mntPdmTickets.id, { onDelete: "cascade" }),
    step: integer("step").notNull(),
    question: integer("question").notNull(),
    value: text("value"),
    number: doublePrecision("number"),
    abnormal: boolean("abnormal").notNull().default(false),
    note: text("note"),
    answeredAt: ts("answered_at").notNull().defaultNow(),
    userId: text("user_id"),
  },
  (t) => [primaryKey({ name: "mnt_pdm_answers_pk", columns: [t.ticketId, t.step, t.question] })],
);

/** The demo top-up's lock (lib/maintenance/demoTopUp.ts): one row per job; a run holds it until `lockedUntil`. */
export const mntDemoLocks = pgTable("mnt_demo_locks", {
  name: text("name").primaryKey(),
  lockedUntil: ts("locked_until").notNull().defaultNow(),
  lastRunAt: ts("last_run_at"),
});
