// Who may use which part of the app. Shared by the server checks, the scripts and the sign-in pages.

export const ROLES = ["quality_technician", "quality_supervisor", "quality_engineer", "admin", "maintenance_technician", "maintenance_supervisor", "reliability_engineer", "maintenance_engineer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  quality_technician: "Quality technician",
  quality_supervisor: "Quality supervisor",
  quality_engineer: "Quality engineer",
  admin: "Admin",
  maintenance_technician: "Maintenance technician",
  maintenance_supervisor: "Maintenance supervisor",
  reliability_engineer: "Reliability Engineer",
  maintenance_engineer: "Maintenance engineer",
};

/**
 * Quality: the check app (/, /quality/technician/check, /quality/technician/sessions and their APIs), the dashboard (/quality/engineer), the Supervisor pages
 * (/quality/supervisor) and one saved session's page (/quality/technician/sessions/[id]): a Supervisor reads it, never changes it.
 * Maintenance: the Maintenance Technician's pages (/maintenance/technician), the Maintenance Supervisor's
 * (/maintenance/supervisor), the Reliability Engineer's (/maintenance/reliability) and the Maintenance
 * Engineer's (/maintenance/engineer).
 */
export type Area = "check" | "dashboard" | "supervisor" | "session" | "maint" | "maint_supervisor" | "reliability" | "maint_engineer";

export const AREA_ROLES: Record<Area, Role[]> = {
  check: ["quality_technician", "admin"],
  dashboard: ["quality_engineer", "admin"],
  supervisor: ["quality_supervisor", "admin"],
  session: ["quality_technician", "quality_supervisor", "admin"],
  maint: ["maintenance_technician", "admin"],
  maint_supervisor: ["maintenance_supervisor", "admin"],
  reliability: ["reliability_engineer", "admin"],
  maint_engineer: ["maintenance_engineer", "admin"],
};

/** The one sign-in page for everyone. */
export const SIGN_IN_PATH = "/signin";

/** Where each person goes after sign-in: their own pages, from their role. */
export const ROLE_HOME: Record<Role, string> = {
  quality_technician: "/quality/technician",
  quality_supervisor: "/quality/supervisor",
  quality_engineer: "/quality/engineer",
  admin: "/quality/technician",
  maintenance_technician: "/maintenance/technician",
  maintenance_supervisor: "/maintenance/supervisor",
  reliability_engineer: "/maintenance/reliability",
  maintenance_engineer: "/maintenance/engineer",
};

/** The button to a person's own home, when they open a page that is not theirs. */
export const ROLE_HOME_TEXT: Record<Role, string> = {
  quality_technician: "Go to the check app",
  quality_supervisor: "Go to the Supervisor pages",
  quality_engineer: "Go to the dashboard",
  admin: "Go to the check app",
  maintenance_technician: "Go to Repairs",
  maintenance_supervisor: "Go to the Maintenance Supervisor pages",
  reliability_engineer: "Go to the Reliability Engineer pages",
  maintenance_engineer: "Go to the Maintenance Engineer dashboard",
};

/** Who each area is for, in the "This page is for ..." message. */
export const AREA_FOR: Record<Area, string> = {
  check: "Quality Technicians",
  dashboard: "Quality Engineers",
  supervisor: "Supervisors",
  session: "Quality Technicians and Supervisors",
  maint: "Maintenance Technicians",
  maint_supervisor: "Maintenance Supervisors",
  reliability: "Reliability Engineers",
  maint_engineer: "Maintenance Engineers",
};

/** The account each area needs, in "Sign in as a ...". */
export const AREA_NEEDS: Record<Area, string> = {
  check: "Quality Technician",
  dashboard: "Quality Engineer",
  supervisor: "Supervisor",
  session: "Quality Technician",
  maint: "Maintenance Technician",
  maint_supervisor: "Maintenance Supervisor",
  reliability: "Reliability Engineer",
  maint_engineer: "Maintenance Engineer",
};


/** Session length: a Quality Technician's or Supervisor's shift is longer than a Quality Engineer's sign-in. */
export const SESSION_HOURS: Record<Role, number> = {
  quality_technician: 12,
  quality_supervisor: 12,
  quality_engineer: 8,
  admin: 8,
  maintenance_technician: 12,
  maintenance_supervisor: 12,
  reliability_engineer: 8,
  maintenance_engineer: 8,
};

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
