// The 12 predictive maintenance checksheets, exactly from
// docs/maintenance/pdm/PdM_Checksheets_Presses_and_Assembly_Lines.pdf: 6 for the hydraulic presses (HU-1/2/3) and
// 6 for the assembly lines (AL-1/2). Each has the same 5 steps: confirm the reading, make safe, find the cause, fix or
// plan the repair, verify and close. Stored in the checklist tables (mnt_tpm_checklists with kind = "pdm").
//
// Where the PDF asks for several numbers in one box (In ___ Out ___, L1 L2 L3, a particle code ___/___/___), each
// number is its own question. "Within +5% of baseline" readings are asked as "% vs baseline", so the app can check
// them. A step-5 reading must be back in range before the ticket closes (lib/maintenance/pdmModel.ts).
// Questions whose short label is "Repair ticket" create a Breakdown repair ticket on "Yes".
import { inArray } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";

type Q = Omit<typeof t.mntTpmChecklistQuestions.$inferInsert, "checklistId" | "step" | "n">;
const yesNo = (label: string, shortLabel: string, o: Partial<Q> = {}): Q => ({ label, shortLabel, kind: "yes_no", options: ["Yes", "No"], ...o });
/** A yes/no where "No" is the good answer ("Return line very hot?"). */
const noYes = (label: string, shortLabel: string, o: Partial<Q> = {}): Q => ({ label, shortLabel, kind: "choice", options: ["No", "Yes"], ...o });
const done = (label: string, shortLabel: string, o: Partial<Q> = {}): Q => ({ label, shortLabel, kind: "done", options: ["Done"], ...o });
const choice = (label: string, shortLabel: string, options: string[], o: Partial<Q> = {}): Q => ({ label, shortLabel, kind: "choice", options, ...o });
const passFail = (label: string, shortLabel: string, o: Partial<Q> = {}): Q => choice(label, shortLabel, ["Pass", "Fail"], o);
const reading = (label: string, shortLabel: string, unit: string, min: number | null = null, max: number | null = null, o: Partial<Q> = {}): Q => ({ label, shortLabel, kind: "number", unit, min, max, ...o });
/** "→ repair ticket": Yes creates a Breakdown repair ticket. */
const repair = (label: string): Q => choice(label, "Repair ticket", ["No", "Yes"], { hint: "If yes: create the repair ticket here" });
const SAFETY = { safety: true };

const PRESS_SAFE: Q[] = [
  yesNo("Production lead told, press stopped", "Press stopped"),
  yesNo("Lock-out: isolator, pump motor, air · lock + tag", "Lock-out", { ...SAFETY, hint: "Accumulator bled to 0 bar" }),
  yesNo("Try-start: press does not move", "Try-start", SAFETY),
];
const LINE_SAFE: Q[] = [
  yesNo("Line lead told, station stopped, robots at home", "Station stopped"),
  yesNo("Station isolator + cell gate: lock + tag", "Lock-out", SAFETY),
  yesNo("Try-start: robot and gun do not move", "Try-start", SAFETY),
];
const LOCKS_OFF = yesNo("Locks removed by whoever fitted them", "Locks removed", SAFETY);
const COUPON = passFail("Test coupon: peel / chisel test", "Test coupon");

interface Sheet {
  id: string;
  code: string;
  name: string;
  /** Intro of step 1 ("Never trust the sensor alone.") etc. come from INTROS. */
  steps: [Q[], Q[], Q[], Q[], Q[]];
}

const PHASES = ["Confirm the reading", "Make safe", "Inspect & find cause", "Fix or plan the repair", "Verify & close"];
const TITLES = ["Confirm the reading", "Make safe", "Inspect and find the cause", "Fix or plan the repair", "Verify and close"];
const INTROS = [
  "Never trust the sensor alone.",
  "",
  "",
  "Bigger job = repair ticket; this ticket stays open until it is fixed.",
  "Closing: the app records who did it (sign-in), the readings and the time. No signature.",
];

