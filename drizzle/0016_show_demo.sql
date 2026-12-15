-- Per user: show rows marked demo (is_sample) in the maintenance screens. Off by default.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "show_demo" boolean DEFAULT false NOT NULL;
