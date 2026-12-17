// Demo TPM data (screens docs/maintenance/tpm/screens 01 and 02), relative to `now`: the machines, the checklists
// and their steps, 60 closed tickets across the plant with their abnormality tags, and 4 open tickets assigned to
// one Maintenance Technician. Every ticket is is_sample; clearing removes only those (and their tags).
import { eq } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";
import { shiftOf } from "@/lib/shifts";
import { answersFor, insertChunks, questionsOf } from "./demoAnswers";

const MIN = 60_000;
const HOUR = 60 * MIN;

/** The machines on the TPM screens. Added once; left in place by clearing (repairs may point at them). */
const ASSETS = [
  { id: "mp-3", name: "Mechanical press MP-3", shortName: "MP-3", unit: "MP-3", area: "Press shop" },
  { id: "mp-5", name: "Mechanical press MP-5", shortName: "MP-5", unit: "MP-5", area: "Press shop" },
  { id: "tp-1", name: "Transfer press TP-1", shortName: "TP-1", unit: "TP-1", area: "Press shop" },
  { id: "hu-1", name: "Hydraulic press HU-1 (Cold press 1)", shortName: "HU-1", unit: "HU-1", area: "Press shop" },
  { id: "hu-2", name: "Hydraulic press HU-2 (Cold press 2)", shortName: "HU-2", unit: "HU-2", area: "Press shop" },
  { id: "hu-3", name: "Hydraulic press HU-3 (Cold press 3)", shortName: "HU-3", unit: "HU-3", area: "Press shop" },
  { id: "as-1", name: "Assembly station AS-1", shortName: "AS-1", unit: "AS-1", area: "Assembly" },
  { id: "as-2", name: "Assembly station AS-2", shortName: "AS-2", unit: "AS-2", area: "Assembly" },
  { id: "as-4", name: "Assembly station AS-4", shortName: "AS-4", unit: "AS-4", area: "Assembly" },
  { id: "as-6", name: "Assembly station AS-6", shortName: "AS-6", unit: "AS-6", area: "Assembly" },
  { id: "wc-2", name: "Robot weld cell WC-2", shortName: "WC-2", unit: "WC-2", area: "Body shop" },
  { id: "wc-4", name: "Robot weld cell WC-4", shortName: "WC-4", unit: "WC-4", area: "Body shop" },
  { id: "lc-1", name: "Laser cutter LC-1", shortName: "LC-1", unit: "LC-1", area: "Laser cell" },
  { id: "lc-2", name: "Laser cutter LC-2", shortName: "LC-2", unit: "LC-2", area: "Laser cell" },
] as const;
type AssetId = (typeof ASSETS)[number]["id"];

const STEPS = ["Prepare & safety", "Lock-out", "Clean & inspect", "Hydraulic checks", "Lubricate", "Restart & run checks", "Tags & close"];
const LOCKOUT = ["Main isolator", "Hydraulic pump motor", "Accumulator dump valve", "Pneumatic supply"];

/** Checklists: which steps they have (from STEPS, by index) and whether there is a lock-out step. */
const CHECKLISTS = [
  { id: "tpm-hu", code: "TPM-HU-2", revision: "B", name: "Daily TPM", cadence: "daily", steps: [0, 1, 2, 3, 4, 5, 6] },
  { id: "tpm-press", code: "TPM-PRESS", revision: "A", name: "Daily TPM", cadence: "daily", steps: [0, 1, 2, 3, 4, 5, 6] },
  { id: "tpm-weld", code: "TPM-WELD", revision: "A", name: "Daily TPM", cadence: "daily", steps: [0, 1, 2, 3, 4, 5, 6] },
  { id: "tpm-laser", code: "TPM-LASER", revision: "A", name: "Daily TPM", cadence: "daily", steps: [0, 2, 3, 4, 5, 6] },
  { id: "tpm-assembly", code: "TPM-ASSY", revision: "A", name: "Shift TPM", cadence: "shift", steps: [0, 2, 4, 5, 6] },
] as const;

const checklistFor = (asset: AssetId) =>
  asset.startsWith("hu") ? "tpm-hu" : asset.startsWith("mp") || asset.startsWith("tp") ? "tpm-press" : asset.startsWith("wc") ? "tpm-weld" : asset.startsWith("lc") ? "tpm-laser" : "tpm-assembly";
const stepCount = (checklistId: string) => CHECKLISTS.find((c) => c.id === checklistId)!.steps.length;

