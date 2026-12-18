import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { encryptMpOAuthPayload } from "@/modules/payments/mercadopago";

function verifyOAuthState(
  encodedState: string,
  secret: string,
): { venueId: string; profileId: string } | null {
  try {
    const raw = Buffer.from(encodedState, "base64url").toString("utf8");
    const [venueId, profileId, ts, sig] = raw.split(":");
    if (!venueId || !profileId || !ts || !sig) return null;

    // Ventana máxima de 15 minutos
    if (Date.now() - Number(ts) > 15 * 60 * 1000) return null;

    const expected = createHmac("sha256", secret)
      .update(`${venueId}:${profileId}:${ts}`, "utf8")
      .digest("hex");

    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(sig, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

    return { venueId, profileId };
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code") ?? "";
  const state = searchParams.get("state") ?? "";
  const { appUrl } = getPublicEnv();

  const clientId = process.env.MP_CLIENT_ID ?? "";
  const clientSecret = process.env.MP_CLIENT_SECRET ?? "";
  const stateSecret = clientSecret || process.env.QR_SIGNING_SECRET || "";

  const parsed = verifyOAuthState(state, stateSecret);
  if (!code || !parsed || !clientId || !clientSecret) {
    return NextResponse.redirect(`${appUrl}/admin/finanzas?mp_oauth=error`);
  }

  const tokenRes = await fetch("https://api.mercadopago.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "authorization_code",
      code,
      redirect_uri: `${appUrl}/api/mercadopago/oauth/callback`,
    }),
  });

  if (!tokenRes.ok) {
    return NextResponse.redirect(`${appUrl}/admin/finanzas?mp_oauth=token_error`);
  }

  const tokenData = (await tokenRes.json()) as {
    access_token: string;
    refresh_token?: string;
    user_id: number | string;
    expires_in?: number;
  };

  const encrypted = encryptMpOAuthPayload({
    access_token: tokenData.access_token,
    refresh_token: tokenData.refresh_token ?? null,
    expires_in: tokenData.expires_in ?? null,
    linked_at: new Date().toISOString(),
  });

  const admin = createSupabaseAdminClient();
  await admin
    .from("venue_payment_settings")
    .update({
      mp_collector_id: String(tokenData.user_id),
      mp_split_consent_status: "active",
      mp_oauth_data_encrypted: encrypted,
      updated_by: parsed.profileId,
    })
    .eq("venue_id", parsed.venueId);

  await recordAuditLog({
    venueId: parsed.venueId,
    actorProfileId: parsed.profileId,
    actorRole: "owner",
    action: "mp_split_consent_linked",
    entityType: "venue_payment_settings",
    entityId: parsed.venueId,
    afterData: { mp_collector_id: String(tokenData.user_id) },
  });

  return NextResponse.redirect(`${appUrl}/admin/finanzas?mp_oauth=connected`);
}
