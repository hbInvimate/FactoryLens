// The two PM checklists, exactly from docs/maintenance/pm/PM_Checklists_Presses_and_Assembly_Lines.pdf:
// PM-HU rev C (hydraulic presses HU-1/2/3) and PM-AL rev B (assembly lines AL-1/2, stations ST-10 to ST-50).
// Stored in the checklist tables (mnt_tpm_checklists with kind = "pm", its steps and questions).
//
// "Applies to" (the PDF's table) is each step's `appliesTo`: the PM types that run it; empty = every type.
//   Presses: Monthly 1, 2, 4, 6, 7 · 500 h + step 3 · 6-monthly + step 5 · 2,000 h: step 3 with a full oil change.
//   Lines:   Weekly 1, 3, 4, 7 · Monthly all 7 · Quarterly all 7 + gun force calibration certificate.
// Two questions depend on the PM type within a step; QUESTION_TYPES says which (lib/maintenance/pmModel.ts).
import { inArray } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";

type Q = Omit<typeof t.mntTpmChecklistQuestions.$inferInsert, "checklistId" | "step" | "n">;
const yesNo = (label: string, shortLabel: string, o: Partial<Q> = {}): Q => ({ label, shortLabel, kind: "yes_no", options: ["Yes", "No"], ...o });
const done = (label: string, shortLabel: string, o: Partial<Q> = {}): Q => ({ label, shortLabel, kind: "done", options: ["Done"], ...o });
const choice = (label: string, shortLabel: string, options: string[], o: Partial<Q> = {}): Q => ({ label, shortLabel, kind: "choice", options, ...o });
const passFail = (label: string, shortLabel: string, o: Partial<Q> = {}): Q => choice(label, shortLabel, ["Pass", "Fail"], o);
const reading = (label: string, shortLabel: string, unit: string, min: number | null, max: number | null, o: Partial<Q> = {}): Q => ({ label, shortLabel, kind: "number", unit, min, max, ...o });
const SAFETY = { safety: true };

interface StepDef {
  phase: string;
  title: string;
  intro?: string;
  appliesTo?: string[];
  points?: string[];
  station?: string;
  questions: Q[];
}

const MONTHLY_UP = ["monthly", "quarterly"];

