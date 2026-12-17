// The Maintenance sidebar shell, for all three Maintenance roles: same layout as the Quality shells (TechShell,
// SupervisorShell). Supervisor and Reliability Engineer: the cost centers, then the role's own pages, the user box at
// the bottom. Maintenance Technician: only the four maintenance types with a red badge of their open tickets on each,
// and a profile menu at the top right instead of the user box.
// Below 1024 px the sidebar is behind the ☰ menu.
import { Suspense, cache, type ReactNode } from "react";
import { connection } from "next/server";
import { ProfileMenu } from "@/components/auth/ProfileMenu";
import { SignedInUser } from "@/components/auth/SignedInUser";
import { NavItem } from "@/components/ds";
import { MenuDrawer } from "@/components/tasks/MenuDrawer";
import { Brand } from "@/components/tasks/TechShell";
import { currentUser } from "@/lib/auth/server";
import { LABOUR_CHILDREN, MAINT_BASE, ROLE_NAV, TECH_LABOUR_CHILDREN, type MaintArea, type MaintCurrent } from "@/lib/maintenance/nav";
import { openCounts, type OpenCounts } from "@/lib/maintenance/tpm";

/** Once per request: the side panel is drawn twice (the menu and the sidebar). */
const techCounts = cache(async (): Promise<OpenCounts | null> => {
  await connection();
  try {
    const user = await currentUser();
    return user ? await openCounts(user) : null;
  } catch {
    return null;
  }
});

/** A red number that pulses: the technician's open tickets. Nothing when there are none. */
function Badge({ n, name }: { n: number; name: string }) {
  if (n <= 0) return null;
  return (
    <span
      className="ml-auto inline-flex h-6 min-w-6 flex-none animate-pulse items-center justify-center rounded-full bg-red px-1.5 text-[13px] font-bold text-on-strong motion-reduce:animate-none"
      aria-label={`${n} open`}
      data-testid={`badge-${name}`}
    >
      {n}
    </span>
  );
}

function TechLinks({ base, current, counts }: { base: string; current: MaintCurrent; counts: OpenCounts | null }) {
  return TECH_LABOUR_CHILDREN.map((c) => (
    <NavItem key={c.key} href={c.href(base)} active={current.costCenter === c.key} className="min-h-[44px] text-[15px]">
      <span className="min-w-0">{c.label}</span>
      {counts && <Badge n={counts[c.badge]} name={c.badge} />}
    </NavItem>
  ));
}

async function TechLinksWithCounts({ base, current }: { base: string; current: MaintCurrent }) {
  return <TechLinks base={base} current={current} counts={await techCounts()} />;
}

function Heading({ children }: { children: string }) {
  return <p className="px-4 pt-2 text-[12px] font-semibold tracking-[0.12em] text-subtle uppercase">{children}</p>;
}

function Items({ area, current, extra }: { area: MaintArea; current: MaintCurrent; extra?: ReactNode }) {
  const base = MAINT_BASE[area];
  const cc = (key: string) => (key === "breakdown" ? base : `${base}/soon/${key}`);
  // The Maintenance Technician: only the four maintenance types, each with its badge. Repairs and Past repairs open
  // from inside Breakdown repair ("See all past repairs").
  if (area === "maint") {
    return (
      <>
        <Suspense fallback={<TechLinks base={base} current={current} counts={null} />}>
          <TechLinksWithCounts base={base} current={current} />
        </Suspense>
        {extra}
      </>
    );
  }
  return (
    <>
      <Heading>Cost centers</Heading>
      <details open className="group flex flex-col" data-testid="cost-centers">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 rounded-[12px] px-4 text-[15px] font-semibold whitespace-nowrap text-ink hover:bg-surface-2">
          Internal labour &amp; overtime
          <span aria-hidden className="text-[12px] text-muted transition group-open:rotate-0 -rotate-90">
            ▼
          </span>
        </summary>
        <div className="ml-4 flex flex-col gap-1 border-l border-line pl-2">
          {LABOUR_CHILDREN.map((c) => (
            <NavItem key={c.key} href={cc(c.key)} active={current.costCenter === c.key} className="min-h-[44px] text-[15px]">
              {c.label}
            </NavItem>
          ))}
        </div>
      </details>
      <Heading>Breakdown repair</Heading>
      {ROLE_NAV[area].map((n) => (
        <NavItem key={n.key} href={n.href(base)} active={current.costCenter === "breakdown" && current.page === n.key} activeTone="gray">
          {n.label}
        </NavItem>
      ))}
      {extra}
    </>
  );
}

export function MaintShell({ area, current, extra, children }: { area: MaintArea; current: MaintCurrent; /** Below the role's pages (Start a repair). */ extra?: ReactNode; children: ReactNode }) {
  if (area === "maint") return <MaintTechShell current={current} extra={extra}>{children}</MaintTechShell>;
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-page lg:flex-row print:block print:min-h-0">
      <header className="flex flex-none items-center gap-3 border-b border-line bg-surface px-4 py-2 lg:hidden print:hidden">
        <MenuDrawer footer={<SignedInUser area={area} />}>
          <Items area={area} current={current} extra={extra} />
        </MenuDrawer>
        <Brand />
      </header>
      <aside className="hidden flex-none flex-col gap-4 overflow-y-auto border-r border-line bg-surface px-4 py-6 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-[264px] print:hidden">
        <Brand />
        <nav aria-label="Main" className="flex flex-col gap-1.5">
          <Items area={area} current={current} extra={extra} />
        </nav>
        <span className="flex-1" />
        <SignedInUser area={area} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}

/**
 * The Maintenance Technician's shell: the four maintenance types in the sidebar, no user box; the profile menu (name,
 * Show demo data, Reset demo, Sign out) at the top right of every page. One top bar for every width: on a narrow
 * screen it also holds the ☰ menu and the logo.
 */
function MaintTechShell({ current, extra, children }: { current: MaintCurrent; extra?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-page lg:flex-row print:block print:min-h-0">
      <aside className="hidden flex-none flex-col gap-4 overflow-y-auto border-r border-line bg-surface px-4 py-6 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-[264px] print:hidden">
        <Brand />
        <nav aria-label="Main" className="flex flex-col gap-1.5">
          <Items area="maint" current={current} extra={extra} />
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 flex-none items-center gap-3 border-b border-line bg-surface px-4 lg:border-none lg:bg-transparent lg:px-8 print:hidden">
          <span className="flex items-center gap-3 lg:hidden">
            <MenuDrawer>
              <Items area="maint" current={current} extra={extra} />
            </MenuDrawer>
            <Brand />
          </span>
          <span className="ml-auto">
            <ProfileMenu />
          </span>
        </header>
        {children}
      </div>
    </div>
  );
}

/** A Maintenance page: the shell, the heading and the page body. Same heading as the Quality Supervisor pages. */
export function MaintPage({
  area, current, title, sub, actions, extra, children,
}: { area: MaintArea; current: MaintCurrent; title: string; sub: ReactNode; actions?: ReactNode; extra?: ReactNode; children: ReactNode }) {
  return (
    <MaintShell area={area} current={current} extra={extra}>
      <main className="page-main flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col">
            <h1 className="text-[30px] font-bold">{title}</h1>
            <p className="text-[16px] text-muted" data-testid="page-sub">
              {sub}
            </p>
          </div>
          {actions}
        </div>
        {children}
      </main>
    </MaintShell>
  );
}
