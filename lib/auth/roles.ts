// Who may use which part of the app. Shared by the server checks, the scripts and the sign-in pages.
// ROLE_DEFS below is the only place a role is defined: its id, display name, department and home page.
// Everything else (sign-in redirects, side panels, gates, labels, scripts) reads from it.

export type Department = "Quality" | "Maintenance" | "Other";

type RoleDef = {
  label: string;
  department: Department;
  /** Where the person goes after sign-in. */
  home: string;
  /** The button to that home, when they open a page that is not theirs. */
  homeText: string;
  /** How long a sign-in lasts: a shift (12 h) or an office day (8 h). */
  sessionHours: number;
};

export const ROLE_DEFS = {
  quality_technician: { label: "Quality Technician", department: "Quality", home: "/quality/technician", homeText: "Go to the check app", sessionHours: 12 },
  quality_supervisor: { label: "Quality Supervisor", department: "Quality", home: "/quality/supervisor", homeText: "Go to the Quality Supervisor pages", sessionHours: 12 },
  quality_engineer: { label: "Quality Engineer", department: "Quality", home: "/quality/engineer", homeText: "Go to the dashboard", sessionHours: 8 },
  maintenance_technician: { label: "Maintenance Technician", department: "Maintenance", home: "/maintenance/technician", homeText: "Go to Repairs", sessionHours: 12 },
  maintenance_supervisor: { label: "Maintenance Supervisor", department: "Maintenance", home: "/maintenance/supervisor", homeText: "Go to the Maintenance Supervisor pages", sessionHours: 12 },
  maintenance_engineer: { label: "Maintenance Engineer", department: "Maintenance", home: "/maintenance/engineer", homeText: "Go to the Maintenance Engineer dashboard", sessionHours: 8 },
  maintenance_manager: { label: "Maintenance Manager", department: "Maintenance", home: "/maintenance/manager", homeText: "Go to the Maintenance Manager overview", sessionHours: 8 },
  reliability_engineer: { label: "Reliability Engineer", department: "Other", home: "/maintenance/reliability", homeText: "Go to the Reliability Engineer pages", sessionHours: 8 },
  admin: { label: "Admin", department: "Other", home: "/quality/technician", homeText: "Go to the check app", sessionHours: 8 },
} as const satisfies Record<string, RoleDef>;

export type Role = keyof typeof ROLE_DEFS;
export const ROLES = Object.keys(ROLE_DEFS) as Role[];

const each = <T>(pick: (d: RoleDef) => T) => Object.fromEntries(ROLES.map((r) => [r, pick(ROLE_DEFS[r])])) as Record<Role, T>;

/** The role's display name. */
export const ROLE_LABEL = each((d) => d.label);
export const ROLE_DEPARTMENT = each((d) => d.department);
/** Where each person goes after sign-in: their own pages, from their role. */
export const ROLE_HOME = each((d) => d.home);
export const ROLE_HOME_TEXT = each((d) => d.homeText);
export const SESSION_HOURS = each((d) => d.sessionHours);

/**
 * Quality: the check app (/, /quality/technician/check, /quality/technician/sessions and their APIs), the dashboard
 * (/quality/engineer), the Quality supervisor pages (/quality/supervisor) and one saved session's page
 * (/quality/technician/sessions/[id]): a Quality supervisor reads it, never changes it.
 * Maintenance: each Maintenance role's own pages, under its home.
 */
export type Area = "check" | "dashboard" | "supervisor" | "session" | "maint" | "maint_supervisor" | "reliability" | "maint_engineer" | "maint_manager";

export const AREA_ROLES: Record<Area, Role[]> = {
  check: ["quality_technician", "admin"],
  dashboard: ["quality_engineer", "admin"],
  supervisor: ["quality_supervisor", "admin"],
  session: ["quality_technician", "quality_supervisor", "admin"],
  maint: ["maintenance_technician", "admin"],
  maint_supervisor: ["maintenance_supervisor", "admin"],
  reliability: ["reliability_engineer", "admin"],
  maint_engineer: ["maintenance_engineer", "admin"],
  // Only the Maintenance Manager: not even an admin.
  maint_manager: ["maintenance_manager"],
};

/** The one sign-in page for everyone. */
export const SIGN_IN_PATH = "/signin";

const people = (a: Area) => AREA_ROLES[a].filter((r) => r !== "admin");

