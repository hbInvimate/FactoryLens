// /departments: the platform's first page. Pick a department to go to its sign-in. Quality and Maintenance are
// built; the rest show "Coming soon". Signed-out visitors who open / come here.
import type { ReactNode } from "react";
import { ButtonLink, Card, Chip, cx } from "@/components/ds";
import { IconCheckSquare, IconFactory, IconGear, IconWrench } from "@/components/ds/icons";
import { Logo } from "@/components/ui";

export const metadata = { title: "FactoryLens AI: Choose your department" };

type Dept = {
  key: string;
  name: string;
  line: string;
  roles: string;
  icon: ReactNode;
  status: "live" | "demo" | "soon";
  href?: string;
};

const DEPTS: Dept[] = [
  {
    key: "quality",
    name: "Quality",
    line: "First-off checks, rework and containment, NPI planning.",
    roles: "Quality Technician · Supervisor · Quality Engineer",
    icon: <IconCheckSquare size={26} />,
    status: "live",
    href: "/signin",
  },
  {
    key: "maintenance",
    name: "Maintenance",
    line: "Breakdown repair, preventive maintenance, spare parts.",
    roles: "Maintenance Technician · Supervisor · Reliability Engineer",
    icon: <IconWrench size={26} />,
    status: "demo",
    href: "/maintenance/signin",
  },
  { key: "process", name: "Process engineering", line: "Die changes, process changes, continuous improvement.", roles: "In development", icon: <IconGear size={26} />, status: "soon" },
  { key: "manufacturing", name: "Manufacturing", line: "Shift start-up, running the line, shift handover.", roles: "In development", icon: <IconFactory size={26} />, status: "soon" },
];

// Standalone demo pages in /public, opened in a new tab. Same size and shape as the "Open …" buttons, but outline.
const DEMOS = [
  { label: "Maintenance demo 2", href: "/maintenance-demo-2.html" },
  { label: "Laptop repair demo", href: "/laptop-repair/index.html" },
];
const DEMO_BUTTON =
  "inline-flex min-h-[56px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-[var(--fl-radius-md)] border border-primary bg-surface px-5 text-[17px] font-semibold text-primary-ink shadow-card transition hover:bg-primary-soft sm:w-[300px]";

function StatusChip({ status }: { status: Dept["status"] }) {
  if (status === "live")
    return (
      <Chip tone="green" size="sm">
        <span aria-hidden className="mr-1.5 size-2 rounded-full bg-primary-ink" />
        Live
      </Chip>
    );
  if (status === "demo")
    return (
      <Chip tone="amber" size="sm">
        Demo
      </Chip>
    );
  return (
    <Chip tone="gray" size="sm">
      Coming soon
    </Chip>
  );
}

function DeptCard({ d }: { d: Dept }) {
  const soon = d.status === "soon";
  return (
    <Card
      testId={`dept-${d.key}`}
      className={cx("flex flex-col gap-4 px-6 py-6", d.status === "live" && "border-2 border-primary", soon && "bg-surface-2 shadow-none")}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          aria-hidden
          className={cx("flex size-14 items-center justify-center rounded-[14px]", soon ? "border border-line bg-surface text-muted" : "bg-primary text-on-strong")}
        >
          {d.icon}
        </span>
        <StatusChip status={d.status} />
      </div>
      <h2 className={cx("text-[26px] font-bold leading-tight", soon ? "text-ink-2" : "text-ink")}>{d.name}</h2>
      <p className={cx("text-[17px]", soon ? "text-muted" : "text-ink-2")}>{d.line}</p>
      <span className="flex-1" />
      <p className="text-[14px] text-muted">{d.roles}</p>
      {d.href ? (
        <ButtonLink variant="primary" href={d.href} className="w-full">
          Open {d.name} →
        </ButtonLink>
      ) : (
        <button type="button" disabled className="inline-flex min-h-[56px] w-full cursor-not-allowed items-center justify-center rounded-[var(--fl-radius-md)] bg-surface-3 text-[17px] font-semibold text-subtle">
          Not available yet
        </button>
      )}
    </Card>
  );
}

export default function Departments() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-page">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-8 py-4 lg:px-12">
        <Logo />
        <p className="text-[15px] text-muted">Plant: Press shop demo · Need access? Ask your admin.</p>
      </header>
      <section className="flex flex-col gap-4 border-b border-primary-line bg-primary-soft px-8 py-12 lg:px-12">
        <p className="text-[13px] font-bold tracking-[0.12em] text-primary-ink uppercase">The FactoryLens AI platform</p>
        <h1 className="text-[36px] leading-[1.08] font-bold tracking-tight text-ink lg:text-[52px]">Choose your department</h1>
        <p className="max-w-[900px] text-[20px] text-ink-2">
          One platform, one sign-in style. Every department gets AI-guided work on the shop floor, live views for supervisors and better standards for engineers.
        </p>
      </section>
      <section className="flex flex-col gap-6 px-8 py-10 lg:px-12">
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {DEPTS.map((d) => (
            <DeptCard key={d.key} d={d} />
          ))}
        </div>
        <p className="text-[15px] text-muted">Pick a department to go to its sign-in. You only see the roles your account is allowed to use.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-5">
          {DEMOS.map((d) => (
            <a key={d.href} href={d.href} target="_blank" rel="noopener noreferrer" className={DEMO_BUTTON}>
              ▶ {d.label}
            </a>
          ))}
        </div>
      </section>
    </main>
  );
}
