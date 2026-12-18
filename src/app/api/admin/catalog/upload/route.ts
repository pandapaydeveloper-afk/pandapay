import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import {
  resolveWatermarkLogoBuffer,
  watermarkProductImage,
} from "@/lib/media/watermark";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const venueId = formData.get("venueId");
    const folder = formData.get("folder");
    const file = formData.get("file");

    if (typeof venueId !== "string" || !venueId) {
      return NextResponse.json(
        { error: "venueId es obligatorio." },
        { status: 400 },
      );
    }

    if (
      typeof folder !== "string" ||
      !["products", "branding", "gallery"].includes(folder)
    ) {
      return NextResponse.json(
        { error: "folder debe ser 'products', 'branding' o 'gallery'." },
        { status: 400 },
      );
    }

    const guard = await requireVenueApiPermission(
      venueId,
      folder === "products"
        ? { requiredPermission: "products.manage" }
        : { requireOwner: true },
    );
    if (!guard.ok) return guard.response;

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No se adjuntó ningún archivo válido." },
        { status: 400 },
      );
    }

    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: "Formato no soportado. Usá JPG, PNG o WebP." },
        { status: 400 },
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "La imagen supera el máximo de 4 MB." },
        { status: 400 },
      );
    }

    const objectPath = `venues/${venueId}/${folder}/${randomUUID()}.${ext}`;
    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const admin = createSupabaseAdminClient();

    let uploadBuffer: Buffer = rawBuffer;
    let contentType = file.type;
    let watermarked = false;

    if (folder === "products") {
      const { data: venueRow } = await admin
        .from("venues")
        .select("logo_url")
        .eq("id", venueId)
        .maybeSingle();

      const logoBuffer = await resolveWatermarkLogoBuffer(
        (venueRow?.logo_url as string | null | undefined) ?? null,
      );
      const stamped = await watermarkProductImage({
        imageBuffer: rawBuffer,
        mimeType: file.type,
        logoBuffer,
      });
      uploadBuffer = stamped.buffer;
      contentType = stamped.mimeType;
      watermarked = logoBuffer !== null;
    }

    const { error: uploadErr } = await admin.storage
      .from("venue-assets")
      .upload(objectPath, uploadBuffer, {
        contentType,
        upsert: false,
        cacheControl: "3600",
      });

    if (uploadErr) {
      return NextResponse.json(
        { error: `Error subiendo imagen: ${uploadErr.message}` },
        { status: 500 },
      );
    }

    const { data: urlData } = admin.storage
      .from("venue-assets")
      .getPublicUrl(objectPath);

    return NextResponse.json(
      {
        path: objectPath,
        publicUrl: urlData.publicUrl,
        watermarked,
      },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Error procesando subida de archivo.",
      },
      { status: 500 },
    );
  }
}
