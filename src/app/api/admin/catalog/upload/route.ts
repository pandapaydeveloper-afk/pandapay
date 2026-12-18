import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(request: NextRequest) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Formulario inválido." }, { status: 400 });
  }

  const venueId = String(formData.get("venueId") ?? "").trim();
  const folder = String(formData.get("folder") ?? "products").trim();
  const file = formData.get("file");

  if (!venueId || !(file instanceof File)) {
    return NextResponse.json(
      { error: "Falta venueId o archivo de imagen." },
      { status: 400 },
    );
  }

  if (!["products", "branding"].includes(folder)) {
    return NextResponse.json({ error: "Carpeta inválida." }, { status: 400 });
  }

  const guard = await requireVenueApiPermission(
    venueId,
    folder === "branding"
      ? { requireOwner: true }
      : { requiredPermission: "products.manage" },
  );
  if (!guard.ok) return guard.response;

  const ext = ALLOWED_TYPES[file.type];
  if (!ext) {
    return NextResponse.json(
      { error: "Formato no permitido. Usá JPG, PNG o WebP." },
      { status: 400 },
    );
  }

  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "La imagen debe pesar menos de 4 MB." },
      { status: 400 },
    );
  }

  const objectPath = `venues/${venueId}/${folder}/${randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const admin = createSupabaseAdminClient();
  const { error: uploadErr } = await admin.storage
    .from("venue-assets")
    .upload(objectPath, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadErr) {
    return NextResponse.json(
      { error: `Error subiendo imagen: ${uploadErr.message}` },
      { status: 400 },
    );
  }

  const { data: publicUrlData } = admin.storage
    .from("venue-assets")
    .getPublicUrl(objectPath);

  return NextResponse.json({
    path: objectPath,
    publicUrl: publicUrlData.publicUrl,
  });
}
