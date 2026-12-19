import { NextResponse } from "next/server";
import { getPublicEnv, hasSupabasePublicConfig } from "@/lib/env";

export async function GET() {
  const { supabaseUrl, supabaseAnonKey, appUrl } = getPublicEnv();
  const supabaseUrlConfigured =
    supabaseUrl.startsWith("https://") && !supabaseUrl.includes("TU-PROYECTO");
  const supabaseAnonKeyConfigured =
    supabaseAnonKey.length > 20 &&
    !supabaseAnonKey.includes("reemplazar-con");
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const supabaseServiceRoleConfigured =
    serviceRole.length > 20 && !serviceRole.includes("reemplazar-con");

  return NextResponse.json(
    {
      service: "pandapay",
      status: "ok",
      appUrl,
      supabaseConfigured: hasSupabasePublicConfig(),
      supabaseUrlConfigured,
      supabaseAnonKeyConfigured,
      supabaseServiceRoleConfigured,
      qrSigningConfigured: Boolean(process.env.QR_SIGNING_SECRET),
      mercadoPagoConfigured: Boolean(process.env.MP_ACCESS_TOKEN),
      webhookSecretConfigured: Boolean(process.env.MP_WEBHOOK_SECRET),
      cronSecretConfigured: Boolean(process.env.CRON_SECRET),
      timestamp: new Date().toISOString(),
    },
    { status: 200 },
  );
}
