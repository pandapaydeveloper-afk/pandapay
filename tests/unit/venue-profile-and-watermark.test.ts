import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  resolveWatermarkLogoBuffer,
  watermarkProductImage,
} from "@/lib/media/watermark";
import {
  MAX_VENUE_GALLERY_PHOTOS,
  sanitizeGalleryUrls,
  sanitizePromoVideoUrl,
  sanitizeVenueSocialLinks,
} from "@/modules/venues/contracts";

describe("Perfil del boliche: galería, video y redes sociales", () => {
  it("acepta hasta 10 fotos únicas válidas y rechaza la 11.ª", () => {
    const validTen = Array.from(
      { length: MAX_VENUE_GALLERY_PHOTOS },
      (_, i) => `https://cdn.example.com/photo-${i + 1}.jpg`,
    );

    const okRes = sanitizeGalleryUrls([...validTen, validTen[0]!]);
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.urls).toHaveLength(10);
    }

    const eleven = [
      ...validTen,
      "https://cdn.example.com/photo-11.jpg",
    ];
    const failRes = sanitizeGalleryUrls(eleven);
    expect(failRes.ok).toBe(false);
  });

  it("rechaza URLs inválidas o esquemas peligrosos en galería y video", () => {
    const badGallery = sanitizeGalleryUrls(["javascript:alert(1)"]);
    expect(badGallery.ok).toBe(false);

    const badVideo = sanitizePromoVideoUrl("data:video/mp4;base64,AAAA");
    expect(badVideo.ok).toBe(false);

    const okVideo = sanitizePromoVideoUrl(
      "https://demo.supabase.co/storage/v1/object/public/venue-assets/intro.mp4",
    );
    expect(okVideo).toEqual({
      ok: true,
      url: "https://demo.supabase.co/storage/v1/object/public/venue-assets/intro.mp4",
    });

    const emptyVideo = sanitizePromoVideoUrl("");
    expect(emptyVideo).toEqual({ ok: true, url: null });
  });

  it("normaliza redes sociales y bloquea protocolos inseguros", () => {
    const valid = sanitizeVenueSocialLinks({
      instagram: "@amattis.club",
      tiktok: "@amattis_ok",
      facebook: "amattisclub",
      whatsapp: "+54 9 341 555 0199",
      website: "amattisclub.com",
    });

    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.links).toEqual({
        instagram: "https://instagram.com/amattis.club",
        tiktok: "https://www.tiktok.com/@amattis_ok",
        facebook: "https://facebook.com/amattisclub",
        whatsapp: "https://wa.me/5493415550199",
        website: "https://amattisclub.com/",
      });
    }

    const malicious = sanitizeVenueSocialLinks({
      instagram: "javascript:alert(1)",
    });
    expect(malicious.ok).toBe(false);
  });
});

describe("Marca de agua automática en fotos de ítems", () => {
  it("resuelve el logo fallback oficial de PandaPay cuando el boliche no tiene logo", async () => {
    const logo = await resolveWatermarkLogoBuffer(null);
    expect(logo).not.toBeNull();
    expect(logo!.byteLength).toBeGreaterThan(1000);
  });

  it("estampa el logo en la esquina inferior derecha sin alterar la esquina superior izquierda", async () => {
    const baseBuffer = await sharp({
      create: {
        width: 400,
        height: 300,
        channels: 3,
        background: { r: 240, g: 240, b: 240 },
      },
    })
      .png()
      .toBuffer();

    const customLogoBuffer = await sharp({
      create: {
        width: 80,
        height: 80,
        channels: 4,
        background: { r: 255, g: 107, b: 43, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const result = await watermarkProductImage({
      imageBuffer: baseBuffer,
      mimeType: "image/png",
      logoBuffer: customLogoBuffer,
    });

    expect(result.mimeType).toBe("image/png");
    const outMeta = await sharp(result.buffer).metadata();
    expect(outMeta.width).toBe(400);
    expect(outMeta.height).toBe(300);

    const { data, info } = await sharp(result.buffer)
      .raw()
      .toBuffer({ resolveWithObject: true });

    // Píxel en esquina superior izquierda (10, 10) debe permanecer claro
    const topLeftIdx = (10 * info.width + 10) * info.channels;
    expect(data[topLeftIdx]).toBeGreaterThan(230);

    // Píxel en esquina inferior derecha dentro del badge (370, 270) debe reflejar la marca de agua
    const bottomRightIdx = (270 * info.width + 370) * info.channels;
    const isTinted =
      data[bottomRightIdx]! !== data[topLeftIdx]! ||
      data[bottomRightIdx + 1]! !== data[topLeftIdx + 1]! ||
      data[bottomRightIdx + 2]! !== data[topLeftIdx + 2]!;
    expect(isTinted).toBe(true);
  });
});