const HU: StepDef[] = [
  {
    phase: "Prepare & parts",
    title: "Prepare and check parts",
    intro: "Ticket opened by scanning the press. Downtime slot confirmed with production.",
    questions: [
      yesNo("Production lead told, press handed over", "Handed over"),
      yesNo("Parts kit collected: return filter, oil sample kit, oil, grease", "Parts kit", { hint: "Scan kit label" }),
      yesNo("PPE on: safety glasses, gloves, safety shoes", "PPE", SAFETY),
      yesNo("Die area clear, ram at top dead centre, safety blocks fitted", "Die area & blocks", SAFETY),
    ],
  },
  {
    phase: "Lock-out",
    title: "Lock out all energy",
    intro: "4 lock-out points, same as TPM.",
    points: ["Electrical isolator", "Pump motor", "Accumulator", "Air supply"],
    questions: [
      yesNo("Electrical isolator · pump motor · air supply locked + tagged", "Locks + tags", { ...SAFETY, hint: "Points 1, 2, 4" }),
      reading("Accumulator bled down", "Accumulator 0 bar", "bar", 0, 0, { ...SAFETY, hint: "Must read 0 bar" }),
      yesNo("Try-start: press does not move", "Try-start", SAFETY),
    ],
  },
  {
    phase: "Filter & oil",
    title: "Change the return filter and sample the oil",
    intro: "Press is locked out (step 2). Catch tray under the filter housing.",
    appliesTo: ["500h", "2000h"],
    questions: [
      done("Return filter element replaced", "Filter replaced", { hint: "Part HF-R-25 from the kit · old element kept for inspection" }),
      choice("Old filter: metal particles or debris visible?", "Debris check", ["No", "Yes"], { hint: "If yes: photo + oil lab sample marked urgent" }),
      done("Oil sample taken from the sample valve", "Oil sample", { hint: "Bottle label: scan it" }),
      reading("Oil topped up", "Top-up", "L", null, null, { hint: "ISO VG 46 · log litres" }),
      reading("Full oil change: tank drained, flushed and refilled", "Oil change", "L", null, null, { hint: "ISO VG 46 · log litres" }),
      choice("Breather filter on tank", "Breather", ["OK", "Replaced"]),
    ],
  },
  {
    phase: "Grease & inspect",
    title: "Grease and inspect",
    questions: [
      done("Slide guides / gibs greased (8 points)", "Guides greased", { hint: "EP2 grease" }),
      yesNo("Hoses: date codes within life, no cracks or bulges", "Hoses", { hint: "Over 6 years old = replace" }),
      yesNo("Cylinder rod: no scoring, no seal leak", "Cylinder rod"),
      reading("Cylinder mounting bolts torqued", "Bolt torque", "Nm", null, null, { hint: "Spec on the plan" }),
      yesNo("Electrical cabinet: fans and filters clean", "Cabinet"),
    ],
  },
  {
    phase: "Valves & accumulator",
    title: "Valves and accumulator",
    intro: "Every 6 months only (skip on monthly PM).",
    appliesTo: ["6month"],
    questions: [
      reading("Accumulator nitrogen pre-charge", "Pre-charge", "bar", 85, 95, { hint: "Spec 90 bar ± 5" }),
      reading("Relief valve setting checked", "Relief valve", "bar", 195, 205, { ...SAFETY, hint: "Spec 200 bar" }),
      yesNo("Valve block: no leaks", "Valve block"),
    ],
  },
  {
    phase: "Restart & test",
    title: "Remove lock-out, restart and test",
    intro: "Remove locks in reverse order. Run 15 min with no part.",
    questions: [
      yesNo("Safety blocks removed, area clear", "Blocks removed", SAFETY),
      yesNo("All locks removed by whoever fitted them", "Locks removed", SAFETY),
      reading("System pressure at idle", "Idle pressure", "bar", 170, 190, { hint: "Range 170–190 bar" }),
      reading("Oil temperature after 15 min", "Oil temp", "°C", null, 55, { hint: "Max 55 °C" }),
      passFail("E-stop / light curtain / two-hand control", "Safety controls", SAFETY),
      yesNo("No leaks at filter housing or hoses under pressure", "No leak"),
    ],
  },
  {
    phase: "Parts & close",
    title: "Parts and close",
    intro: "Next due date is set when the ticket closes. A bigger problem becomes a repair ticket; the PM still closes.",
    questions: [
      yesNo("Parts used match the kit (unused parts returned)", "Parts match"),
      reading("Hour counter at close", "Hour counter", "h", null, null),
      choice("Problem found that needs a repair ticket?", "Problem found", ["No", "Yes"], { hint: "If yes: create the repair ticket here" }),
      yesNo("Press handed back to production", "Handed back"),
    ],
  },
];

/** One spot-weld station: the same checks for both guns (PDF step 3, repeated for ST-30). */
function weldStation(station: string, a: string, b: string, phase: string): StepDef {
  return {
    phase,
    title: `Two robot spot-weld guns: ${a} and ${b}`,
    intro: "Robots at home position · cell gate open · your lock on the cell isolator (step 1).",
    station,
    questions: [
      done(`Electrode caps replaced on ${a} and ${b}`, "Caps replaced", { hint: "4 caps · count logged against cap life (welds since last change)" }),
      choice("Tip dresser blade condition", "Tip dresser", ["OK", "Replaced"]),
      reading(`Cooling water flow at gun ${a}`, `Water flow ${a}`, "L/min", 6, null, { hint: "min 6 L/min" }),
      reading(`Cooling water flow at gun ${b}`, `Water flow ${b}`, "L/min", 6, null, { hint: "min 6 L/min" }),
      reading(`Gun force check ${a} (force gauge)`, `Gun force ${a}`, "kN", 3.04, 3.36, { hint: "3.2 kN ± 5%" }),
      reading(`Gun force check ${b} (force gauge)`, `Gun force ${b}`, "kN", 3.04, 3.36, { hint: "3.2 kN ± 5%" }),
      yesNo("Dress pack cables: no wear, kinks or leaks", "Dress pack"),
      yesNo("Shunt / secondary cable: no fraying", "Shunt", { ...SAFETY, hint: "Frayed shunt = replace before restart" }),
      done("Gun force calibration certificate updated", "Calibration cert"),
    ],
  };
}