type Q = Omit<typeof t.mntTpmChecklistQuestions.$inferInsert, "checklistId" | "step" | "n">;
const yesNo = (label: string, shortLabel: string, o: Partial<Q> = {}): Q => ({ label, shortLabel, kind: "yes_no", options: ["Yes", "No"], ...o });
const done = (label: string, shortLabel: string, o: Partial<Q> = {}): Q => ({ label, shortLabel, kind: "done", options: ["Done"], ...o });
const choice = (label: string, shortLabel: string, options: string[], o: Partial<Q> = {}): Q => ({ label, shortLabel, kind: "choice", options, ...o });
const reading = (label: string, shortLabel: string, unit: string, min: number, max: number, o: Partial<Q> = {}): Q => ({ label, shortLabel, kind: "number", unit, min, max, ...o });
const SAFETY = { safety: true };

/**
 * The Daily TPM checklist for the hydraulic stamping press HU-2, guide TPM-HU-2 rev B: exactly the PDF checklist
 * (TPM_Checklist_Hydraulic_Press_HU-2.pdf). `abnormal`: the answers that ask for a photo and add a tag.
 */
const HU_STEPS: { phase: string; title: string; intro: string; questions: Q[] }[] = [
  {
    phase: "Prepare & safety",
    title: "Prepare the press and the area",
    intro: "Check the area before touching the press.",
    questions: [
      yesNo("PPE on: safety glasses, gloves, safety shoes", "PPE", SAFETY),
      yesNo("Press operator and shift lead told TPM is starting", "Operator told"),
      yesNo("Die area clear, no parts left in the die", "Die area clear", SAFETY),
      yesNo("Ram stopped at top dead centre", "Ram at TDC", SAFETY),
      yesNo("Ram safety blocks fitted under the slide", "Safety blocks", { ...SAFETY, hint: "Stops the ram from coming down while you work" }),
    ],
  },
  {
    phase: "Lock-out",
    title: "Lock out all energy",
    intro: "4 lock-out points. Every point confirmed before cleaning.",
    questions: [
      yesNo("Main electrical isolator off · lock + tag fitted", "Electrical", { ...SAFETY, hint: "Point 1 · cabinet E1" }),
      yesNo("Hydraulic pump motor isolated · lock + tag", "Pump", { ...SAFETY, hint: "Point 2" }),
      reading("Accumulator pressure bled down", "Accumulator 0 bar", "bar", 0, 0, { ...SAFETY, hint: "Point 3 · must read 0 bar" }),
      yesNo("Pneumatic supply valve closed · lock + tag", "Air", { ...SAFETY, hint: "Point 4 · cushion air" }),
      yesNo("Try-start done: press does not move", "Try-start", SAFETY),
    ],
  },
  {
    phase: "Clean & inspect",
    title: "Clean and inspect while cleaning",
    intro: "Look for leaks, cracks and loose parts. Photo every finding.",
    questions: [
      done("Bolster and die area cleaned", "Bolster", { hint: "Remove slugs and scrap" }),
      done("Slide guides / gibs cleaned", "Guides"),
      choice("Hydraulic hoses: any leak or weeping?", "Hoses", ["No leak", "Leak found"], { hint: "If leak: photo + abnormality tag", abnormal: ["Leak found"] }),
      yesNo("Bolts on die clamps tight", "Clamp bolts"),
      yesNo("Any cracks on bolster or slide?", "Cracks", { hint: "If yes: photo + tag", abnormal: ["Yes"] }),
    ],
  },
  {
    phase: "Hydraulic checks",
    title: "Hydraulic checks (machine off)",
    intro: "Read the gauges and sight glass while locked out.",
    questions: [
      choice("Oil level in sight glass", "Oil level", ["Between min and max", "Low"]),
      choice("Oil colour", "Oil colour", ["Clear amber", "Milky", "Dark"]),
      choice("Return filter indicator", "Filter", ["Green", "Red"]),
      reading("Oil tank temperature", "Tank temp", "°C", 20, 55, { hint: "Limit 20–55 °C" }),
      yesNo("Cooler fins clean", "Cooler"),
    ],
  },
  {
    phase: "Lubricate",
    title: "Lubricate",
    intro: "Follow the lube chart. Use the grease named on each point.",
    questions: [
      done("Slide guide points (8) greased", "Slide guides", { hint: "Grease type on the chart" }),
      choice("Central lube reservoir level", "Reservoir", ["OK", "Topped up", "Empty"]),
      yesNo("Lube lines: none broken or blocked", "Lube lines"),
      done("Excess grease wiped off", "Wiped"),
    ],
  },
  {
    phase: "Restart & run checks",
    title: "Remove lock-out and run checks",
    intro: "Remove locks in reverse order, remove blocks, run with no part.",
    questions: [
      yesNo("Safety blocks removed, area clear of people", "Blocks removed", SAFETY),
      yesNo("All locks and tags removed by the person who fitted them", "Locks removed", SAFETY),
      reading("System pressure at idle", "Pressure", "bar", 170, 190, { hint: "Range 170–190 bar" }),
      choice("E-stop test: press stops", "E-stop", ["Pass", "Fail"], SAFETY),
      choice("Light curtain test: press stops", "Light curtain", ["Pass", "Fail"], SAFETY),
      choice("Two-hand control test", "Two-hand", ["Pass", "Fail"], SAFETY),
      yesNo("Unusual noise or vibration?", "Noise"),
    ],
  },
  {
    phase: "Tags & close",
    title: "Tags and close",
    intro: "Red tag = maintenance repair needed.",
    questions: [
      yesNo("All abnormality tags written in the table below", "Tags written"),
      yesNo("Repair ticket created for each red tag", "Repair tickets", { hint: "Ticket no. shown on each tag" }),
      yesNo("Press safe to run until repair?", "Safe to run", { ...SAFETY, hint: "If No: stop the press and tell the shift lead" }),
      yesNo("Press handed back to operator", "Handed back"),
    ],
  },
];

