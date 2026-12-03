import type { NextRequest } from "next/server";
import { requireApiUser } from "@/lib/auth/server";
import { startRepair } from "@/lib/maintenance/server";
import { errorResponse } from "@/lib/server/http";

/** Start a repair: a new E-217 breakdown repair on Cold press 2 for the signed-in Maintenance Technician. */
export async function POST(req: NextRequest) {
  const user = await requireApiUser(req, "maint");
  if (user instanceof Response) return user;
  try {
    return Response.json({ id: await startRepair(user) }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
