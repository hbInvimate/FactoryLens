// npm run users:sync -- --host <neon-host> [--file users.local.json] [--set-passwords] [--dry-run]
//
// Makes the people on one Neon database match a list: creates the missing ones and updates the role id and
// the display name (from lib/auth/roles.ts) of the existing ones. Login emails never change.
//
// The list comes from FL_USERS (JSON in an env var) or a local file, users.local.json by default. That file is
// in .gitignore: never commit it. See users.example.json for its shape:
//   [{ "email": "...", "role": "maintenance_technician", "password": "..." }]
// "passwordEnv": "SOME_VAR" reads the password from that env var instead of the file.
//
// Passwords are used to create missing people. Existing people keep their password unless --set-passwords
// is given (that also signs them out everywhere). Passwords are never printed.
//
// --host is required, and the database in DATABASE_URL (or SYNC_DATABASE_URL) must be on that host, so it
// can only ever touch the database you name. --dry-run shows what would change without writing.
import { existsSync, readFileSync } from "node:fs";
import { getNeon } from "../db/client";
import { MIN_PASSWORD_LENGTH } from "../lib/auth/password";
import { ROLES, ROLE_LABEL, isRole, type Role } from "../lib/auth/roles";
import { createUser, findUser, normalizeEmail, resetPassword } from "../lib/auth/users";
import * as t from "../db/schema";
import { eq } from "drizzle-orm";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const v = process.argv[i + 1];
  return v && !v.startsWith("--") ? v : "";
}
const flag = (name: string) => process.argv.includes(`--${name}`);

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}

const host = arg("host");
if (!host) fail("Refusing to run without --host. Use: npm run users:sync -- --host <neon-host>, for example --host ep-rough-bar");

const url = process.env.SYNC_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) fail("DATABASE_URL (or SYNC_DATABASE_URL) is not set.");
const dbHost = new URL(url).hostname;
const dbHostShort = dbHost.split(".")[0];
if (!dbHost.startsWith(host)) fail(`Refusing: the database is on ${dbHostShort}, not on ${host}. Nothing was changed.`);

type Entry = { email: string; role: string; password?: string; passwordEnv?: string };
const file = arg("file") || "users.local.json";
let raw: string;
if (process.env.FL_USERS) raw = process.env.FL_USERS;
else if (existsSync(file)) raw = readFileSync(file, "utf8");
else fail(`No user list. Put it in ${file} (git-ignored; see users.example.json) or in the FL_USERS env var.`);

let list: Entry[];
try {
  list = JSON.parse(raw);
} catch {
  fail("The user list is not valid JSON.");
}
if (!Array.isArray(list) || !list.length) fail("The user list is empty.");

// Check everything before writing anything.
const problems: string[] = [];
const seen = new Set<string>();
const wanted = list.map((e, i) => {
  const email = normalizeEmail(String(e?.email ?? ""));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push(`Entry ${i + 1}: not an email address.`);
  if (seen.has(email)) problems.push(`${email}: listed twice.`);
  seen.add(email);
  if (!isRole(e?.role)) problems.push(`${email}: role "${e?.role}" is not in lib/auth/roles.ts (${ROLES.join(", ")}).`);
  const password = e.passwordEnv ? process.env[e.passwordEnv] : e.password;
  if (e.passwordEnv && !password) problems.push(`${email}: env var ${e.passwordEnv} is not set.`);
  if (password && password.length < MIN_PASSWORD_LENGTH) problems.push(`${email}: password shorter than ${MIN_PASSWORD_LENGTH} characters.`);
  return { email, role: e.role as Role, password };
});
if (problems.length) fail(`Nothing was changed:\n  ${problems.join("\n  ")}`);

const dry = flag("dry-run");
const setPasswords = flag("set-passwords");
const { db } = getNeon(url);
console.log(`Database host: ${dbHostShort}.${dry ? " Dry run: nothing is written." : ""}\n`);

let created = 0, updated = 0, same = 0, skipped = 0;
for (const w of wanted) {
  const name = ROLE_LABEL[w.role];
  const u = await findUser(db, w.email);
  if (!u) {
    if (!w.password) {
      console.log(`skip     ${w.email}: not on the database and no password given.`);
      skipped++;
      continue;
    }
    if (!dry) await createUser(db, { name, email: w.email, role: w.role, password: w.password });
    console.log(`create   ${w.email} | ${w.role} | ${name}`);
    created++;
    continue;
  }
  const changes: string[] = [];
  if (u.role !== w.role) changes.push(`role ${u.role} -> ${w.role}`);
  if (u.name !== name) changes.push(`name "${u.name}" -> "${name}"`);
  if (changes.length && !dry) await db.update(t.users).set({ role: w.role, name, updatedAt: new Date() }).where(eq(t.users.id, u.id));
  if (setPasswords && w.password) {
    if (!dry) await resetPassword(db, u.id, w.password);
    changes.push("password set (signed out everywhere)");
  }
  if (changes.length) {
    console.log(`update   ${w.email}: ${changes.join(", ")}`);
    updated++;
  } else {
    console.log(`same     ${w.email}`);
    same++;
  }
}
console.log(`\n${created} created, ${updated} updated, ${same} unchanged, ${skipped} skipped.${dry ? " (dry run)" : ""}`);