/** The checklists, their steps and (for HU-2) their questions. Reference data: safe to run twice. */
export async function ensureTpmChecklists(db: AnyDb): Promise<void> {
  await db.insert(t.mntAssets).values(ASSETS.map((a) => ({ ...a }))).onConflictDoNothing();
  await db
    .insert(t.mntTpmChecklists)
    .values(CHECKLISTS.map((c) => ({ id: c.id, code: c.code, revision: c.revision, name: c.name, cadence: c.cadence, assetId: c.id === "tpm-hu" ? "hu-2" : null })))
    .onConflictDoNothing();
  await db
    .insert(t.mntTpmChecklistSteps)
    .values(
      CHECKLISTS.flatMap((c) =>
        c.steps.map((s, i) => {
          const hu = c.id === "tpm-hu" ? HU_STEPS[s] : null;
          return { checklistId: c.id, n: i + 1, phase: STEPS[s], title: hu?.title ?? STEPS[s], intro: hu?.intro ?? "", kind: s === 1 ? "lockout" : "questions", points: s === 1 ? LOCKOUT : [] };
        }),
      ),
    )
    .onConflictDoNothing();
  await db
    .insert(t.mntTpmChecklistQuestions)
    .values(HU_STEPS.flatMap((st, i) => st.questions.map((q, j) => ({ ...q, checklistId: "tpm-hu", step: i + 1, n: j + 1 }))))
    .onConflictDoNothing();
}

/** Tags found on closed tickets, cycled through: none, or one or two. Red = repair by maintenance, white = fixed in TPM. */
const TAGS: { colour: "red" | "white"; text: string; step: number }[][] = [
  [],
  [],
  [{ colour: "white", text: "loose guard bolt", step: 3 }],
  [],
  [{ colour: "red", text: "light curtain fault", step: 6 }],
  [{ colour: "white", text: "filter", step: 4 }, { colour: "white", text: "lube line", step: 5 }],
  [],
  [{ colour: "white", text: "coolant low", step: 4 }],
  [{ colour: "white", text: "lens dirty", step: 3 }],
  [{ colour: "white", text: "oil weep at hose", step: 3 }],
  [],
  [],
];

const MACHINES: AssetId[] = ["mp-3", "as-1", "wc-4", "mp-5", "as-2", "hu-1", "tp-1", "as-4", "hu-2", "lc-1", "as-6", "hu-3", "lc-2", "wc-2", "mp-3", "as-1", "wc-4", "mp-5"];
const PEOPLE = ["A. Kumar", "R. Okafor", "S. Haddad", "J. Silva", "L. Chen", "P. Ramos", "M. Novak", "D. Weber"];
const area = (id: AssetId) => ASSETS.find((a) => a.id === id)!.area;

