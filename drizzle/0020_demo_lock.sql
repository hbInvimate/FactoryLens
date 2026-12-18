-- The demo top-up (lib/maintenance/demoTopUp.ts): one row per job, so two top-ups never run at once (a page load and
-- the 15-minute cron). A run takes the row by moving locked_until into the future, and only when it has passed;
-- last_run_at keeps page loads from running it more than once a minute. Safe to run twice.
CREATE TABLE IF NOT EXISTS "mnt_demo_locks" (
	"name" text PRIMARY KEY NOT NULL,
	"locked_until" timestamp with time zone DEFAULT now() NOT NULL,
	"last_run_at" timestamp with time zone
);
