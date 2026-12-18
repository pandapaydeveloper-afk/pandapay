import { NextResponse } from "next/server";
import { hasSupabasePublicConfig } from "@/lib/env";

export async function GET() {
  return NextResponse.json(
    {
      service: "pandapay",
      status: "ok",
      supabaseConfigured: hasSupabasePublicConfig(),
      qrSigningConfigured: Boolean(process.env.QR_SIGNING_SECRET),
      mercadoPagoConfigured: Boolean(process.env.MP_ACCESS_TOKEN),
      webhookSecretConfigured: Boolean(process.env.MP_WEBHOOK_SECRET),
      cronSecretConfigured: Boolean(process.env.CRON_SECRET),
      timestamp: new Date().toISOString(),
    },
    { status: 200 },
  );
}
