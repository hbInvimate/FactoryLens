// "Reset demo" in the user box: every maintenance row marked demo (is_sample) is deleted and added again as the seed
// adds it, so the demo starts over: TPM-1184 HU-2 open again, 4 open and 60 closed TPM tickets, 3 open breakdown
// tickets, the finished demo repairs, the PM tickets (9 open, 56 finished) and the PdM tickets and readings. Rows not marked demo, the machines and the checklists are not touched.
import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";
import { ActionError, maintDb } from "./server";
import { seedOpenBreakdownTickets, seedRepairHistory } from "./seed";
import { clearPdmDemo, seedPdmDemo } from "./pdmSeed";
import { seedPmDemo } from "./pmSeed";
import { seedTpmDemo } from "./tpmSeed";

type Person = { id: string; name: string };

/** The active Maintenance Technician behind one of these demo rows, if any. */
async function ownerOf(db: AnyDb, tpmId: string, repairId: string): Promise<Person | null> {
  const [[a], [b]] = await Promise.all([
    db.select({ id: t.mntTpmTickets.userId }).from(t.mntTpmTickets).where(and(eq(t.mntTpmTickets.id, tpmId), eq(t.mntTpmTickets.isSample, true))),
    db.select({ id: t.mntRepairs.userId }).from(t.mntRepairs).where(and(eq(t.mntRepairs.id, repairId), eq(t.mntRepairs.isSample, true))),
  ]);
  const ids = [a?.id, b?.id].filter((x): x is string => !!x);
  if (!ids.length) return null;
  const people = await db
    .select({ id: t.users.id, name: t.users.name })
    .from(t.users)
    .where(and(inArray(t.users.id, ids), eq(t.users.role, "maintenance_technician"), eq(t.users.disabled, false)));
  return people.find((p) => p.id === ids[0]) ?? people[0] ?? null;
}

/** Who gets the demo tickets: whoever has them now, else the first Maintenance Technician. Plus the second one. */
export async function demoPeople(db: AnyDb): Promise<{ tech: Person; second: Person | undefined }> {
  const tech =
    (await ownerOf(db, "tpm-demo-1184", "mnt-demo-002")) ??
    (
      await db
        .select({ id: t.users.id, name: t.users.name })
        .from(t.users)
        .where(and(eq(t.users.role, "maintenance_technician"), eq(t.users.disabled, false)))
        .orderBy(asc(t.users.createdAt))
        .limit(1)
    )[0];
  if (!tech) throw new ActionError("There is no Maintenance Technician to give the demo tickets to.");
  const second = await ownerOf(db, "tpm-demo-1185", "mnt-demo-201");
  return { tech, second: second && second.id !== tech.id ? second : undefined };
}

/** Deletes the demo rows and adds them again. The demo tickets stay with the technician who had them. */
export async function resetDemo(now = Date.now()): Promise<void> {
  const db = await maintDb();
  const { tech, second } = await demoPeople(db);
  // Only rows marked demo; their answers, tags, steps and lock-out points go with them.
  await db.delete(t.mntTpmTickets).where(eq(t.mntTpmTickets.isSample, true));
  await db.delete(t.mntRepairs).where(eq(t.mntRepairs.isSample, true));
  await db.delete(t.mntPmTickets).where(eq(t.mntPmTickets.isSample, true));
  await clearPdmDemo(db);

  await seedRepairHistory(db, tech, now);
  await seedOpenBreakdownTickets(db, tech, now, second);
  await seedTpmDemo(db, tech, now, second);
  await seedPmDemo(db, tech, now, second);
  await seedPdmDemo(db, tech, now, second);
}

/** "Reset TPM demo": only the demo TPM tickets (with their answers and tags) go back to the start. */
export async function resetTpmDemo(now = Date.now()): Promise<void> {
  const db = await maintDb();
  const { tech, second } = await demoPeople(db);
  await db.delete(t.mntTpmTickets).where(eq(t.mntTpmTickets.isSample, true));
  await seedTpmDemo(db, tech, now, second);
}