const AL: StepDef[] = [
  {
    phase: "Prepare & lock-out",
    title: "Prepare and lock out the line",
    intro: "Line stop booked at shift change.",
    points: ["Line isolator", "Cell gates"],
    questions: [
      yesNo("Line lead told, line stopped", "Line stopped"),
      yesNo("Parts kit collected: weld caps, tip-dresser blades, spare shunt", "Parts kit"),
      yesNo("All robots at home position", "Robots home", SAFETY),
      yesNo("Line isolator + each cell gate: lock + tag fitted", "Locks + tags", SAFETY),
      yesNo("Try-start: robots and conveyor do not move", "Try-start", SAFETY),
    ],
  },
  {
    phase: "ST-10 Load & clamp",
    title: "ST-10 load and clamp",
    intro: "Manual load station, pneumatic clamps.",
    appliesTo: MONTHLY_UP,
    station: "ST-10",
    questions: [
      yesNo("Clamps and locating pins: no wear or play", "Clamps & pins"),
      reading("Clamp air pressure", "Clamp air", "bar", 5.5, 6.5, { hint: "Spec 5.5–6.5 bar" }),
      done("Weld spatter cleaned off fixture", "Spatter cleaned"),
      passFail("Part-present sensors working", "Sensors"),
    ],
  },
  weldStation("ST-20", "R21", "R22", "ST-20 Spot weld 1"),
  weldStation("ST-30", "R31", "R32", "ST-30 Spot weld 2"),
  {
    phase: "ST-40 Stud weld",
    title: "ST-40 stud weld",
    appliesTo: MONTHLY_UP,
    station: "ST-40",
    questions: [
      yesNo("Stud gun chuck and collet: no wear", "Chuck & collet"),
      done("Stud feeder: clean, no jammed studs", "Feeder clean"),
      yesNo("Earth clamp and cable: tight, no damage", "Earth clamp", SAFETY),
      yesNo("Stud weld settings match the plan", "Settings"),
    ],
  },
  {
    phase: "ST-50 Inspect & unload",
    title: "ST-50 inspect and unload",
    appliesTo: MONTHLY_UP,
    station: "ST-50",
    questions: [
      passFail("Vision camera lens clean, calibration target OK", "Vision camera"),
      yesNo("Unload gripper: pads and sensors OK", "Gripper"),
      passFail("Light curtains and gate switches on all 5 stations", "Light curtains", SAFETY),
    ],
  },
  {
    phase: "Test welds & close",
    title: "Test welds and close",
    intro: "Remove locks in reverse order, run test cycle.",
    questions: [
      yesNo("All locks removed by whoever fitted them", "Locks removed", SAFETY),
      passFail("Test coupon welded per gun, peel / chisel test", "Test welds"),
      passFail("Weld current within ±5% of setpoint (weld controller)", "Weld current"),
      choice("Problem found that needs a repair ticket?", "Problem found", ["No", "Yes"], { hint: "If yes: create the repair ticket here" }),
      yesNo("Line handed back to production", "Handed back"),
    ],
  },
];

export const PM_CHECKLISTS = [
  { id: "pm-hu", code: "PM-HU", revision: "C", name: "Preventive maintenance · Hydraulic press", steps: HU },
  { id: "pm-al", code: "PM-AL", revision: "B", name: "Preventive maintenance · Assembly line, 5 stations", steps: AL },
] as const;

const STATIONS = AL.map((s) => s.station).filter((s): s is string => !!s);

/**
 * Writes the two PM checklists: the checklist rows, every step (updated in place) and every question (replaced).
 * Safe to run again. Answers point at step and question numbers, which stay the same.
 */
export async function ensurePmChecklists(db: AnyDb): Promise<void> {
  await db
    .insert(t.mntTpmChecklists)
    .values(PM_CHECKLISTS.map((c) => ({ id: c.id, code: c.code, revision: c.revision, name: c.name, assetId: null, cadence: "planned", kind: "pm" })))
    .onConflictDoNothing();
  for (const c of PM_CHECKLISTS) {
    for (const [i, s] of c.steps.entries()) {
      const row = {
        phase: s.phase,
        title: s.title,
        intro: s.intro ?? "",
        kind: s.points ? "lockout" : "questions",
        points: s.points ?? [],
        appliesTo: s.appliesTo ?? [],
        // The station row shows on every station step of the line.
        stations: s.station ? STATIONS : [],
      };
      await db
        .insert(t.mntTpmChecklistSteps)
        .values({ checklistId: c.id, n: i + 1, ...row })
        .onConflictDoUpdate({ target: [t.mntTpmChecklistSteps.checklistId, t.mntTpmChecklistSteps.n], set: row });
    }
  }
  await db.delete(t.mntTpmChecklistQuestions).where(inArray(t.mntTpmChecklistQuestions.checklistId, PM_CHECKLISTS.map((c) => c.id)));
  await db.insert(t.mntTpmChecklistQuestions).values(
    PM_CHECKLISTS.flatMap((c) =>
      c.steps.flatMap((s, i) => s.questions.map((q, j) => ({ ...q, checklistId: c.id, step: i + 1, n: j + 1, station: s.station ?? null }))),
    ),
  );
}
