import type { NextRequest } from "next/server";
import { requireApiUser } from "@/lib/auth/server";
import { parseAction } from "@/lib/maintenance/model";
import { ActionError, applyAction, canOpenRepair, loadRepair, maintDb } from "@/lib/maintenance/server";
import { errorResponse } from "@/lib/server/http";

const isId = (id: string) => /^[A-Za-z0-9_-]{1,64}$/.test(id);

async function own(req: NextRequest, ctx: RouteContext<"/api/maintenance/repairs/[id]">) {
  const { id } = await ctx.params;
  // The repair is read while the sign-in is checked: one round trip less. Nothing is shown or written before both.
  const loading = (async () => (isId(id) ? loadRepair(await maintDb(), id) : null))();
  loading.catch(() => {});
  const user = await requireApiUser(req, "maint");
  if (user instanceof Response) return user;
  if (!isId(id)) return Response.json({ error: "Not a repair id" }, { status: 400 });
  const found = await loading;
  // Someone else's repair looks the same as one that does not exist.
  if (!found || !canOpenRepair(user, found.userId)) return Response.json({ error: "No such repair" }, { status: 404 });
  return { user, view: found.view };
}

/** The repair as the screen shows it. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/maintenance/repairs/[id]">) {
  try {
    const r = await own(req, ctx);
    if (r instanceof Response) return r;
    return Response.json(r.view);
  } catch (e) {
    return errorResponse(e);
  }
}

/** One action from the repair screen. The screen has shown its result already; this stores it in one round trip. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/maintenance/repairs/[id]">) {
  try {
    const r = await own(req, ctx);
    if (r instanceof Response) return r;
    const action = parseAction(await req.json().catch(() => null));
    if (!action) return Response.json({ error: "Not a repair action" }, { status: 400 });
    try {
      await applyAction(r.user, r.view, action);
    } catch (e) {
      if (e instanceof ActionError) return Response.json({ error: e.message }, { status: 409 });
      throw e;
    }
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
