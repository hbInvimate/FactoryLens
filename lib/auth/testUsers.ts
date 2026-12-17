// People in the in-process test database (FL_STORAGE=memory) only. That database starts empty in every
// test run and never touches Neon, so these made-up accounts exist nowhere else.
import type { Role } from "./roles";

// `showDemo`: the "Show demo data" switch starts ON (the maintenance tests read the demo tickets).
export const TEST_USERS: { name: string; email: string; role: Role; password: string; showDemo?: boolean }[] = [
  { name: "Test Quality Technician", email: "technician@test.local", role: "quality_technician", password: "technician-test-pass" },
  { name: "Test Quality Engineer", email: "engineer@test.local", role: "quality_engineer", password: "engineer-test-pass" },
  { name: "Test Supervisor", email: "supervisor@test.local", role: "quality_supervisor", password: "supervisor-test-pass" },
  { name: "Test Admin", email: "admin@test.local", role: "admin", password: "admin-test-pass" },
  // A second Quality Technician: each sees only their own sessions.
  { name: "Second Test Quality Technician", email: "technician2@test.local", role: "quality_technician", password: "technician2-test-pass" },
  // Only the rate-limit test signs in with this one, so locking it does not disturb other tests.
  { name: "Test Locked Technician", email: "locked@test.local", role: "quality_technician", password: "locked-test-pass" },
  // Maintenance.
  { name: "Test Maintenance Technician", email: "maint-technician@test.local", showDemo: true, role: "maintenance_technician", password: "maint-technician-test-pass" },
  // A second Maintenance Technician: the full-repair tests use this one, so the demo numbers of the first stay put.
  { name: "Second Test Maintenance Technician", email: "maint-technician2@test.local", showDemo: true, role: "maintenance_technician", password: "maint-technician2-test-pass" },
  // Only the demo switch test signs in with this one: its switch starts OFF and the test turns it on and off.
  { name: "Third Test Maintenance Technician", email: "maint-technician3@test.local", role: "maintenance_technician", password: "maint-technician3-test-pass" },
  { name: "Test Maintenance Supervisor", email: "maint-supervisor@test.local", showDemo: true, role: "maintenance_supervisor", password: "maint-supervisor-test-pass" },
  { name: "Test Reliability Engineer", email: "reliability@test.local", role: "reliability_engineer", password: "reliability-test-pass" },
  { name: "Test Maintenance Engineer", email: "maint-engineer@test.local", role: "maintenance_engineer", password: "maint-engineer-test-pass" },
  { name: "Test Maintenance Manager", email: "maint-manager@test.local", role: "maintenance_manager", password: "maint-manager-test-pass" },
];
