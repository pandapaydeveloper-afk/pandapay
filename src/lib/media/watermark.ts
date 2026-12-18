import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const FALLBACK_LOGO_PATH = path.join(
  process.cwd(),
  "public",
  "brand",
  "logo-app-icon.png",
);

function isSafeLogoFetchUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Obtiene el buffer del logo del boliche para marca de agua, con fallback
 * al ícono oficial de PandaPay si el boliche aún no subió un logo o falla la descarga.
 */
export async function resolveWatermarkLogoBuffer(
  venueLogoUrl?: string | null,
): Promise<Buffer | null> {
  if (venueLogoUrl && isSafeLogoFetchUrl(venueLogoUrl)) {
    try {
      const res = await fetch(venueLogoUrl, {
        signal: AbortSignal.timeout(3000),
      });
      const contentType = res.headers.get("content-type") ?? "";
      if (res.ok && contentType.startsWith("image/")) {
        const arr = await res.arrayBuffer();
        if (arr.byteLength > 0 && arr.byteLength <= 5 * 1024 * 1024) {
          return Buffer.from(arr);
        }
      }
    } catch {
      // Fallback al logo oficial de PandaPay
    }
  }

  try {
    return await readFile(FALLBACK_LOGO_PATH);
  } catch {
    return null;
  }
}

/**
 * Estampa automáticamente el logo pequeño en la esquina inferior derecha
 * de una imagen de producto/consumición preservando su formato original.
 */
export async function watermarkProductImage(options: {
  imageBuffer: Buffer;
  mimeType: string;
  logoBuffer: Buffer | null;
}): Promise<{ buffer: Buffer; mimeType: string }> {
  const { imageBuffer, mimeType, logoBuffer } = options;
  if (!logoBuffer) {
    return { buffer: imageBuffer, mimeType };
  }

  const baseImage = sharp(imageBuffer).rotate();
  const metadata = await baseImage.metadata();
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;

  if (width < 48 || height < 48) {
    return { buffer: imageBuffer, mimeType };
  }

  const minSide = Math.min(width, height);
  const badgeSize = Math.max(36, Math.min(Math.round(minSide * 0.16), 128));
  const margin = Math.max(8, Math.round(minSide * 0.03));
  const innerSize = Math.max(24, Math.round(badgeSize * 0.78));
  const innerOffset = Math.round((badgeSize - innerSize) / 2);
  const cornerRadius = Math.max(8, Math.round(badgeSize * 0.24));
  const innerRadius = Math.max(6, Math.round(innerSize * 0.22));

  const badgeBackdropSvg = Buffer.from(
    `<svg width="${badgeSize}" height="${badgeSize}" xmlns="http://www.w3.org/2000/svg">` +
      `<rect x="0" y="0" width="${badgeSize}" height="${badgeSize}" rx="${cornerRadius}" ry="${cornerRadius}" fill="rgba(11,10,16,0.72)" stroke="rgba(255,255,255,0.28)" stroke-width="1.5" />` +
      `</svg>`,
  );

  const innerMaskSvg = Buffer.from(
    `<svg width="${innerSize}" height="${innerSize}" xmlns="http://www.w3.org/2000/svg">` +
      `<rect x="0" y="0" width="${innerSize}" height="${innerSize}" rx="${innerRadius}" ry="${innerRadius}" fill="#ffffff" />` +
      `</svg>`,
  );

  const roundedLogo = await sharp(logoBuffer)
    .resize(innerSize, innerSize, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .ensureAlpha()
    .composite([{ input: innerMaskSvg, blend: "dest-in" }])
    .png()
    .toBuffer();

  const watermarkBadge = await sharp(badgeBackdropSvg)
    .composite([
      {
        input: roundedLogo,
        left: innerOffset,
        top: innerOffset,
      },
    ])
    .png()
    .toBuffer();

  const left = Math.max(0, width - badgeSize - margin);
  const top = Math.max(0, height - badgeSize - margin);

  const composited = baseImage.composite([
    {
      input: watermarkBadge,
      left,
      top,
    },
  ]);

  if (mimeType === "image/png") {
    return {
      buffer: await composited.png({ compressionLevel: 9 }).toBuffer(),
      mimeType: "image/png",
    };
  }

  if (mimeType === "image/webp") {
    return {
      buffer: await composited.webp({ quality: 88 }).toBuffer(),
      mimeType: "image/webp",
    };
  }

  return {
    buffer: await composited.jpeg({ quality: 88, mozjpeg: true }).toBuffer(),
    mimeType: "image/jpeg",
  };
}
