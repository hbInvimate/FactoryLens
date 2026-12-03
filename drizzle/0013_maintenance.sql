-- Maintenance. New tables only: no Quality table is changed. Safe to run twice.
-- The reference data (assets, fault codes, the E-217 repair guide and its fixed hints) is inserted here so the
-- Maintenance pages work after migrating. Demo work orders come from npm run maint:seed.
CREATE TABLE IF NOT EXISTS "mnt_assets" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"unit" text DEFAULT '' NOT NULL,
	"area" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mnt_faults" (
	"code" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"short_label" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mnt_guides" (
	"id" text PRIMARY KEY NOT NULL,
	"fault_code" text NOT NULL,
	"revision" text NOT NULL,
	"name" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mnt_guide_steps" (
	"guide_id" text NOT NULL,
	"n" integer NOT NULL,
	"phase" text NOT NULL,
	"title" text NOT NULL,
	"todo" text NOT NULL,
	"correct" text NOT NULL,
	"target_seconds" integer NOT NULL,
	"kind" text DEFAULT 'plain' NOT NULL,
	"points" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "mnt_guide_steps_guide_id_n_pk" PRIMARY KEY("guide_id","n"),
	CONSTRAINT "mnt_guide_steps_guide_id_mnt_guides_id_fk" FOREIGN KEY ("guide_id") REFERENCES "public"."mnt_guides"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mnt_repairs" (
	"id" text PRIMARY KEY NOT NULL,
	"work_order" text NOT NULL,
	"asset_id" text NOT NULL,
	"fault_code" text NOT NULL,
	"guide_id" text,
	"user_id" text,
	"technician_name" text NOT NULL,
	"status" text NOT NULL,
	"andon_at" timestamp with time zone NOT NULL,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"current_step" integer DEFAULT 1 NOT NULL,
	"steps_done" integer DEFAULT 0 NOT NULL,
	"deviations" integer DEFAULT 0 NOT NULL,
	"discrepancies" integer DEFAULT 0 NOT NULL,
	"visits" integer DEFAULT 1 NOT NULL,
	"line_down_seconds" integer,
	"repair_seconds" integer,
	"cause" text,
	"summary" text,
	"part_used" text,
	"clips" integer DEFAULT 0 NOT NULL,
	"pauses" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_sample" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mnt_repair_steps" (
	"repair_id" text NOT NULL,
	"n" integer NOT NULL,
	"started_at" timestamp with time zone,
	"done_at" timestamp with time zone,
	"active_seconds" integer DEFAULT 0 NOT NULL,
	"redone" boolean DEFAULT false NOT NULL,
	"data" jsonb,
	CONSTRAINT "mnt_repair_steps_repair_id_n_pk" PRIMARY KEY("repair_id","n"),
	CONSTRAINT "mnt_repair_steps_repair_id_mnt_repairs_id_fk" FOREIGN KEY ("repair_id") REFERENCES "public"."mnt_repairs"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mnt_lockout_points" (
	"repair_id" text NOT NULL,
	"point" integer NOT NULL,
	"label" text NOT NULL,
	"confirmed_at" timestamp with time zone,
	"confirmed_by" text,
	CONSTRAINT "mnt_lockout_points_repair_id_point_pk" PRIMARY KEY("repair_id","point"),
	CONSTRAINT "mnt_lockout_points_repair_id_mnt_repairs_id_fk" FOREIGN KEY ("repair_id") REFERENCES "public"."mnt_repairs"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mnt_discrepancies" (
	"id" text PRIMARY KEY NOT NULL,
	"repair_id" text NOT NULL,
	"step" integer,
	"text" text NOT NULL,
	"user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mnt_discrepancies_repair_id_mnt_repairs_id_fk" FOREIGN KEY ("repair_id") REFERENCES "public"."mnt_repairs"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mnt_hints" (
	"id" text PRIMARY KEY NOT NULL,
	"asset_id" text NOT NULL,
	"fault_code" text NOT NULL,
	"kind" text NOT NULL,
	"step" integer,
	"lead" text NOT NULL,
	"text" text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mnt_repairs_work_order_idx" ON "mnt_repairs" USING btree ("work_order");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_repairs_user_idx" ON "mnt_repairs" USING btree ("user_id","andon_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_repairs_fault_idx" ON "mnt_repairs" USING btree ("asset_id","fault_code","ended_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_repairs_status_idx" ON "mnt_repairs" USING btree ("status","andon_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_discrepancies_repair_idx" ON "mnt_discrepancies" USING btree ("repair_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_hints_key_idx" ON "mnt_hints" USING btree ("asset_id","fault_code","kind");--> statement-breakpoint
INSERT INTO "mnt_assets" ("id", "name", "short_name", "unit", "area") VALUES
	('cold-press-2', 'Cold press line 2', 'Cold press 2', 'HU-2', 'Press shop'),
	('cold-press-1', 'Cold press line 1', 'Cold press 1', 'HU-1', 'Press shop'),
	('laser-cell-3', 'Laser cell 3', 'Laser cell 3', '', 'Press shop')
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "mnt_faults" ("code", "label", "short_label") VALUES
	('E-217', 'hydraulic pressure low', 'pressure low'),
	('E-104', 'clamp valve fault', 'clamp valve'),
	('F-6', 'hydraulic hose leak', 'hose leak'),
	('G-031', 'guard switch open', 'guard switch')
ON CONFLICT ("code") DO NOTHING;
--> statement-breakpoint
INSERT INTO "mnt_guides" ("id", "fault_code", "revision", "name", "updated_at") VALUES
	('guide-e217', 'E-217', 'C', 'E-217 guide', '2026-09-01T00:00:00Z')
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "mnt_guide_steps" ("guide_id", "n", "phase", "title", "todo", "correct", "target_seconds", "kind", "points") VALUES
	('guide-e217', 1, 'Respond', 'Andon call · go to the machine', 'Accept the andon call, take the E-217 kit and go to the press.', 'At the machine within 5 minutes of the andon call, with the work order open.', 300, 'plain', '[]'),
	('guide-e217', 2, 'Respond', 'Read the machine and its history', 'Read the HMI alarms and the fault log, and look at the last repairs on this unit.', 'Fault code and alarms read, and the last repairs on this unit checked.', 300, 'plain', '[]'),
	('guide-e217', 3, 'Safe', 'Lock out, 4 points', 'Lock and tag each energy point, then try to start the press to prove zero energy.', 'All 4 points locked and tagged, zero energy confirmed before any work.', 480, 'lockout', '["Main isolator","Hydraulic pump motor","Accumulator dump valve","Pneumatic supply"]'),
	('guide-e217', 4, 'Diagnose', 'Find the cause', 'Read PS-3 on the HMI and the mechanical gauge on the manifold, and record both.', 'PS-3 reading compared with the gauge before any part is changed.', 600, 'readings', '[]'),
	('guide-e217', 5, 'Repair', 'Get the part from stores', 'Book the part out of stores against the work order.', 'The right part, checked against the work order, booked out of stores.', 600, 'plain', '[]'),
	('guide-e217', 6, 'Repair', 'Repair: replace the part', 'Replace the part as the guide shows, to the torque given.', 'Part fitted to the torque in the guide, connections checked for leaks.', 1800, 'plain', '[]'),
	('guide-e217', 7, 'Restart', 'Test and restart', 'Remove the locks in reverse order, restart the press and run test strokes.', 'Locks removed in reverse order, pressure holds, first parts good.', 900, 'plain', '[]'),
	('guide-e217', 8, 'Restart', 'Close the work order', 'Check the cause, the part used and the times, then close the repair.', 'Cause, part used and times on the work order.', 300, 'plain', '[]')
ON CONFLICT ("guide_id", "n") DO NOTHING;
--> statement-breakpoint
INSERT INTO "mnt_hints" ("id", "asset_id", "fault_code", "kind", "step", "lead", "text") VALUES
	('hint-e217-before', 'cold-press-2', 'E-217', 'before_start', NULL, 'Check PS-3 first.', 'It caused 2 of the last 3 E-217 stops on this press.'),
	('hint-e217-step4', 'cold-press-2', 'E-217', 'step', 4, 'You asked: what usually causes E-217 here?', 'In 2 of the last 3 repairs on this unit it was pressure sensor PS-3. Check its reading first.'),
	('hint-e217-cause', 'cold-press-2', 'E-217', 'cause_confirmed', NULL, 'Cause confirmed: pressure sensor PS-3.', 'Now 3 of 4 E-217 repairs on this unit. The guide now says “check PS-3 first”.'),
	('hint-e217-floor', 'cold-press-2', 'E-217', 'floor', NULL, 'breakdown running.', 'PS-3 caused 2 of the last 3 stops. PS-3 is in stock in B-14.'),
	('hint-e217-alert', 'cold-press-2', 'E-217', 'alert', NULL, 'Repeat fault.', 'E-217 on HU-2')
ON CONFLICT ("id") DO NOTHING;
