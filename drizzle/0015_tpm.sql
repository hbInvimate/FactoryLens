-- TPM (screens docs/maintenance/tpm/screens 01-16). New tables only. Safe to run twice.
-- There are no checklist-builder tables yet: mnt_tpm_checklists, _steps and _questions are the checklist the
-- Engineer's builder will write and a TPM ticket runs. Answers and abnormality tags belong to one ticket.
CREATE TABLE IF NOT EXISTS "mnt_tpm_checklists" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"revision" text NOT NULL,
	"name" text NOT NULL,
	"asset_id" text,
	"cadence" text DEFAULT 'daily' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mnt_tpm_checklist_steps" (
	"checklist_id" text NOT NULL,
	"n" integer NOT NULL,
	"phase" text NOT NULL,
	"title" text NOT NULL,
	"intro" text DEFAULT '' NOT NULL,
	"kind" text DEFAULT 'questions' NOT NULL,
	"points" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "mnt_tpm_checklist_steps_pk" PRIMARY KEY("checklist_id","n"),
	CONSTRAINT "mnt_tpm_checklist_steps_checklist_fk" FOREIGN KEY ("checklist_id") REFERENCES "public"."mnt_tpm_checklists"("id") ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mnt_tpm_checklist_questions" (
	"checklist_id" text NOT NULL,
	"step" integer NOT NULL,
	"n" integer NOT NULL,
	"label" text NOT NULL,
	"short_label" text NOT NULL,
	"hint" text DEFAULT '' NOT NULL,
	"kind" text NOT NULL,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"abnormal" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"min" double precision,
	"max" double precision,
	"unit" text,
	"safety" boolean DEFAULT false NOT NULL,
	CONSTRAINT "mnt_tpm_checklist_questions_pk" PRIMARY KEY("checklist_id","step","n"),
	CONSTRAINT "mnt_tpm_checklist_questions_step_fk" FOREIGN KEY ("checklist_id","step") REFERENCES "public"."mnt_tpm_checklist_steps"("checklist_id","n") ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mnt_tpm_tickets" (
	"id" text PRIMARY KEY NOT NULL,
	"ticket_no" text NOT NULL,
	"asset_id" text NOT NULL,
	"area" text NOT NULL,
	"shift" text NOT NULL,
	"checklist_id" text NOT NULL,
	"user_id" text,
	"technician_name" text,
	"status" text DEFAULT 'not_started' NOT NULL,
	"current_step" integer DEFAULT 1 NOT NULL,
	"steps_done" integer DEFAULT 0 NOT NULL,
	"pauses" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"duration_seconds" integer,
	"is_sample" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mnt_tpm_tickets_checklist_fk" FOREIGN KEY ("checklist_id") REFERENCES "public"."mnt_tpm_checklists"("id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mnt_tpm_answers" (
	"ticket_id" text NOT NULL,
	"step" integer NOT NULL,
	"question" integer NOT NULL,
	"value" text,
	"number" double precision,
	"abnormal" boolean DEFAULT false NOT NULL,
	"answered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text,
	CONSTRAINT "mnt_tpm_answers_pk" PRIMARY KEY("ticket_id","step","question"),
	CONSTRAINT "mnt_tpm_answers_ticket_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."mnt_tpm_tickets"("id") ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mnt_tpm_tags" (
	"id" text PRIMARY KEY NOT NULL,
	"ticket_id" text NOT NULL,
	"n" integer NOT NULL,
	"colour" text NOT NULL,
	"text" text NOT NULL,
	"step" integer NOT NULL,
	"question" integer,
	"immediate_stop" boolean DEFAULT false NOT NULL,
	"photos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"repair_id" text,
	"repair_work_order" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mnt_tpm_tags_ticket_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."mnt_tpm_tickets"("id") ON DELETE cascade,
	CONSTRAINT "mnt_tpm_tags_repair_fk" FOREIGN KEY ("repair_id") REFERENCES "public"."mnt_repairs"("id") ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mnt_tpm_tickets_no_idx" ON "mnt_tpm_tickets" USING btree ("ticket_no");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_tpm_tickets_queue_idx" ON "mnt_tpm_tickets" USING btree ("user_id","status","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_tpm_tickets_closed_idx" ON "mnt_tpm_tickets" USING btree ("status","closed_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mnt_tpm_tags_ticket_n_idx" ON "mnt_tpm_tags" USING btree ("ticket_id","n");
