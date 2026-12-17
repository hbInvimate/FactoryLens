// npm run maint:seed -- <email>: the Maintenance demo work orders (WO-DEMO-…), TPM tickets and PM tickets, relative to now, assigned to the
// Maintenance Technician with that email. npm run maint:clear: removes only the demo work orders.
// Both work on DATABASE_URL (run npm run db:migrate first) and are safe to run twice.
import { neonConnection } from "../db/client";
import { findUser, normalizeEmail } from "../lib/auth/users";
import { clearMaintenanceDemo, seedMaintenanceDemo } from "../lib/maintenance/seed";
import { seedPdmDemo } from "../lib/maintenance/pdmSeed";
import { seedPmDemo } from "../lib/maintenance/pmSeed";
import { clearTpmDemo, seedTpmDemo } from "../lib/maintenance/tpmSeed";

const conn = neonConnection();
if (!conn) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}
const [cmd, email] = process.argv.slice(2);
if (cmd === "seed") {
  if (!email) {
    console.error("Use npm run maint:seed -- <email of a Maintenance Technician>.");
    process.exit(1);
  }
  const u = await findUser(conn.db, normalizeEmail(email));
  if (!u || u.role !== "maintenance_technician") {
    console.error("No Maintenance Technician with that email. Create one with npm run user:create.");
    process.exit(1);
  }
  const r = await seedMaintenanceDemo(conn.db, { id: u.id, name: u.name });
  console.log(r.skipped ? "The demo work orders are there already. Run npm run maint:clear first to start again." : `Added ${r.added} demo work orders for ${u.name}.`);
  const tpm = await seedTpmDemo(conn.db, { id: u.id, name: u.name });
  console.log(tpm.skipped ? "The demo TPM tickets are there already." : `Added ${tpm.added} demo TPM tickets (4 open for ${u.name}).`);
  const pm = await seedPmDemo(conn.db, { id: u.id, name: u.name });
  console.log(pm.skipped ? "The demo PM tickets are there already." : `Added ${pm.added} demo PM tickets (9 open for ${u.name}).`);
} else if (cmd === "seed-pm") {
  // npm run maint:seed-pm -- <email> --host <neon-host>: only the demo PM tickets (screen 01), for that technician.
  const i = process.argv.indexOf("--host");
  const host = i > 0 ? process.argv[i + 1] : undefined;
  const dbHost = new URL(process.env.DATABASE_URL!).hostname;
  if (!host || !dbHost.startsWith(host)) {
    console.error(`Refusing: give --host <neon-host> matching the database (${dbHost.split(".")[0]}).`);
    process.exit(1);
  }
  const u = email ? await findUser(conn.db, normalizeEmail(email)) : null;
  if (!u || u.role !== "maintenance_technician") {
    console.error("Use npm run maint:seed-pm -- <email of a Maintenance Technician> --host <neon-host>.");
    process.exit(1);
  }
  const pm = await seedPmDemo(conn.db, { id: u.id, name: u.name });
  console.log(`Database host: ${dbHost.split(".")[0]}.`);
  console.log(pm.skipped ? "The demo PM tickets are there already. Reset demo starts them over." : `Added ${pm.added} demo PM tickets (9 open for ${u.name}).`);
} else if (cmd === "seed-pdm") {
  // npm run maint:seed-pdm -- <email> --host <neon-host>: the PdM checksheets, sensors, readings and demo tickets (screen 01).
  const i = process.argv.indexOf("--host");
  const host = i > 0 ? process.argv[i + 1] : undefined;
  const dbHost = new URL(process.env.DATABASE_URL!).hostname;
  if (!host || !dbHost.startsWith(host)) {
    console.error(`Refusing: give --host <neon-host> matching the database (${dbHost.split(".")[0]}).`);
    process.exit(1);
  }
  const u = email ? await findUser(conn.db, normalizeEmail(email)) : null;
  if (!u || u.role !== "maintenance_technician") {
    console.error("Use npm run maint:seed-pdm -- <email of a Maintenance Technician> --host <neon-host>.");
    process.exit(1);
  }
  const pdm = await seedPdmDemo(conn.db, { id: u.id, name: u.name });
  console.log(`Database host: ${dbHost.split(".")[0]}.`);
  console.log(pdm.skipped ? "Checksheets and sensors written. The demo PdM tickets are there already; Reset demo starts them over." : `Added ${pdm.added} demo PdM tickets (7 open for ${u.name}) and ${pdm.readings} readings.`);
} else if (cmd === "clear") {
  console.log(`Removed ${await clearMaintenanceDemo(conn.db)} demo work orders. Real repairs are untouched.`);
  console.log(`Removed ${await clearTpmDemo(conn.db)} demo TPM tickets. Real tickets are untouched.`);
} else {
  console.error("Use npm run maint:seed -- <email>, npm run maint:seed-pm -- <email> --host <neon-host>, npm run maint:seed-pdm -- <email> --host <neon-host> or npm run maint:clear.");
  process.exitCode = 1;
}
