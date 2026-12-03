// The sign-in pages. Quality: /signin (Quality Technician), /supervisor/signin (Supervisor) and /dashboard/signin
// (Quality Engineer) are one page. Maintenance: /maintenance/signin, the same page with its own text and modes.
// The mode cards say which part of the app to sign in to; the page's own mode is picked first.
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ds";
import { IconArrowLeft } from "@/components/ds/icons";
import { safeNext, type Area, type Department } from "@/lib/auth/roles";
import { Logo, Tick } from "../ui";
import { SignInForm } from "./SignInForm";

const COPY: Record<Department, { badge: string; eyebrow: string; headline: string; sub: string; ticks: string[]; steps: { who: string; what: string }[] }> = {
  quality: {
    badge: "Quality",
    eyebrow: "FactoryLens Quality · Part of the FactoryLens AI platform",
    headline: "Quality, guided by AI. Every check, every step.",
    sub: "Quality Technicians follow the SOP with AI guidance, Supervisors see every check live, and Quality Engineers improve the SOP from the best sessions.",
    ticks: ["Every check follows the SOP, step by step.", "Work is saved on the tablet as you go.", "Supervisors and Quality Engineers see each check as it happens."],
    steps: [
      { who: "Technician", what: "follows the SOP on smart glasses" },
      { who: "Supervisor", what: "watches checks live" },
      { who: "Engineer", what: "updates the SOP from the best sessions" },
    ],
  },
  maintenance: {
    badge: "Maintenance",
    eyebrow: "FactoryLens Maintenance · Part of the FactoryLens AI platform",
    headline: "Maintenance, guided by AI. Every machine, every job.",
    sub: "One place for breakdown repairs, preventive maintenance, spare parts, contractors and compliance. Technicians work hands-free on smart glasses, Supervisors see the floor live, and Reliability Engineers cut downtime and maintenance cost.",
    ticks: [
      "Breakdowns and PMs guided step by step, with lock-out first.",
      "Spare parts, contractors and sensors tracked against each job.",
      "Every job recorded, so labour, parts and downtime costs are visible.",
    ],
    steps: [
      { who: "Technician", what: "does the job, guided" },
      { who: "Supervisor", what: "sees every job live" },
      { who: "Engineer", what: "cuts cost and downtime" },
    ],
  },
};

async function Form({ area, dept, searchParams }: { area: Area; dept: Department; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <SignInForm area={area} dept={dept} next={safeNext(sp.next, area)} />;
}

export function SignInPage({
  area,
  dept = "quality",
  searchParams,
}: {
  area: Area;
  dept?: Department;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const c = COPY[dept];
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-page lg:flex-row">
      <section className="flex flex-col gap-10 border-b border-primary-line bg-primary-soft px-8 py-8 lg:w-[46%] lg:justify-between lg:border-r lg:border-b-0 lg:px-14 lg:py-12">
        <span className="flex flex-wrap items-center gap-3">
          <Logo />
          <span className="rounded-full border border-primary-line bg-surface px-3 py-0.5 text-[13px] font-semibold text-primary-ink">{c.badge}</span>
          <Link href="/departments" className="ml-auto inline-flex items-center gap-1.5 text-[14px] font-semibold text-primary-ink hover:underline" data-testid="all-departments">
            <IconArrowLeft size={16} />
            All departments
          </Link>
        </span>
        <div className="flex flex-col gap-4">
          <p className="text-[13px] font-bold tracking-wide text-primary-ink uppercase">{c.eyebrow}</p>
          <p className="text-[36px] leading-[1.08] font-bold tracking-tight text-ink lg:text-[52px]">{c.headline}</p>
          <p className="text-[20px] text-ink-2">{c.sub}</p>
        </div>
        <div className="flex flex-col gap-8">
          <ul className="flex flex-col gap-3" data-testid="signin-ticks">
            {c.ticks.map((t) => (
              <li key={t} className="flex items-start gap-3 text-[17px] text-ink-2">
                <Tick size={24} />
                <span>{t}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-3" data-testid="how-it-works">
            <p className="text-[14px] font-semibold tracking-wide text-primary-ink uppercase">How it works</p>
            <ol className="grid gap-3 sm:grid-cols-3">
              {c.steps.map((st, i) => (
                <li key={st.who} className="flex items-start gap-2.5 rounded-[var(--fl-radius-md)] border border-primary-line bg-surface px-3 py-3">
                  <span aria-hidden className="flex size-7 flex-none items-center justify-center rounded-full bg-primary text-[14px] font-bold text-on-strong">
                    {i + 1}
                  </span>
                  <span className="text-[14px] leading-snug text-ink-2">
                    <b className="text-ink">{st.who}</b> {st.what}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
      <section className="flex flex-1 items-center justify-center px-6 py-10">
        <Card className="flex w-full max-w-[560px] flex-col gap-5 px-8 py-8">
          <div className="flex flex-col gap-1">
            <h1 className="text-[36px] font-bold">Sign in</h1>
            <p className="text-[16px] text-ink-2">Pick how you work, then sign in.</p>
          </div>
          <Suspense fallback={<div className="h-[520px]" aria-hidden />}>
            <Form area={area} dept={dept} searchParams={searchParams} />
          </Suspense>
          <p className="text-[14px] text-muted">Accounts are created by an admin. Forgot your password? Ask your admin to reset it.</p>
        </Card>
      </section>
    </main>
  );
}
