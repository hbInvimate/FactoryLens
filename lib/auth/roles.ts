// Who may use which part of the app. Shared by the server checks, the scripts and the sign-in pages.

export const ROLES = ["technician", "supervisor", "engineer", "admin", "maint_technician", "maint_supervisor", "reliability_engineer", "maint_engineer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  technician: "Quality Technician",
  supervisor: "Supervisor",
  engineer: "Quality Engineer",
  admin: "Admin",
  maint_technician: "Maintenance Technician",
  maint_supervisor: "Maintenance Supervisor",
  reliability_engineer: "Reliability Engineer",
  maint_engineer: "Maintenance Engineer",
};

/**
 * Quality: the check app (/, /check, /sessions and their APIs), the dashboard (/dashboard), the Supervisor pages
 * (/supervisor) and one saved session's page (/sessions/[id]): a Supervisor reads it, never changes it.
 * Maintenance: the Maintenance Technician's pages (/maintenance), the Maintenance Supervisor's
 * (/maintenance/supervisor), the Reliability Engineer's (/maintenance/reliability) and the Maintenance
 * Engineer's (/maintenance/engineer).
 */
export type Area = "check" | "dashboard" | "supervisor" | "session" | "maint" | "maint_supervisor" | "reliability" | "maint_engineer";

export const AREA_ROLES: Record<Area, Role[]> = {
  check: ["technician", "admin"],
  dashboard: ["engineer", "admin"],
  supervisor: ["supervisor", "admin"],
  session: ["technician", "supervisor", "admin"],
  maint: ["maint_technician", "admin"],
  maint_supervisor: ["maint_supervisor", "admin"],
  reliability: ["reliability_engineer", "admin"],
  maint_engineer: ["maint_engineer", "admin"],
};

/** The one sign-in page for everyone. */
export const SIGN_IN_PATH = "/signin";

/** Where each person goes after sign-in: their own pages, from their role. */
export const ROLE_HOME: Record<Role, string> = {
  technician: "/tasks",
  supervisor: "/supervisor",
  engineer: "/dashboard",
  admin: "/tasks",
  maint_technician: "/maintenance",
  maint_supervisor: "/maintenance/supervisor",
  reliability_engineer: "/maintenance/reliability",
  maint_engineer: "/maintenance/engineer",
};

/** The button to a person's own home, when they open a page that is not theirs. */
export const ROLE_HOME_TEXT: Record<Role, string> = {
  technician: "Go to the check app",
  supervisor: "Go to the Supervisor pages",
  engineer: "Go to the dashboard",
  admin: "Go to the check app",
  maint_technician: "Go to Repairs",
  maint_supervisor: "Go to the Maintenance Supervisor pages",
  reliability_engineer: "Go to the Reliability Engineer pages",
  maint_engineer: "Go to the Maintenance Engineer dashboard",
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
  technician: 12,
  supervisor: 12,
  engineer: 8,
  admin: 8,
  maint_technician: 12,
  maint_supervisor: 12,
  reliability_engineer: 8,
  maint_engineer: 8,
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
  return role === "admin" || role === "supervisor";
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
  if (/^\/sessions\/[A-Za-z0-9_-]+$/.test(path)) return "session";
  if (under("/dashboard")) return "dashboard";
  if (under("/supervisor")) return "supervisor";
  if (under("/maintenance/supervisor")) return "maint_supervisor";
  if (under("/maintenance/reliability")) return "reliability";
  if (under("/maintenance/engineer")) return "maint_engineer";
  if (under("/maintenance")) return "maint";
  return "check";
}

/**
 * Where to go after sign-in: `next` when it is a same-site path this role may open, otherwise the role's home.
 * So ?next= cannot send anyone off the site or onto someone else's pages.
 */
export function safeNext(next: unknown, role: Role): string {
  const home = ROLE_HOME[role];
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return home;
  if (next.startsWith("/signin") || next.startsWith("/departments")) return home;
  return canUse(role, areaOf(next)) ? next : home;
}
