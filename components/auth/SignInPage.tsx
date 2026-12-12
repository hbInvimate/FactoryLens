// The one sign-in page, /signin, for every department and role: email and password only. After sign-in each
// person goes to their own home, from their role (app/auth-actions.ts).
import { Suspense } from "react";
import { Card } from "@/components/ds";
import { Logo, Tick } from "../ui";
import { SignInForm } from "./SignInForm";

const COPY = {
  eyebrow: "The FactoryLens AI platform",
  headline: "One sign-in for every department.",
  sub: "Quality and Maintenance on one platform. Technicians work guided on the shop floor, Supervisors see the floor live, and Engineers improve the standards.",
  ticks: ["Sign in once: you go straight to your own pages.", "Work is saved as you go.", "Supervisors and Engineers see each job as it happens."],
  steps: [
    { who: "Technician", what: "does the work, guided step by step" },
    { who: "Supervisor", what: "sees every job live" },
    { who: "Engineer", what: "improves the standard" },
  ],
};

async function Form({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  // Checked again on the server after sign-in (safeNext): only the person's own pages.
  return <SignInForm next={typeof sp.next === "string" ? sp.next : ""} />;
}

export function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = COPY;
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-page lg:flex-row">
      <section className="flex flex-col gap-10 border-b border-primary-line bg-primary-soft px-8 py-8 lg:w-[46%] lg:justify-between lg:border-r lg:border-b-0 lg:px-14 lg:py-12">
        <span className="flex flex-wrap items-center gap-3">
          <Logo />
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
            <p className="text-[16px] text-ink-2">Use the email and password your admin gave you.</p>
          </div>
          <Suspense fallback={<div className="h-[260px]" aria-hidden />}>
            <Form searchParams={searchParams} />
          </Suspense>
          <p className="text-[14px] text-muted">Accounts are created by an admin. Forgot your password? Ask your admin to reset it.</p>
        </Card>
      </section>
    </main>
  );
}
