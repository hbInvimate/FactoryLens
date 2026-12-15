-- The six department roles get their full ids (lib/auth/roles.ts). reliability_engineer and admin stay. Safe to run twice.
UPDATE "users" SET "role" = 'quality_technician' WHERE "role" = 'technician';--> statement-breakpoint
UPDATE "users" SET "role" = 'quality_supervisor' WHERE "role" = 'supervisor';--> statement-breakpoint
UPDATE "users" SET "role" = 'quality_engineer' WHERE "role" = 'engineer';--> statement-breakpoint
UPDATE "users" SET "role" = 'maintenance_technician' WHERE "role" = 'maint_technician';--> statement-breakpoint
UPDATE "users" SET "role" = 'maintenance_supervisor' WHERE "role" = 'maint_supervisor';--> statement-breakpoint
UPDATE "users" SET "role" = 'maintenance_engineer' WHERE "role" = 'maint_engineer';--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'quality_technician';
