-- Preventive maintenance (screens docs/maintenance/pm 01-04, checklists PM_Checklists_Presses_and_Assembly_Lines.pdf).
-- Safe to run twice. Reuses the TPM checklist tables for the PM checklists (kind = 'pm') and mnt_assets for the
-- machines. New: PM plans and their parts kits, PM tickets, their answers and the parts used.
--
-- Ticket status is stored as open, in_progress, paused, completed or missed. "Coming up", "Today" and "Past due"
-- are not stored: the app works them out from due_at and today, so they never go stale.

-- Machines: the hour counter, for PM plans by running hours (500 h, 2,000 h).
ALTER TABLE "mnt_assets" ADD COLUMN IF NOT EXISTS "hour_counter" double precision;--> statement-breakpoint
ALTER TABLE "mnt_assets" ADD COLUMN IF NOT EXISTS "hour_counter_at" timestamp with time zone;--> statement-breakpoint

-- Checklists: tpm (daily / shift TPM) or pm (a PM plan's checklist).
ALTER TABLE "mnt_tpm_checklists" ADD COLUMN IF NOT EXISTS "kind" text DEFAULT 'tpm' NOT NULL;--> statement-breakpoint
-- Steps: which PM types run this step ("monthly", "500h", ...); empty = every type. Stations shown as tabs (ST-10..ST-50).
ALTER TABLE "mnt_tpm_checklist_steps" ADD COLUMN IF NOT EXISTS "applies_to" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "mnt_tpm_checklist_steps" ADD COLUMN IF NOT EXISTS "stations" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
-- Questions: the station a question belongs to on a multi-station step ("ST-20"); null = the whole step.
ALTER TABLE "mnt_tpm_checklist_questions" ADD COLUMN IF NOT EXISTS "station" text;--> statement-breakpoint

-- A PM plan: one PM type on one machine ("500-hour PM" on HU-2), by days or by running hours.
CREATE TABLE IF NOT EXISTS "mnt_pm_plans" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"revision" text NOT NULL,
	"asset_id" text NOT NULL,
	"checklist_id" text NOT NULL,
	"pm_type" text NOT NULL,
	"pm_type_label" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"interval_kind" text NOT NULL,
	"interval_days" integer,
	"interval_hours" integer,
	"lead_days" integer DEFAULT 7 NOT NULL,
	"estimated_minutes" integer NOT NULL,
	"needs_downtime" boolean DEFAULT true NOT NULL,
	"last_done_at" timestamp with time zone,
	"last_done_hours" double precision,
	"next_due_at" timestamp with time zone,
	"next_due_hours" double precision,
	"active" boolean DEFAULT true NOT NULL,
	"is_sample" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mnt_pm_plans_checklist_fk" FOREIGN KEY ("checklist_id") REFERENCES "public"."mnt_tpm_checklists"("id"),
	CONSTRAINT "mnt_pm_plans_interval_ck" CHECK (("interval_kind" = 'days' AND "interval_days" > 0) OR ("interval_kind" = 'hours' AND "interval_hours" > 0))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mnt_pm_plans_code_idx" ON "mnt_pm_plans" ("code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_pm_plans_asset_idx" ON "mnt_pm_plans" ("asset_id", "active");--> statement-breakpoint

-- The parts kit of a plan, collected from stores. step: the step it is used at; spare: taken along, not expected to be used.
CREATE TABLE IF NOT EXISTS "mnt_pm_plan_parts" (
	"plan_id" text NOT NULL,
	"n" integer NOT NULL,
	"part_code" text DEFAULT '' NOT NULL,
	"name" text NOT NULL,
	"qty" double precision NOT NULL,
	"unit" text DEFAULT '' NOT NULL,
	"step" integer,
	"spare" boolean DEFAULT false NOT NULL,
	CONSTRAINT "mnt_pm_plan_parts_pk" PRIMARY KEY("plan_id","n"),
	CONSTRAINT "mnt_pm_plan_parts_plan_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."mnt_pm_plans"("id") ON DELETE cascade
);
--> statement-breakpoint

-- One PM ticket ("PM-2050"): a plan's job, due on a date (and/or at an hour counter), with a booked slot.
CREATE TABLE IF NOT EXISTS "mnt_pm_tickets" (
	"id" text PRIMARY KEY NOT NULL,
	"ticket_no" text NOT NULL,
	"plan_id" text NOT NULL,
	"asset_id" text NOT NULL,
	"checklist_id" text NOT NULL,
	"pm_type" text NOT NULL,
	"pm_type_label" text NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"due_hours" double precision,
	"slot_start" timestamp with time zone,
	"slot_end" timestamp with time zone,
	"counter_hours" double precision,
	"counter_hours_at_close" double precision,
	"user_id" text,
	"technician_name" text,
	"assigned_by" text,
	"assigned_at" timestamp with time zone,
	"status" text DEFAULT 'open' NOT NULL,
	"current_step" integer DEFAULT 1 NOT NULL,
	"steps_done" integer DEFAULT 0 NOT NULL,
	"pauses" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"duration_seconds" integer,
	"days_late" integer,
	"supervisor_alerted_at" timestamp with time zone,
	"missed_at" timestamp with time zone,
	"replanned_as" text,
	"repair_work_orders" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_sample" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mnt_pm_tickets_plan_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."mnt_pm_plans"("id"),
	CONSTRAINT "mnt_pm_tickets_checklist_fk" FOREIGN KEY ("checklist_id") REFERENCES "public"."mnt_tpm_checklists"("id"),
	CONSTRAINT "mnt_pm_tickets_status_ck" CHECK ("status" IN ('open', 'in_progress', 'paused', 'completed', 'missed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mnt_pm_tickets_no_idx" ON "mnt_pm_tickets" ("ticket_no");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_pm_tickets_queue_idx" ON "mnt_pm_tickets" ("user_id", "status", "due_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_pm_tickets_done_idx" ON "mnt_pm_tickets" ("status", "completed_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_pm_tickets_plan_idx" ON "mnt_pm_tickets" ("plan_id", "due_at");--> statement-breakpoint

-- One answer per ticket, step and question, as for TPM. value: done, yes_no, choice; number: readings.
CREATE TABLE IF NOT EXISTS "mnt_pm_answers" (
	"ticket_id" text NOT NULL,
	"step" integer NOT NULL,
	"question" integer NOT NULL,
	"value" text,
	"number" double precision,
	"abnormal" boolean DEFAULT false NOT NULL,
	"note" text,
	"answered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text,
	CONSTRAINT "mnt_pm_answers_pk" PRIMARY KEY("ticket_id","step","question"),
	CONSTRAINT "mnt_pm_answers_ticket_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."mnt_pm_tickets"("id") ON DELETE cascade
);
--> statement-breakpoint

-- Parts used on a ticket: from the kit or extra.
CREATE TABLE IF NOT EXISTS "mnt_pm_parts_used" (
	"ticket_id" text NOT NULL,
	"n" integer NOT NULL,
	"part_code" text DEFAULT '' NOT NULL,
	"name" text NOT NULL,
	"qty" double precision NOT NULL,
	"unit" text DEFAULT '' NOT NULL,
	"from_kit" boolean DEFAULT true NOT NULL,
	"step" integer,
	"user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mnt_pm_parts_used_pk" PRIMARY KEY("ticket_id","n"),
	CONSTRAINT "mnt_pm_parts_used_ticket_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."mnt_pm_tickets"("id") ON DELETE cascade
);
