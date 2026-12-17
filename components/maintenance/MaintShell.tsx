// The Maintenance sidebar shell, for all four Maintenance roles: same layout as the Quality shells (TechShell,
// SupervisorShell): Dashboard, Update SOP, SOP history and Measurements for the picked type, then the role's own pages.
// The maintenance types are tabs in each page's header (TypeHeader), with the technician's open-ticket badges.
// Below 1024 px the sidebar is behind the ☰ menu.
import type { ReactNode } from "react";
import { SignedInUser } from "@/components/auth/SignedInUser";
import { NavItem } from "@/components/ds";
import { MenuDrawer } from "@/components/tasks/MenuDrawer";
import { Brand } from "@/components/tasks/TechShell";
import { INSIGHT_PAGES, MAINT_BASE, ROLE_NAV, currentType, insightHref, type MaintArea, type MaintCurrent } from "@/lib/maintenance/nav";

function Items({ area, current, extra }: { area: MaintArea; current: MaintCurrent; extra?: ReactNode }) {
  const base = MAINT_BASE[area];
  const type = currentType(current);
  return (
    <>
      {/* The four pages, for the type picked in the header's tabs or the Dashboard's cards (Breakdown repair first). */}
      <div className="flex flex-col gap-1.5" data-testid="insight-nav">
        {INSIGHT_PAGES.map((p) => (
          <NavItem key={p.key} href={insightHref(area, p.key, type)} active={current.insight === p.key} activeTone="gray">
            {p.label}
          </NavItem>
        ))}
      </div>
      {ROLE_NAV[area].length > 0 && (
        <>
          {ROLE_NAV[area].map((n) => (
            <NavItem key={n.key} href={n.href(base)} active={!current.insight && current.page === n.key} activeTone="gray">
              {n.label}
            </NavItem>
          ))}
        </>
      )}
      {extra}
    </>
  );
}

export function MaintShell({ area, current, extra, children }: { area: MaintArea; current: MaintCurrent; /** Below the role's pages (Start a repair). */ extra?: ReactNode; children: ReactNode }) {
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

/** A Maintenance page: the shell, the heading and the page body. Same heading as the Quality Supervisor pages. */
export function MaintPage({
  area, current, title, sub, actions, extra, header, children,
}: { area: MaintArea; current: MaintCurrent; title: string; sub: ReactNode; actions?: ReactNode; extra?: ReactNode; /** Above the page: the type tabs. */ header?: ReactNode; children: ReactNode }) {
  return (
    <MaintShell area={area} current={current} extra={extra}>
      {header}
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
