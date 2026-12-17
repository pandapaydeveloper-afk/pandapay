import { NextResponse } from "next/server";
import { hasSupabasePublicConfig } from "@/lib/env";

export async function GET() {
  return NextResponse.json(
    {
      service: "pandapay",
      stage: "etapa-1-foundations",
      supabaseConfigured: hasSupabasePublicConfig(),
      timestamp: new Date().toISOString(),
    },
    { status: 200 },
  );
}
