import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { hasVenuePermission } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const VIDEO_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 40 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      venueId?: string;
      kind?: "gallery" | "video";
      contentType?: string;
      fileSizeBytes?: number;
    };

    const venueId = body.venueId ?? "";
    const guard = await requireVenueApiPermission(venueId);
    if (!guard.ok) return guard.response;

    const canUploadGallery =
      guard.isSuperadminOverride ||
      guard.membership.role === "owner" ||
      hasVenuePermission(guard.actor.security, venueId, "products.manage") ||
      hasVenuePermission(guard.actor.security, venueId, "tickets.manage");

    if (
      (body.kind === "video" &&
        !guard.isSuperadminOverride &&
        guard.membership.role !== "owner") ||
      !canUploadGallery
    ) {
      return NextResponse.json(
        { error: "No tenés permisos para subir archivos multimedia." },
        { status: 403 },
      );
    }

    if (body.kind !== "gallery" && body.kind !== "video") {
      return NextResponse.json(
        { error: "kind debe ser 'gallery' o 'video'." },
        { status: 400 },
      );
    }

    const contentType = String(body.contentType ?? "").toLowerCase();
    const fileSizeBytes = Number(body.fileSizeBytes ?? 0);
    if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
      return NextResponse.json(
        { error: "Tamaño de archivo inválido." },
        { status: 400 },
      );
    }

    if (body.kind === "gallery") {
      const ext = IMAGE_TYPES[contentType];
      if (!ext) {
        return NextResponse.json(
          { error: "Formato no soportado para galería. Usá JPG, PNG o WebP." },
          { status: 400 },
        );
      }
      if (fileSizeBytes > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "Cada foto de galería admite como máximo 10 MB." },
          { status: 400 },
        );
      }
      const objectPath = `venues/${venueId}/gallery/${randomUUID()}.${ext}`;
      return await buildSignedUploadResponse(objectPath);
    }

    const videoExt = VIDEO_TYPES[contentType];
    if (!videoExt) {
      return NextResponse.json(
        { error: "Formato de video no soportado. Usá MP4, WebM o MOV." },
        { status: 400 },
      );
    }
    if (fileSizeBytes > MAX_VIDEO_BYTES) {
      return NextResponse.json(
        { error: "El video de presentación admite como máximo 40 MB." },
        { status: 400 },
      );
    }

    const objectPath = `venues/${venueId}/video/${randomUUID()}.${videoExt}`;
    return await buildSignedUploadResponse(objectPath);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Error preparando subida multimedia.",
      },
      { status: 500 },
    );
  }
}

async function buildSignedUploadResponse(objectPath: string) {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.storage
    .from("venue-assets")
    .createSignedUploadUrl(objectPath);

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo generar URL firmada de carga." },
      { status: 500 },
    );
  }

  const { data: urlData } = admin.storage
    .from("venue-assets")
    .getPublicUrl(objectPath);

  return NextResponse.json(
    {
      objectPath,
      token: data.token,
      signedUrl: data.signedUrl,
      publicUrl: urlData.publicUrl,
    },
    { status: 201 },
  );
}
