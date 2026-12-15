// Demo data on one named Neon database: 60 closed TPM tickets across the plant, 4 open ones for a Maintenance
// Technician (the newest TPM-1184, Hydraulic press HU-2), and 3 open breakdown tickets for them. All is_sample:
// npm run maint:clear removes them. Refuses unless --host matches the host in DATABASE_URL.
//
//   node --env-file-if-exists=.env.local --import tsx scripts/demo-neon.mts --host <host prefix> --email <email> [--dry-run]
import { neonConnection } from "../db/client";
import { findUser, normalizeEmail } from "../lib/auth/users";
import { seedOpenBreakdownTickets } from "../lib/maintenance/seed";
import { seedTpmDemo } from "../lib/maintenance/tpmSeed";

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const host = arg("host");
const email = arg("email");
const dry = process.argv.includes("--dry-run");
const url = process.env.DATABASE_URL;
if (!url || !host || !email) {
  console.error("Use: --host <host prefix> --email <Maintenance Technician email> [--dry-run], with DATABASE_URL set.");
  process.exit(1);
}
// Only the database named on the command line: the host part of DATABASE_URL must start with --host.
const actual = new URL(url).hostname;
if (!actual.startsWith(`${host}-`) && actual !== host) {
  console.error(`DATABASE_URL is not on ${host}. Nothing was written.`);
  process.exit(1);
}
const conn = neonConnection()!;
const u = await findUser(conn.db, normalizeEmail(email));
if (!u || u.role !== "maintenance_technician" || u.disabled) {
  console.error("No active Maintenance Technician with that email. Nothing was written.");
  process.exit(1);
}
console.log(`Database host: ${host}. Technician: ${u.name}.`);
if (dry) {
  console.log("Dry run: would add 60 closed + 4 open TPM tickets and 3 open breakdown tickets (all demo data). Nothing was written.");
  process.exit(0);
}
const tpm = await seedTpmDemo(conn.db, { id: u.id, name: u.name });
console.log(tpm.skipped ? "Demo TPM tickets are there already: none added." : `Added ${tpm.added} demo TPM tickets.`);
console.log(`Added ${await seedOpenBreakdownTickets(conn.db, { id: u.id, name: u.name })} open demo breakdown tickets.`);