/** `second`: another Maintenance Technician, who gets one open HU-2 ticket (TPM-1185). */
export async function seedTpmDemo(db: AnyDb, tech: { id: string; name: string }, now = Date.now(), second?: { id: string; name: string }): Promise<{ added: number; skipped: boolean }> {
  const [has] = await db.select({ id: t.mntTpmTickets.id }).from(t.mntTpmTickets).where(eq(t.mntTpmTickets.isSample, true)).limit(1);
  if (has) return { added: 0, skipped: true };

  await ensureTpmChecklists(db);

  type Ticket = typeof t.mntTpmTickets.$inferInsert;
  type Tag = typeof t.mntTpmTags.$inferInsert;
  const tickets: Ticket[] = [];
  const tags: Tag[] = [];

  // 60 closed tickets, TPM-1180 (most recent, about 8 hours ago) back to TPM-1121, roughly 8 to 16 hours apart.
  let at = now - 8 * HOUR;
  for (let i = 0; i < 60; i++) {
    const no = 1180 - i;
    const asset = MACHINES[i % MACHINES.length];
    const checklistId = checklistFor(asset);
    const minutes = 18 + ((i * 7) % 27);
    const id = `tpm-demo-${no}`;
    const created = new Date(at);
    const steps = stepCount(checklistId);
    tickets.push({
      id,
      ticketNo: `TPM-${no}`,
      assetId: asset,
      area: area(asset),
      shift: shiftOf(created),
      checklistId,
      userId: null,
      technicianName: PEOPLE[i % PEOPLE.length],
      status: "closed",
      currentStep: steps,
      stepsDone: steps,
      createdAt: created,
      startedAt: created,
      closedAt: new Date(at + minutes * MIN),
      durationSeconds: minutes * 60,
      isSample: true,
      updatedAt: new Date(at + minutes * MIN),
    });
    TAGS[i % TAGS.length].forEach((g, j) =>
      tags.push({ id: `${id}-tag-${j + 1}`, ticketId: id, n: j + 1, colour: g.colour, text: g.text, step: Math.min(g.step, steps), photos: [] }),
    );
    at -= (8 + ((i * 5) % 9)) * HOUR;
  }

  // 4 open tickets for this technician: three from this shift's start, one paused at step 3 since last night.
  const open: { no: number; asset: AssetId; ago: number; paused?: boolean; who?: { id: string; name: string } }[] = [
    ...(second ? [{ no: 1185, asset: "hu-2" as const, ago: 9 * MIN, who: second }] : []),
    { no: 1184, asset: "hu-2", ago: 10 * MIN },
    { no: 1183, asset: "lc-1", ago: 12 * MIN },
    { no: 1182, asset: "as-4", ago: 12 * MIN + 30_000 },
    { no: 1181, asset: "mp-5", ago: 8 * HOUR, paused: true },
  ];
  for (const o of open) {
    const created = new Date(now - o.ago);
    const checklistId = checklistFor(o.asset);
    tickets.push({
      id: `tpm-demo-${o.no}`,
      ticketNo: `TPM-${o.no}`,
      assetId: o.asset,
      area: area(o.asset),
      shift: shiftOf(created),
      checklistId,
      userId: (o.who ?? tech).id,
      technicianName: (o.who ?? tech).name,
      status: o.paused ? "paused" : "not_started",
      currentStep: o.paused ? 3 : 1,
      stepsDone: o.paused ? 2 : 0,
      pauses: o.paused ? [{ from: created.getTime() + 15 * MIN, to: null }] : [],
      createdAt: created,
      startedAt: o.paused ? created : null,
      isSample: true,
      updatedAt: created,
    });
  }

  await db.insert(t.mntTpmTickets).values(tickets);
  if (tags.length) await db.insert(t.mntTpmTags).values(tags);
  // The closed tickets' answers (Compliance ring): all passed, except one question left out on every 4th ticket whose
  // checklist has questions.
  const closedTickets = tickets.filter((x) => x.status === "closed");
  const questions = await questionsOf(db, [...new Set(closedTickets.map((x) => x.checklistId))]);
  let asked = 0;
  const answers = closedTickets.flatMap((x) => {
    const qs = questions.filter((q) => q.checklistId === x.checklistId);
    return answersFor(x.id!, qs, x.closedAt as Date, qs.length > 0 && asked++ % 4 === 1);
  });
  await insertChunks(answers, (c) => db.insert(t.mntTpmAnswers).values(c));
  return { added: tickets.length, skipped: false };
}

/** Removes the demo TPM tickets (and their answers and tags). Real tickets, the machines and the checklists stay. */
export async function clearTpmDemo(db: AnyDb): Promise<number> {
  const gone = await db.delete(t.mntTpmTickets).where(eq(t.mntTpmTickets.isSample, true)).returning({ id: t.mntTpmTickets.id });
  return gone.length;
}
