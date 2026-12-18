import { createHmac } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const venueId = (searchParams.get("venueId") ?? "").trim();
  if (!venueId) {
    return NextResponse.json({ error: "Falta venueId." }, { status: 400 });
  }

  const guard = await requireVenueApiPermission(venueId, { requireOwner: true });
  if (!guard.ok) return guard.response;

  const clientId = process.env.MP_CLIENT_ID ?? "";
  const stateSecret =
    process.env.MP_CLIENT_SECRET || process.env.QR_SIGNING_SECRET || "";

  if (!clientId || !stateSecret) {
    return NextResponse.json(
      {
        error:
          "Faltan MP_CLIENT_ID y MP_CLIENT_SECRET en las variables del servidor.",
      },
      { status: 503 },
    );
  }

  const { appUrl } = getPublicEnv();
  const redirectUri = `${appUrl}/api/mercadopago/oauth/callback`;
  const payload = `${venueId}:${guard.actor.profile.id}:${Date.now()}`;
  const sig = createHmac("sha256", stateSecret)
    .update(payload, "utf8")
    .digest("hex");
  const state = Buffer.from(`${payload}:${sig}`, "utf8").toString("base64url");

  const authUrl = new URL("https://auth.mercadopago.com/authorization");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("platform_id", "mp");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("redirect_uri", redirectUri);

  return NextResponse.redirect(authUrl.toString());
}
