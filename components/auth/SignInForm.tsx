"use client";
import { useActionState } from "react";
import { signIn, type SignInState } from "@/app/auth-actions";
import { Button, Field, Input, StateBanner } from "@/components/ds";

/** Email, password and "Sign in". Where the person goes next comes from their role. */
export function SignInForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, {});
  return (
    <form action={action} className="flex flex-col gap-4" aria-busy={pending}>
      <input type="hidden" name="next" value={next} />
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
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
