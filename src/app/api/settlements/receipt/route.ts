import { NextResponse, type NextRequest } from "next/server";
import { hasVenuePermission, isSuperadminActor } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedActor } from "@/modules/auth/server";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function guessContentType(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export async function GET(request: NextRequest) {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const payoutId = request.nextUrl.searchParams.get("payoutId")?.trim() ?? "";
  if (!UUID_REGEX.test(payoutId)) {
    return NextResponse.json(
      { error: "Identificador de liquidación inválido." },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: payout, error: payoutErr } = await admin
    .from("venue_payouts")
    .select("id, venue_id, receipt_url, transfer_reference")
    .eq("id", payoutId)
    .maybeSingle();

  if (payoutErr || !payout) {
    return NextResponse.json(
      { error: "Liquidación no encontrada." },
      { status: 404 },
    );
  }

  const isSuper = isSuperadminActor(actor.security);
  const canViewVenuePayout =
    hasVenuePermission(actor.security, payout.venue_id as string, "reports.view") ||
    hasVenuePermission(actor.security, payout.venue_id as string, "sales.view");

  if (!isSuper && !canViewVenuePayout) {
    return NextResponse.json(
      { error: "No tenés permisos para consultar este comprobante." },
      { status: 403 },
    );
  }

  const receiptPath = payout.receipt_url as string | null;
  if (!receiptPath) {
    return NextResponse.json(
      { error: "Esta liquidación no tiene comprobante adjunto." },
      { status: 404 },
    );
  }

  if (receiptPath.startsWith("https://") || receiptPath.startsWith("http://")) {
    return NextResponse.redirect(receiptPath);
  }

  const { data: fileBlob, error: downloadErr } = await admin.storage
    .from("payout-receipts")
    .download(receiptPath);

  if (downloadErr || !fileBlob) {
    return NextResponse.json(
      { error: "No se pudo descargar el comprobante almacenado." },
      { status: 404 },
    );
  }

  const arrayBuffer = await fileBlob.arrayBuffer();
  const fileName = receiptPath.split("/").pop() || `comprobante-${payoutId}`;

  return new NextResponse(arrayBuffer, {
    status: 200,
    headers: {
      "Content-Type": fileBlob.type || guessContentType(receiptPath),
      "Content-Disposition": `inline; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
