import type { NextRequest } from "next/server";
import { requireApiUser } from "@/lib/auth/server";
import { ActionError, startTicket } from "@/lib/maintenance/server";
import { errorResponse } from "@/lib/server/http";

const isId = (id: string) => /^[A-Za-z0-9_-]{1,64}$/.test(id);

/** Start on a breakdown ticket assigned to the signed-in Maintenance Technician: asset, fault and guide come from it. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/maintenance/repairs/[id]/start">) {
  try {
    const user = await requireApiUser(req, "maint");
    if (user instanceof Response) return user;
    const { id } = await ctx.params;
    if (!isId(id)) return Response.json({ error: "Not a repair id" }, { status: 400 });
    try {
      const started = await startTicket(user, id);
      // Someone else's ticket looks the same as one that does not exist.
      if (!started) return Response.json({ error: "No such ticket" }, { status: 404 });
      return Response.json({ id: started });
    } catch (e) {
      if (e instanceof ActionError) return Response.json({ error: e.message }, { status: 409 });
      throw e;
    }
  } catch (e) {
    return errorResponse(e);
  }
}
