-- Predictive maintenance (screens docs/maintenance/pdm 01-03, PdM_Checksheets_Presses_and_Assembly_Lines.pdf).
-- Safe to run twice. Reuses the checklist tables for the 12 checksheets (mnt_tpm_checklists with kind = 'pdm',
-- 5 steps each) and mnt_assets for the machines. New: sensors, their readings over time, PdM tickets raised from a
-- sensor reaching its warning or alarm level, and their answers.

-- A sensor on a machine (and station / gun on a line). direction: high (alarm above the level) or low (below,
-- e.g. cooling water flow). Levels are in the sensor's own unit ("mm/s", "L/min", "% vs baseline");
-- warning_text / alarm_text show the PDF's wording where a number is not enough ("19/17/14", "±5% from setpoint").
CREATE TABLE IF NOT EXISTS "mnt_pdm_sensors" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"asset_id" text NOT NULL,
	"station" text,
	"point" text DEFAULT '' NOT NULL,
	"measures" text NOT NULL,
	"unit" text NOT NULL,
	"direction" text DEFAULT 'high' NOT NULL,
	"warning_level" double precision NOT NULL,
	"alarm_level" double precision NOT NULL,
	"warning_text" text,
	"alarm_text" text,
	"baseline" double precision,
	"checklist_id" text NOT NULL,
	"alarm_title" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"is_sample" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mnt_pdm_sensors_checklist_fk" FOREIGN KEY ("checklist_id") REFERENCES "public"."mnt_tpm_checklists"("id"),
	CONSTRAINT "mnt_pdm_sensors_direction_ck" CHECK ("direction" IN ('high', 'low'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mnt_pdm_sensors_code_idx" ON "mnt_pdm_sensors" ("code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_pdm_sensors_asset_idx" ON "mnt_pdm_sensors" ("asset_id", "active");--> statement-breakpoint

-- Readings over time: one value per sensor and instant (the trend lines on the screens).
CREATE TABLE IF NOT EXISTS "mnt_pdm_readings" (
	"sensor_id" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"value" double precision NOT NULL,
	"is_sample" boolean DEFAULT false NOT NULL,
	CONSTRAINT "mnt_pdm_readings_pk" PRIMARY KEY("sensor_id","at"),
	CONSTRAINT "mnt_pdm_readings_sensor_fk" FOREIGN KEY ("sensor_id") REFERENCES "public"."mnt_pdm_sensors"("id") ON DELETE cascade
);
--> statement-breakpoint

-- One PdM ticket ("PDM-311"): raised when a sensor reaches its warning or alarm level; worked through the sensor's
-- checksheet. A bigger job becomes a repair ticket (repair_id / repair_work_order); the PdM ticket stays open until
-- it is fixed. cause / outcome: what was found and done, for "What usually causes this" and the Closed list.
CREATE TABLE IF NOT EXISTS "mnt_pdm_tickets" (
	"id" text PRIMARY KEY NOT NULL,
	"ticket_no" text NOT NULL,
	"sensor_id" text NOT NULL,
	"asset_id" text NOT NULL,
	"station" text,
	"checklist_id" text NOT NULL,
	"title" text NOT NULL,
	"level" text NOT NULL,
	"value_at_raise" double precision NOT NULL,
	"raised_at" timestamp with time zone NOT NULL,
	"user_id" text,
	"technician_name" text,
	"assigned_by" text,
	"assigned_at" timestamp with time zone,
	"status" text DEFAULT 'open' NOT NULL,
	"current_step" integer DEFAULT 1 NOT NULL,
	"steps_done" integer DEFAULT 0 NOT NULL,
	"pauses" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"started_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"duration_seconds" integer,
	"cause" text,
	"outcome" text,
	"repair_id" text,
	"repair_work_order" text,
	"is_sample" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mnt_pdm_tickets_sensor_fk" FOREIGN KEY ("sensor_id") REFERENCES "public"."mnt_pdm_sensors"("id"),
	CONSTRAINT "mnt_pdm_tickets_checklist_fk" FOREIGN KEY ("checklist_id") REFERENCES "public"."mnt_tpm_checklists"("id"),
	CONSTRAINT "mnt_pdm_tickets_repair_fk" FOREIGN KEY ("repair_id") REFERENCES "public"."mnt_repairs"("id") ON DELETE set null,
	CONSTRAINT "mnt_pdm_tickets_level_ck" CHECK ("level" IN ('warning', 'alarm')),
	CONSTRAINT "mnt_pdm_tickets_status_ck" CHECK ("status" IN ('open', 'in_progress', 'paused', 'closed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mnt_pdm_tickets_no_idx" ON "mnt_pdm_tickets" ("ticket_no");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_pdm_tickets_queue_idx" ON "mnt_pdm_tickets" ("user_id", "status", "raised_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_pdm_tickets_closed_idx" ON "mnt_pdm_tickets" ("status", "closed_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_pdm_tickets_sensor_idx" ON "mnt_pdm_tickets" ("sensor_id", "status");--> statement-breakpoint

-- One answer per ticket, step and question, as for TPM and PM.
CREATE TABLE IF NOT EXISTS "mnt_pdm_answers" (
	"ticket_id" text NOT NULL,
	"step" integer NOT NULL,
	"question" integer NOT NULL,
	"value" text,
	"number" double precision,
	"abnormal" boolean DEFAULT false NOT NULL,
	"note" text,
	"answered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text,
	CONSTRAINT "mnt_pdm_answers_pk" PRIMARY KEY("ticket_id","step","question"),
	CONSTRAINT "mnt_pdm_answers_ticket_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."mnt_pdm_tickets"("id") ON DELETE cascade
);
