import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

async function handleReleaseExpired(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET ?? "";
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc("release_expired_order_reservations");
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ releasedOrders: data ?? 0 });
}

export async function GET(request: NextRequest) {
  return handleReleaseExpired(request);
}

export async function POST(request: NextRequest) {
  return handleReleaseExpired(request);
}
