"use client";
import { useActionState, useState } from "react";
import { signInMaintenanceMode, signInMode, type SignInState } from "@/app/auth-actions";
import { Button, Field, Input, StateBanner, cx } from "@/components/ds";
import { DEPARTMENT_MODES, ROLE_LABEL, type Area, type Department } from "@/lib/auth/roles";

const ACTION = { quality: signInMode, maintenance: signInMaintenanceMode } as const;

/** The 3 mode cards, email, password and "Sign in as <mode>". `area`: the page's own mode, picked first. */
export function SignInForm({ area, next, dept = "quality" }: { area: Area; next: string; dept?: Department }) {
  const modes = DEPARTMENT_MODES[dept];
  const [mode, setMode] = useState<Area>(modes.some((m) => m.area === area) ? area : modes[0].area);
  const [state, action, pending] = useActionState<SignInState, FormData>(ACTION[dept], {});
  const picked = modes.find((m) => m.area === mode) ?? modes[0];
  return (
    <form action={action} className="flex flex-col gap-4" aria-busy={pending}>
      <input type="hidden" name="next" value={next} />
      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2 text-[16px] font-semibold text-ink">I am a</legend>
        {modes.map((m) => {
          const on = m.area === mode;
          return (
            <label
              key={m.area}
              data-testid={`mode-${m.role}`}
              className={cx(
                "flex min-h-[96px] cursor-pointer items-center gap-3 rounded-[var(--fl-radius-md)] border-2 px-4 py-2",
                on ? "border-primary bg-primary-soft" : "border-line bg-surface hover:bg-surface-2",
              )}
            >
              <input type="radio" name="area" value={m.area} checked={on} onChange={() => setMode(m.area)} className="size-5 accent-[var(--fl-primary)]" />
              <span className="flex flex-col">
                <span className={cx("text-[18px] font-semibold", on ? "text-primary-ink" : "text-ink")}>{m.label ?? ROLE_LABEL[m.role]}</span>
                <span className="text-[16px] text-ink-2">{m.text}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
      {state.error && (
        <StateBanner tone="red" role="alert" testId="signin-error">
          {state.error}
        </StateBanner>
      )}
      <Field label="Email" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="username" className="h-[56px] text-[16px]" required defaultValue={state.email ?? ""} autoFocus />
      </Field>
      <Field label="Password" htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" className="h-[56px] text-[16px]" required />
      </Field>
      <Button type="submit" variant="primary" disabled={pending} className="h-[56px] w-full text-[16px]">
        {pending ? "Signing in…" : `Sign in as ${picked.label ?? ROLE_LABEL[picked.role]}`}
      </Button>
    </form>
  );
}