/** Who each area is for, in the "This page is for ..." message. */
export const AREA_FOR = Object.fromEntries(
  (Object.keys(AREA_ROLES) as Area[]).map((a) => [a, people(a).map((r) => `${ROLE_LABEL[r]}s`).join(" and ")]),
) as Record<Area, string>;

/** The account each area needs, in "Sign in with a ... account". */
export const AREA_NEEDS = Object.fromEntries((Object.keys(AREA_ROLES) as Area[]).map((a) => [a, ROLE_LABEL[people(a)[0]]])) as Record<Area, string>;

export const MAX_SESSION_HOURS = Math.max(...Object.values(SESSION_HOURS));

/** Failed sign-ins allowed per account and address before the pair is locked. */
export const LOGIN_LIMIT = { attempts: 5, minutes: 15 };

export const GENERIC_SIGN_IN_ERROR = "That email and password did not work here.";

/** An admin sees every session in the check app's history; a Quality Technician sees only their own. */
export function seesAllSessions(role: Role): boolean {
  return role === "admin";
}

/** Who may read every session, never change one: an admin and a Supervisor. */
export function readsAllSessions(role: Role): boolean {
  return role === "admin" || role === "quality_supervisor";
}

/**
 * Who may open and save a check in the check app: an admin any; a Quality Technician their own,
 * and sessions from before sign-in, which have no owner (so a check in progress during the upgrade can still be finished).
 */
export function canOpenSession(user: { id: string; role: Role }, ownerId: string | null): boolean {
  return seesAllSessions(user.role) || ownerId === null || ownerId === user.id;
}

/** Who may read a saved session's page: whoever may open it, and a Supervisor (read-only). */
export function canViewSession(user: { id: string; role: Role }, ownerId: string | null): boolean {
  return readsAllSessions(user.role) || canOpenSession(user, ownerId);
}

export const NOT_OWNER_ERROR = "This check belongs to another Quality Technician. Sign in as that person to save it.";

export function isRole(v: unknown): v is Role {
  return typeof v === "string" && (ROLES as readonly string[]).includes(v);
}

export function canUse(role: string, area: Area): boolean {
  return isRole(role) && AREA_ROLES[area].includes(role);
}

/** The area a same-site path belongs to. */
function areaOf(path: string): Area {
  const under = (p: string) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`);
  // One saved session's page: a Quality Technician's own, or a Supervisor's read-only view.
  if (/^\/quality\/technician\/sessions\/[A-Za-z0-9_-]+$/.test(path)) return "session";
  if (under("/quality/engineer")) return "dashboard";
  if (under("/quality/supervisor")) return "supervisor";
  if (under("/maintenance/supervisor")) return "maint_supervisor";
  if (under("/maintenance/reliability")) return "reliability";
  if (under("/maintenance/engineer")) return "maint_engineer";
  if (under("/maintenance/manager")) return "maint_manager";
  if (under("/maintenance/technician")) return "maint";
  return "check";
}

/** The old page addresses and where they moved (the same as the redirects in next.config.ts). */
const MOVED: [old: string, now: string, exact?: boolean][] = [
  ["/tasks", "/quality/technician"],
  ["/check", "/quality/technician/check"],
  ["/sessions", "/quality/technician/sessions"],
  ["/supervisor", "/quality/supervisor"],
  ["/dashboard", "/quality/engineer"],
  ["/maintenance/tpm", "/maintenance/technician/tpm"],
  ["/maintenance/past", "/maintenance/technician/past"],
  ["/maintenance/repair", "/maintenance/technician/repair"],
  ["/maintenance/soon", "/maintenance/technician/soon"],
  ["/maintenance", "/maintenance/technician", true],
];

/** An old page address as its new one; any other path unchanged. */
export function movedPath(path: string): string {
  for (const [old, now, exact] of MOVED) {
    const rest = path.slice(old.length);
    if (path.startsWith(old) && (rest === "" || rest.startsWith("?") || (!exact && rest.startsWith("/")))) return now + rest;
  }
  return path;
}

/**
 * Where to go after sign-in: `next` when it is a same-site path this role may open, otherwise the role's home.
 * So ?next= cannot send anyone off the site or onto someone else's pages. An old address counts as its new one.
 */
export function safeNext(next: unknown, role: Role): string {
  const home = ROLE_HOME[role];
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return home;
  if (next.startsWith("/signin") || next.startsWith("/departments")) return home;
  const path = movedPath(next);
  return canUse(role, areaOf(path)) ? path : home;
}
