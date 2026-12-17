// TPM for the Maintenance Technician: the TPM page (their open tickets, every closed ticket) and the open-ticket
// counts on the side panel badges.
import "server-only";
import { and, count, desc, eq, inArray, ne } from "drizzle-orm";
import * as t from "@/db/schema";
import type { CurrentUser } from "@/lib/auth/server";
import { realOnly, showDemo } from "@/lib/demo";
import { plantDay, shiftOf } from "@/lib/shifts";
import { fmtDayTime, fmtTime } from "./model";
import { pdmBadge } from "./pdm";
import { pmBadge } from "./pm";
import { maintDb } from "./server";

export interface TpmOpen {
  id: string;
  ticketNo: string;
  machine: string;
  status: "not_started" | "in_progress" | "paused";
  /** "Today 06:02 · Shift A · Press shop" */
  when: string;
  /** "Daily TPM · 7 steps · lock-out 4 points", or "… · paused at step 3". */
  detail: string;
}

export interface TpmClosed {
  id: string;
  ticketNo: string;
  machine: string;
  /** "13 Dec, 22:00 · Shift C · Press shop" */
  when: string;
  /** "A. Kumar · 18 min · 7/7 steps" */
  who: string;
  /** "No abnormalities", "1 tag · loose guard bolt", "2 tags · filter + lube line". */
  tags: { text: string; tone: "green" | "amber" | "red" };
}

export interface TpmPage {
  open: TpmOpen[];
  closed: TpmClosed[];
  closedCount: number;
  /** Any demo ticket on the page. */
  demo: boolean;
  /** This person's Show demo data switch. */
  showDemo: boolean;
  /** The shift now. */
  shift: string;
}

/** How many closed tickets the page lists; the count shows them all. */
const CLOSED_LIMIT = 120;

/** "Today 06:02", "Yesterday 22:05" or "13 Dec, 22:00". */
export function dayWord(at: Date, now = Date.now()): string {
  const d = plantDay(at);
  if (d === plantDay(now)) return `Today ${fmtTime(at.getTime())}`;
  if (d === plantDay(now - 86_400_000)) return `Yesterday ${fmtTime(at.getTime())}`;
  return fmtDayTime(at.getTime());
}

export async function tpmPage(user: CurrentUser, now = Date.now()): Promise<TpmPage> {
  const [db, demo] = await Promise.all([maintDb(), showDemo(user.id)]);
  const [open, closed, [{ n: closedCount }], assets, checklists, steps] = await Promise.all([
    db
      .select()
      .from(t.mntTpmTickets)
      .where(and(eq(t.mntTpmTickets.userId, user.id), ne(t.mntTpmTickets.status, "closed"), realOnly(t.mntTpmTickets.isSample, demo)))
      .orderBy(desc(t.mntTpmTickets.createdAt)),
    db.select().from(t.mntTpmTickets).where(and(eq(t.mntTpmTickets.status, "closed"), realOnly(t.mntTpmTickets.isSample, demo))).orderBy(desc(t.mntTpmTickets.closedAt)).limit(CLOSED_LIMIT),
    db.select({ n: count() }).from(t.mntTpmTickets).where(and(eq(t.mntTpmTickets.status, "closed"), realOnly(t.mntTpmTickets.isSample, demo))),
    db.select().from(t.mntAssets),
    db.select().from(t.mntTpmChecklists),
    db.select({ checklistId: t.mntTpmChecklistSteps.checklistId, kind: t.mntTpmChecklistSteps.kind, points: t.mntTpmChecklistSteps.points }).from(t.mntTpmChecklistSteps),
  ]);
  const tags = closed.length
    ? await db.select().from(t.mntTpmTags).where(inArray(t.mntTpmTags.ticketId, closed.map((c) => c.id)))
    : [];
  const asset = new Map(assets.map((a) => [a.id, a]));
  const checklist = new Map(checklists.map((c) => [c.id, c]));
  const stepsOf = (id: string) => steps.filter((s) => s.checklistId === id);
  const machine = (id: string) => asset.get(id)?.name ?? id;

  return {
    open: open.map((r) => {
      const s = stepsOf(r.checklistId);
      const lock = s.find((x) => x.kind === "lockout");
      const tail = r.status === "paused" ? `paused at step ${r.currentStep}` : lock ? `lock-out ${lock.points.length} points` : null;
      return {
        id: r.id,
        ticketNo: r.ticketNo,
        machine: machine(r.assetId),
        status: r.status as TpmOpen["status"],
        when: `${dayWord(r.createdAt, now)} · Shift ${r.shift} · ${r.area}`,
        detail: [checklist.get(r.checklistId)?.name ?? "TPM", `${s.length} steps`, tail].filter(Boolean).join(" · "),
      };
    }),
    closed: closed.map((r) => {
      const mine = tags.filter((g) => g.ticketId === r.id).sort((a, b) => a.n - b.n);
      const total = stepsOf(r.checklistId).length;
      return {
        id: r.id,
        ticketNo: r.ticketNo,
        machine: machine(r.assetId),
        when: `${fmtDayTime((r.closedAt ?? r.createdAt).getTime())} · Shift ${r.shift} · ${r.area}`,
        who: [r.technicianName ?? "Unassigned", r.durationSeconds === null ? null : `${Math.round(r.durationSeconds / 60)} min`, `${r.stepsDone}/${total} steps`]
          .filter(Boolean)
          .join(" · "),
        tags:
          mine.length === 0
            ? { text: "No abnormalities", tone: "green" }
            : {
                text: `${mine.length} ${mine.length === 1 ? "tag" : "tags"} · ${mine.map((g) => g.text).join(" + ")}`,
                tone: mine.some((g) => g.colour === "red") ? "red" : "amber",
              },
      };
    }),
    closedCount,
    demo: open.some((r) => r.isSample) || closed.some((r) => r.isSample),
    showDemo: demo,
    shift: shiftOf(now),
  };
}

/** The technician's open tickets per side panel item. Preventive: past due + today. Predictive: alarm + warning. */
export interface OpenCounts {
  breakdown: number;
  tpm: number;
  predictive: number;
  preventive: number;
}

export async function openCounts(user: CurrentUser): Promise<OpenCounts> {
  const [db, demo] = await Promise.all([maintDb(), showDemo(user.id)]);
  const [[b], [p], pm, pdm] = await Promise.all([
    db
      .select({ n: count() })
      .from(t.mntRepairs)
      .where(and(eq(t.mntRepairs.userId, user.id), inArray(t.mntRepairs.status, ["not_started", "in_progress", "paused"]), realOnly(t.mntRepairs.isSample, demo))),
    db
      .select({ n: count() })
      .from(t.mntTpmTickets)
      .where(and(eq(t.mntTpmTickets.userId, user.id), ne(t.mntTpmTickets.status, "closed"), realOnly(t.mntTpmTickets.isSample, demo))),
    pmBadge(db, user, demo),
    pdmBadge(db, user, demo),
  ]);
  return { breakdown: b.n, tpm: p.n, predictive: pdm, preventive: pm };
}
