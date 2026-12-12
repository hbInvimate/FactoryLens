"use server";
// Sign-in and sign-out. Every attempt is counted against the rate limit. The one sign-in page lets in any
// active account with a known role and sends it to its own home; signing in again inside a check also needs
// a role that may use the check app. Wrong password, unknown email, disabled account or wrong role all
// get the same message.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { addressHash, clearFailures, clientAddress, isLocked, recordFailure } from "@/lib/auth/attempts";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { GENERIC_SIGN_IN_ERROR, LOGIN_LIMIT, SIGN_IN_PATH, canUse, isRole, safeNext, type Area, type Role } from "@/lib/auth/roles";
import { AuthNotConfigured, authConn, authSecret, getAuth } from "@/lib/auth/server";
import { findUser, normalizeEmail } from "@/lib/auth/users";
import { NotConfigured } from "@/lib/server/repo";

export interface SignInState {
  error?: string;
  email?: string;
  /** Only from `signInHere`: signed in, stay on the page. */
  ok?: boolean;
}

let dummy: Promise<string> | null = null;
/** Checked against when there is no usable account, so a wrong email takes as long as a wrong password. */
const dummyHash = () => (dummy ??= hashPassword("not-a-real-password-for-timing"));

/**
 * Checks the limit, the account, the role and the password, and sets the cookie.
 * `area`: the role must be able to use it; null for any known role. Returns the role when signed in.
 */
async function attempt(area: Area | null, form: FormData): Promise<{ role: Role } | SignInState> {
  const email = normalizeEmail(String(form.get("email") ?? ""));
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password.", email };

  let role: Role | null = null;
  try {
    const h = await headers();
    // Ready before the account lookup: in test mode this also creates the test accounts on a fresh server.
    const auth = await getAuth();
    const { db } = await authConn();
    const addr = addressHash(clientAddress(h), authSecret());
    if (await isLocked(db, email, addr)) {
      return { error: `Too many attempts. Wait ${LOGIN_LIMIT.minutes} minutes, then try again.`, email };
    }
    const user = await findUser(db, email);
    if (user && !user.disabled && isRole(user.role) && (area === null || canUse(user.role, area))) {
      try {
        await auth.api.signInEmail({ body: { email, password, rememberMe: true }, headers: h });
        role = user.role;
      } catch {
        role = null;
      }
    } else {
      await verifyPassword(await dummyHash(), password);
    }
    if (!role) {
      await recordFailure(db, email, addr);
      return { error: GENERIC_SIGN_IN_ERROR, email };
    }
    await clearFailures(db, email, addr);
  } catch (e) {
    if (e instanceof AuthNotConfigured || e instanceof NotConfigured) return { error: e.message, email };
    throw e;
  }
  return { role };
}

/** The one sign-in page: on success, go on to `next` when it is the person's own page, otherwise to their home. */
export async function signIn(_prev: SignInState, form: FormData): Promise<SignInState> {
  const r = await attempt(null, form);
  if (!("role" in r)) return r;
  redirect(safeNext(form.get("next"), r.role));
}

/** Inside a running check, when the sign-in has ended: sign in without leaving the check. Same limit and rules. */
export async function signInHere(_prev: SignInState, form: FormData): Promise<SignInState> {
  const r = await attempt("check", form);
  return "role" in r ? { ok: true } : r;
}

export async function signOut(): Promise<void> {
  try {
    const auth = await getAuth();
    await auth.api.signOut({ headers: await headers() });
  } catch (e) {
    if (!(e instanceof AuthNotConfigured || e instanceof NotConfigured)) console.error(e);
  }
  redirect(SIGN_IN_PATH);
}
