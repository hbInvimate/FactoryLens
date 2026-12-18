// The Vercel cron (vercel.json, once a day at 03:00 UTC): runs the demo top-up (lib/maintenance/demoTopUp.ts). Protected by
// CRON_SECRET: Vercel sends it as "Authorization: Bearer <CRON_SECRET>"; anyone else gets 401.
import type { NextRequest } from "next/server";
import { demoTopUp } from "@/lib/maintenance/demoTopUp";
import { maintDb } from "@/lib/maintenance/server";
import { errorResponse } from "@/lib/server/http";

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET is not set." }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "Not allowed." }, { status: 401 });
  try {
    return Response.json(await demoTopUp(await maintDb()));
  } catch (e) {
    return errorResponse(e);
  }
}
