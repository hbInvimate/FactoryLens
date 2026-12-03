// The Maintenance sidebar shell, for all three Maintenance roles: same layout as the Quality shells (TechShell,
// SupervisorShell). On top the cost centers (only Breakdown repair is built), then the role's own pages.
// Below 1024 px the sidebar is behind the ☰ menu.
import type { ReactNode } from "react";
import { SignedInUser } from "@/components/auth/SignedInUser";
import { NavItem } from "@/components/ds";
import { MenuDrawer } from "@/components/tasks/MenuDrawer";
import { Brand } from "@/components/tasks/TechShell";
import { LABOUR_CHILDREN, MAINT_BASE, OTHER_COST_CENTERS, ROLE_NAV, SOON, type MaintArea, type MaintCurrent } from "@/lib/maintenance/nav";

function Heading({ children }: { children: string }) {
  return <p className="px-4 pt-2 text-[12px] font-semibold tracking-[0.12em] text-subtle uppercase">{children}</p>;
}

function Items({ area, current, extra }: { area: MaintArea; current: MaintCurrent; extra?: ReactNode }) {
  const base = MAINT_BASE[area];
  const cc = (key: string) => (key === "breakdown" ? base : `${base}/soon/${key}`);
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
      {OTHER_COST_CENTERS.map((k) => (
        <NavItem key={k} href={cc(k)} active={current.costCenter === k} className="min-h-[52px] py-1.5 font-semibold leading-snug text-ink">
          {SOON[k].title}
        </NavItem>
      ))}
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
