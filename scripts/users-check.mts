// npm run users:check: every user on the database in DATABASE_URL (email | role id | display name | home route),
// with a warning for any role id that lib/auth/roles.ts does not define. Read-only. No passwords, no secrets:
// only the first part of the database host is printed.
import { neon } from "@neondatabase/serverless";
import { ROLE_HOME, ROLE_LABEL, isRole } from "../lib/auth/roles";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Pull it with `vercel env pull .env.local`, or export it, then run again.");
  process.exit(1);
}

const sql = neon(url);
const rows = (await sql`select email, role, disabled from users order by role, email`) as { email: string; role: string; disabled: boolean }[];

console.log(`Database host: ${new URL(url).hostname.split(".")[0]}. ${rows.length} users.\n`);
const table = rows.map((u) => ({
  email: u.email + (u.disabled ? " (disabled)" : ""),
  role: u.role,
  name: isRole(u.role) ? ROLE_LABEL[u.role] : "?",
  home: isRole(u.role) ? ROLE_HOME[u.role] : "?",
}));
const head = { email: "email", role: "role id", name: "display name", home: "home route" };
const w = (k: keyof typeof head) => Math.max(head[k].length, ...table.map((r) => r[k].length));
const line = (r: typeof head) => (Object.keys(head) as (keyof typeof head)[]).map((k) => r[k].padEnd(w(k))).join(" | ");
console.log(line(head));
console.log((Object.keys(head) as (keyof typeof head)[]).map((k) => "-".repeat(w(k))).join("-|-"));
for (const r of table) console.log(line(r));

const unknown = rows.filter((u) => !isRole(u.role));
if (unknown.length) {
  console.warn(`\nWarning: ${unknown.length} user(s) have a role id that lib/auth/roles.ts does not define and cannot open any page:`);
  for (const u of unknown) console.warn(`  ${u.email}: "${u.role}"`);
  process.exitCode = 1;
} else {
  console.log("\nEvery role id is defined in lib/auth/roles.ts.");
}