export const PDM_SHEETS: Sheet[] = [
  {
    id: "pdm-hu-vib",
    code: "PDM-HU-VIB",
    name: "Pump vibration high",
    steps: [
      [
        reading("Handheld vibration meter at pump drive end", "Drive end", "mm/s"),
        reading("Handheld at non-drive end", "Non-drive end", "mm/s"),
        reading("Bearing temperature (IR gun)", "Bearing temp", "°C", null, 70, { hint: "normal < 70 °C" }),
      ],
      PRESS_SAFE,
      [
        choice("Coupling insert (spider) condition", "Coupling insert", ["Good", "Worn"], { hint: "Photo if worn" }),
        reading("Motor–pump alignment", "Alignment", "mm", null, 0.05, { hint: "max 0.05 mm offset" }),
        yesNo("Mounting bolts tight", "Mounting bolts"),
        yesNo("Suction strainer clean, oil level OK (no cavitation)", "Strainer & oil"),
        choice("Bearing noise (stethoscope)", "Bearing noise", ["Normal", "Grinding", "Knocking"]),
      ],
      [done("Coupling insert replaced / re-aligned", "Insert / alignment"), done("Bolts torqued", "Bolts torqued"), repair("Bearing worn → repair ticket for pump rebuild")],
      [LOCKS_OFF, reading("Vibration after 15 min running", "Vibration after", "mm/s", null, 4.5, { hint: "must be below 4.5 mm/s" }), yesNo("Watch trend for 24 h, then close", "Trend watched")],
    ],
  },
  {
    id: "pdm-hu-tmp",
    code: "PDM-HU-TMP",
    name: "Oil temperature high",
    steps: [
      [
        reading("Tank thermometer reading", "Tank temp", "°C"),
        reading("IR reading at cooler inlet", "Cooler in", "°C", null, null, { hint: "difference in to out should be 5–10 °C" }),
        reading("IR reading at cooler outlet", "Cooler out", "°C"),
        reading("Ambient temperature near press", "Ambient", "°C"),
      ],
      [yesNo("Press can keep running while checking the cooler?", "Keep running", { ...SAFETY, hint: "If No: stop the press first. If oil > 60 °C: stop the press" })],
      [
        yesNo("Cooler fan running", "Fan"),
        yesNo("Cooler fins clean", "Fins"),
        yesNo("Cooling water valve open, flow OK", "Water valve"),
        choice("Oil level in sight glass", "Oil level", ["OK", "Low"]),
        noYes("Return line very hot (relief valve bypassing)?", "Return line"),
      ],
      [done("Fins cleaned / fan or valve fixed", "Fixed"), repair("Relief valve bypassing → repair ticket")],
      [reading("Oil temperature after 30 min running", "Temp after", "°C", null, 50, { hint: "must be below 50 °C" }), yesNo("Watch trend for 24 h, then close", "Trend watched")],
    ],
  },
  {
    id: "pdm-hu-dp",
    code: "PDM-HU-DP",
    name: "Filter pressure drop high (clogging fast)",
    steps: [
      [choice("Filter indicator colour", "Indicator", ["Green", "Red"]), reading("Filter pressure-drop gauge reading", "Gauge", "bar"), reading("Hours since last filter change", "Filter hours", "h")],
      PRESS_SAFE,
      [
        noYes("Old element: metal particles or debris?", "Old element", { hint: "Photo + keep the element" }),
        done("Oil sample taken", "Oil sample", { hint: "Mark urgent if metal found" }),
        choice("Tank breather filter OK", "Breather", ["OK", "Replace"]),
        noYes("Recent work on the press (dirt brought in)?", "Recent work"),
      ],
      [done("Filter element replaced", "Element replaced"), repair("Metal found → repair ticket to inspect pump and valves")],
      [LOCKS_OFF, reading("Pressure drop after restart", "ΔP after", "bar", null, 1.5, { hint: "must be below 1.5 bar" }), yesNo("Lab result back and normal before close", "Lab result")],
    ],
  },
  {
    id: "pdm-hu-prs",
    code: "PDM-HU-PRS",
    name: "Slow pressure build-up / longer cycle time",
    steps: [
      [reading("Time to full tonnage (stopwatch / PLC)", "Time to tonnage", "s", null, null, { hint: "baseline on the sheet" }), reading("System pressure at idle", "Idle pressure", "bar", 170, 190, { hint: "range 170–190 bar" })],
      [yesNo("Area clear for a pressure hold test with no part", "Area clear", SAFETY)],
      [
        reading("Pressure hold test: drop in 60 s", "Hold test", "bar", null, 10, { hint: "max 10 bar drop" }),
        reading("Relief valve setting", "Relief valve", "bar", 195, 205, { ...SAFETY, hint: "spec 200 bar" }),
        yesNo("Pump outlet pressure normal", "Pump outlet"),
        noYes("Cylinder seals: oil past the rod?", "Cylinder seals"),
      ],
      [done("Relief valve re-set (if out)", "Valve re-set"), repair("Internal leak or worn pump → repair ticket")],
      [reading("Time to full tonnage after fix, vs baseline", "Tonnage time", "%", null, 5, { hint: "within +5% of baseline" }), yesNo("Watch trend for 24 h, then close", "Trend watched")],
    ],
  },
  {
    id: "pdm-hu-iso",
    code: "PDM-HU-ISO",
    name: "Oil particle count rising",
    steps: [
      [
        done("Bottle sample taken for lab", "Lab sample"),
        reading("Online reading now: ISO code ≥4 µm", "Code ≥4 µm", ""),
        reading("Online reading now: ISO code ≥6 µm", "Code ≥6 µm", ""),
        reading("Online reading now: ISO code ≥14 µm", "Code ≥14 µm", ""),
      ],
      [yesNo("Press can keep running during checks", "Keep running", { ...SAFETY, hint: "If No: lock out first. Only lock out to change the filter" })],
      [
        yesNo("Return filter pressure drop normal", "Filter ΔP"),
        choice("Breather filter condition", "Breather", ["OK", "Replace"]),
        noYes("Tank lid / seals: open gaps?", "Lid & seals"),
        yesNo("Top-up oil was filtered when added?", "Top-up filtered"),
      ],
      [done("Kidney-loop filter cart connected", "Filter cart"), done("Breather / filter replaced", "Breather replaced"), repair("Lab shows wear metals → repair ticket for pump/valves")],
      [
        reading("Particle code after 48 h filtering: ≥4 µm", "After ≥4 µm", "", null, 17, { hint: "must reach 17/15/12" }),
        reading("Particle code after 48 h filtering: ≥6 µm", "After ≥6 µm", "", null, 15),
        reading("Particle code after 48 h filtering: ≥14 µm", "After ≥14 µm", "", null, 12),
        yesNo("Close when target reached", "Target reached"),
      ],
    ],
  },
  {
    id: "pdm-hu-amp",
    code: "PDM-HU-AMP",
    name: "Pump motor current high",
    steps: [
      [
        reading("Clamp meter: current L1", "Current L1", "A"),
        reading("Clamp meter: current L2", "Current L2", "A"),
        reading("Clamp meter: current L3", "Current L3", "A"),
        reading("Voltage unbalance between phases", "Voltage unbalance", "%", null, 2, { hint: "unbalance < 2%" }),
        reading("Motor body temperature (IR)", "Motor temp", "°C"),
      ],
      PRESS_SAFE,
      [
        reading("Motor–pump alignment", "Alignment", "mm", null, 0.05, { hint: "max 0.05 mm" }),
        choice("Coupling insert condition", "Coupling insert", ["Good", "Worn"]),
        noYes("Motor bearings: noise or play", "Motor bearings"),
        noYes("Terminal box: loose or burnt connections", "Terminal box", { ...SAFETY, hint: "If Yes: make safe and fix in step 4 before restart" }),
      ],
      [done("Connections tightened / insert replaced / re-aligned", "Fixed"), repair("Motor or pump worn → repair ticket")],
      [LOCKS_OFF, reading("Current after 15 min running, vs baseline", "Current after", "%", null, 5, { hint: "within +5% of baseline" }), yesNo("Watch trend for 24 h, then close", "Trend watched")],
    ],
  },
  {
    id: "pdm-al-exp",
    code: "PDM-AL-EXP",
    name: "Weld expulsion rate high",
    steps: [
      [reading("Expulsion % on controller for this gun", "Expulsion %", "%"), noYes("Spatter visible on parts from this station", "Spatter")],
      LINE_SAFE,
      [
        reading("Cap face size", "Cap face", "mm", 5.5, 6.5, { hint: "spec 6 mm ± 0.5" }),
        yesNo("Tip dresser cutting a clean face", "Tip dresser"),
        reading("Gun force (force gauge)", "Gun force", "kN", 3.04, 3.36, { hint: "3.2 kN ± 5%" }),
        choice("Part fit-up: gap between sheets", "Fit-up", ["OK", "Gap"]),
      ],
      [done("Caps replaced / dresser blade changed", "Caps / blade"), repair("Force or fit-up out → repair or quality ticket")],
      [LOCKS_OFF, COUPON, reading("Expulsion % over next 200 welds", "Expulsion after", "%", null, 1, { hint: "must be below 1%" })],
    ],
  },
  {
    id: "pdm-al-h2o",
    code: "PDM-AL-H2O",
    name: "Cooling water flow low",
    steps: [
      [
        reading("Handheld flowmeter at this gun", "Handheld flow", "L/min"),
        reading("Flow at the other gun on the same station", "Other gun", "L/min", null, null, { hint: "normal ~7.5" }),
        choice("Caps overheated (blue / burnt)?", "Cap condition", ["Normal", "Blue / burnt"]),
        choice("Hold parts welded since the alarm", "Parts held", ["Yes, parts held", "No"], { ...SAFETY, hint: "Tell the line lead" }),
      ],
      LINE_SAFE,
      [
        noYes("Hose kinked or crushed in the dress pack", "Hose"),
        noYes("Strainer / scale blocking", "Strainer"),
        noYes("Quick couplings leaking", "Couplings"),
        noYes("All guns low → water chiller problem", "Chiller"),
      ],
      [done("Hose / strainer / coupling fixed", "Fixed"), repair("Chiller problem → repair ticket for facilities")],
      [LOCKS_OFF, reading("Flow after fix", "Flow after", "L/min", 6.5, null, { hint: "must be above 6.5 L/min" }), COUPON, yesNo("Held parts checked and released", "Parts released")],
    ],
  },
  {
    id: "pdm-al-res",
    code: "PDM-AL-RES",
    name: "Secondary circuit resistance rising",
    steps: [
      [reading("Resistance on controller for this gun", "Resistance", "µΩ"), noYes("Weld current dropping at same setting?", "Current dropping")],
      LINE_SAFE,
      [
        noYes("Shunt: fraying or broken strands", "Shunt", { ...SAFETY, hint: "If Yes: replace it in step 4 before restart" }),
        yesNo("Cable lugs and transformer terminals: torque OK", "Lugs"),
        noYes("Gun arm joints / pivots: burnt or loose", "Arm joints"),
        yesNo("Cap holders tight", "Cap holders"),
      ],
      [done("Shunt replaced / lugs re-torqued / joints cleaned", "Fixed"), repair("Transformer problem → repair ticket")],
      [LOCKS_OFF, reading("Resistance after fix, vs baseline", "Resistance after", "%", null, 5, { hint: "within +5% of baseline" }), COUPON],
    ],
  },
  {
    id: "pdm-al-frc",
    code: "PDM-AL-FRC",
    name: "Servo gun force drift",
    steps: [
      [reading("Force gauge reading at setpoint 3.2 kN", "Force", "kN"), choice("Drift direction", "Drift", ["Low", "High"])],
      LINE_SAFE,
      [noYes("Gun arm / bushings: play or wear", "Arm / bushings"), passFail("Encoder zero position (cap touch-up)", "Encoder zero"), yesNo("Equaliser working", "Equaliser"), yesNo("Caps correct length", "Cap length")],
      [done("Gun re-calibrated (force calibration routine)", "Calibrated"), repair("Worn arm / bushing → repair ticket")],
      [
        LOCKS_OFF,
        reading("Force at setpoint 1 after calibration, vs setpoint", "Setpoint 1", "%", -3, 3, { hint: "all within ±3%" }),
        reading("Force at setpoint 2 after calibration, vs setpoint", "Setpoint 2", "%", -3, 3),
        reading("Force at setpoint 3 after calibration, vs setpoint", "Setpoint 3", "%", -3, 3),
        COUPON,
      ],
    ],
  },
  {
    id: "pdm-al-j2",
    code: "PDM-AL-J2",
    name: "Robot gearbox torque rising",
    steps: [
      [reading("Joint torque % vs baseline (robot screen)", "Torque", "%"), reading("Joint motor temperature", "Motor temp", "°C"), noYes("Unusual noise in that joint", "Noise")],
      LINE_SAFE,
      [
        choice("Grease sample from reducer: iron content / colour", "Grease sample", ["Normal", "Dark / metal"]),
        reading("Backlash check at the tool (dial gauge)", "Backlash", "mm", null, null, { hint: "spec on the sheet" }),
        noYes("Dress pack dragging or caught", "Dress pack"),
        noYes("Payload / tool changed recently", "Payload"),
      ],
      [done("Re-greased per robot manual", "Re-greased"), done("Dress pack re-routed", "Re-routed"), repair("Metal in grease or backlash high → plan reducer change (repair ticket)")],
      [LOCKS_OFF, reading("Torque % after 1 shift, vs baseline", "Torque after", "%", null, 15, { hint: "below the +15% warning" }), yesNo("Close, or keep open until reducer change", "Close now")],
    ],
  },
  {
    id: "pdm-al-air",
    code: "PDM-AL-AIR",
    name: "Clamp air consumption high (leaks)",
    steps: [
      [reading("Air flow on meter now", "Air flow", "L/min"), reading("Clamp closing time on PLC", "Closing time", "s")],
      [yesNo("Leak search can run with air on and station stopped", "Leak search", { ...SAFETY, hint: "If No: lock out the station first. Hands clear of clamps" })],
      [
        reading("Ultrasonic leak detector: number of leaks found", "Leaks found", "leaks", null, null, { hint: "Tag each one" }),
        noYes("Cylinder rod seals leaking", "Rod seals"),
        noYes("Valve manifold exhaust blowing constantly", "Manifold"),
        noYes("Push-in fittings / hoses cracked", "Fittings"),
      ],
      [done("Leaks fixed (fittings, hoses)", "Leaks fixed"), repair("Cylinder or valve leaking → repair ticket")],
      [reading("Air flow after fix, vs baseline", "Air flow after", "%", null, 5, { hint: "within +5% of baseline" }), yesNo("Clamp closing time back to normal", "Closing time")],
    ],
  },
];

