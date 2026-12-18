import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireSuperadminApi } from "@/modules/auth/api-guards";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ALLOWED_RECEIPT_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

export async function POST(request: NextRequest) {
  const guard = await requireSuperadminApi();
  if (!guard.ok) return guard.response;

  const contentType = request.headers.get("content-type") ?? "";
  let venueId = "";
  let transferReference = "";
  let notes = "";
  let receiptFile: File | null = null;

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Formulario de liquidación inválido." },
        { status: 400 },
      );
    }

    venueId = String(formData.get("venueId") ?? "").trim();
    transferReference = String(formData.get("transferReference") ?? "").trim();
    notes = String(formData.get("notes") ?? "").trim();
    const rawFile = formData.get("receipt");
    if (rawFile instanceof File && rawFile.size > 0) {
      receiptFile = rawFile;
    }
  } else {
    const body = (await request.json().catch(() => ({}))) as {
      venueId?: string;
      transferReference?: string;
      notes?: string;
    };
    venueId = (body.venueId ?? "").trim();
    transferReference = (body.transferReference ?? "").trim();
    notes = (body.notes ?? "").trim();
  }

  if (!UUID_REGEX.test(venueId)) {
    return NextResponse.json({ error: "Boliche inválido." }, { status: 400 });
  }

  if (transferReference.length < 3) {
    return NextResponse.json(
      {
        error:
          "Ingresá una referencia o número de comprobante válido (mínimo 3 caracteres).",
      },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  let uploadedReceiptPath: string | null = null;

  if (receiptFile) {
    const ext = ALLOWED_RECEIPT_TYPES[receiptFile.type];
    if (!ext) {
      return NextResponse.json(
        { error: "El comprobante debe ser JPG, PNG, WebP o PDF." },
        { status: 400 },
      );
    }
    if (receiptFile.size > MAX_RECEIPT_BYTES) {
      return NextResponse.json(
        { error: "El comprobante no puede superar los 5 MB." },
        { status: 400 },
      );
    }

    uploadedReceiptPath = `venues/${venueId}/payouts/${randomUUID()}.${ext}`;
    const buffer = Buffer.from(await receiptFile.arrayBuffer());

    const { error: uploadErr } = await admin.storage
      .from("payout-receipts")
      .upload(uploadedReceiptPath, buffer, {
        contentType: receiptFile.type,
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json(
        { error: `No se pudo subir el comprobante: ${uploadErr.message}` },
        { status: 400 },
      );
    }
  }

  const { data: rpcResult, error: rpcErr } = await admin.rpc(
    "register_centralized_payout",
    {
      p_venue_id: venueId,
      p_superadmin_id: guard.actor.profile.id,
      p_transfer_reference: transferReference,
      p_receipt_url: uploadedReceiptPath,
      p_notes: notes || null,
    },
  );

  if (rpcErr || !rpcResult) {
    if (uploadedReceiptPath) {
      await admin.storage.from("payout-receipts").remove([uploadedReceiptPath]);
    }
    return NextResponse.json(
      { error: rpcErr?.message ?? "No se pudo registrar la liquidación." },
      { status: 400 },
    );
  }

  const result = rpcResult as {
    payout_id: string;
    venue_id: string;
    total_transferred_cents: number;
    entries_settled: number;
    covered_from: string;
    covered_to: string;
  };

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: "superadmin",
    action: "payout.centralized_recorded",
    entityType: "venue_payout",
    entityId: result.payout_id,
    afterData: {
      totalTransferredCents: result.total_transferred_cents,
      entriesSettled: result.entries_settled,
      transferReference,
      hasReceipt: Boolean(uploadedReceiptPath),
    },
  });

  return NextResponse.json({ ok: true, payout: result }, { status: 201 });
}
