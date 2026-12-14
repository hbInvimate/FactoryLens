import type { NextRequest } from "next/server";
import { requireApiUser } from "@/lib/auth/server";
import { ActionError, maintDb } from "@/lib/maintenance/server";
import { parseTpmAction } from "@/lib/maintenance/tpmModel";
import { applyTpmAction, canOpenTpm, loadTpmTicket } from "@/lib/maintenance/tpmTicket";
import { errorResponse } from "@/lib/server/http";

const isId = (id: string) => /^[A-Za-z0-9_-]{1,64}$/.test(id);

async function own(req: NextRequest, ctx: RouteContext<"/api/maintenance/tpm/[id]">) {
  const user = await requireApiUser(req, "maint");
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  if (!isId(id)) return Response.json({ error: "Not a ticket id" }, { status: 400 });
  const found = await loadTpmTicket(await maintDb(), id);
  // Someone else's ticket looks the same as one that does not exist.
  if (!found || !canOpenTpm(user, found.userId)) return Response.json({ error: "No such ticket" }, { status: 404 });
  return { user, view: found.view };
}

/** The ticket as the screen shows it. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/maintenance/tpm/[id]">) {
  try {
    const r = await own(req, ctx);
    return r instanceof Response ? r : Response.json(r.view);
  } catch (e) {
    return errorResponse(e);
  }
}

/** One action from the ticket screen. Answers back with the ticket as stored. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/maintenance/tpm/[id]">) {
  try {
    const r = await own(req, ctx);
    if (r instanceof Response) return r;
    const action = parseTpmAction(await req.json().catch(() => null));
    if (!action) return Response.json({ error: "Not a TPM action" }, { status: 400 });
    try {
      await applyTpmAction(r.user, r.view, action);
    } catch (e) {
      if (e instanceof ActionError) return Response.json({ error: e.message }, { status: 409 });
      throw e;
    }
    const after = await loadTpmTicket(await maintDb(), r.view.id);
    return Response.json(after!.view);
  } catch (e) {
    return errorResponse(e);
  }
}