/** Step titles on the screens ("Find why the pump is vibrating" on the HU-2 vibration ticket, else the general one). */
const STEP_TITLES: Record<string, string[]> = {
  "pdm-hu-vib": ["Is the vibration really high?", "Make safe", "Find why the pump is vibrating", "Fix or plan the repair", "Verify and close"],
  "pdm-al-h2o": ["Is the flow really low?", "Make safe", "Find why the flow is low", "Fix or plan the repair", "Verify and close"],
};

/**
 * Writes the 12 checksheets: the checklist rows, their 5 steps (updated in place) and every question (replaced).
 * Safe to run again. Answers point at step and question numbers, which stay the same.
 */
export async function ensurePdmChecklists(db: AnyDb): Promise<void> {
  await db
    .insert(t.mntTpmChecklists)
    .values(PDM_SHEETS.map((c) => ({ id: c.id, code: c.code, revision: "A", name: c.name, assetId: null, cadence: "alarm", kind: "pdm" })))
    .onConflictDoNothing();
  for (const c of PDM_SHEETS) {
    for (let i = 0; i < 5; i++) {
      const row = {
        phase: PHASES[i],
        title: STEP_TITLES[c.id]?.[i] ?? TITLES[i],
        intro: c.id === "pdm-hu-vib" && i === 2 ? "Press locked out at step 2. Use the handheld meter to compare with the sensor." : c.id === "pdm-al-h2o" && i === 0 ? "Don't trust the sensor alone. Check with the handheld flowmeter and look at the welds." : INTROS[i],
        kind: i === 1 ? "lockout" : "questions",
        points: [],
        appliesTo: [],
        stations: [],
      };
      await db
        .insert(t.mntTpmChecklistSteps)
        .values({ checklistId: c.id, n: i + 1, ...row })
        .onConflictDoUpdate({ target: [t.mntTpmChecklistSteps.checklistId, t.mntTpmChecklistSteps.n], set: row });
    }
  }
  await db.delete(t.mntTpmChecklistQuestions).where(inArray(t.mntTpmChecklistQuestions.checklistId, PDM_SHEETS.map((c) => c.id)));
  await db.insert(t.mntTpmChecklistQuestions).values(PDM_SHEETS.flatMap((c) => c.steps.flatMap((qs, i) => qs.map((q, j) => ({ ...q, checklistId: c.id, step: i + 1, n: j + 1 })))));
}
