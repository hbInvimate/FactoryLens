-- Breakdown queue: a ticket can be raised and assigned before anyone starts it. Safe to run twice.
-- priority: low, normal, high or urgent. technician_name may now be empty until the ticket is assigned.
ALTER TABLE "mnt_repairs" ADD COLUMN IF NOT EXISTS "priority" text DEFAULT 'normal' NOT NULL;--> statement-breakpoint
ALTER TABLE "mnt_repairs" ADD COLUMN IF NOT EXISTS "assigned_by" text;--> statement-breakpoint
ALTER TABLE "mnt_repairs" ADD COLUMN IF NOT EXISTS "assigned_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "mnt_repairs" ALTER COLUMN "technician_name" DROP NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mnt_repairs_queue_idx" ON "mnt_repairs" USING btree ("user_id","status","priority","andon_at");
