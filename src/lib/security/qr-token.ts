import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Obtiene el secreto criptográfico del servidor para firmar tokens QR individuales.
 */
export function getQrSigningSecret(): string {
  const secret = process.env.QR_SIGNING_SECRET ?? "";
  if (!secret || secret.length < 16 || secret.includes("reemplazar-con")) {
    throw new Error(
      "QR_SIGNING_SECRET no está configurada correctamente en el entorno del servidor.",
    );
  }
  return secret;
}

/**
 * Genera un token opaco criptográficamente seguro y su hash SHA-256.
 */
export function createQrTokenPair(): { rawToken: string; tokenHash: string } {
  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = hashQrToken(rawToken);
  return { rawToken, tokenHash };
}

/**
 * Calcula el hash SHA-256 determinístico del token QR para búsqueda indexada en BD.
 */
export function hashQrToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

/**
 * Deriva un token QR opaco determinístico y verificable para cada unidad comprada.
 * Permite guardar únicamente `token_hash` en PostgreSQL y reconstruir el QR para el comprador
 * autenticado sin exponer secretos ni persistir tokens en texto plano en la base de datos.
 */
export function deriveDeterministicQrToken(
  params: {
    qrPassId: string;
    orderItemId: string;
    unitIndex: number;
  },
  secret: string = getQrSigningSecret(),
): { rawToken: string; tokenHash: string } {
  const payload = `${params.qrPassId}:${params.orderItemId}:${params.unitIndex}`;
  const sig = createHmac("sha256", secret)
    .update(payload, "utf8")
    .digest("base64url");
  const rawToken = `pp1.${params.qrPassId}.${sig}`;
  return {
    rawToken,
    tokenHash: hashQrToken(rawToken),
  };
}

/**
 * Parsea el ID del pase desde un token escaneado `pp1.<uuid>.<sig>`.
 */
export function parseQrRawToken(
  rawToken: string,
): { qrPassId: string; signature: string } | null {
  const parts = rawToken.trim().split(".");
  if (parts.length !== 3 || parts[0] !== "pp1" || !parts[1] || !parts[2]) {
    return null;
  }
  return { qrPassId: parts[1], signature: parts[2] };
}

/**
 * Comparación en tiempo constante para evitar ataques de temporización sobre hashes.
 */
export function verifyQrTokenHash(rawToken: string, expectedHash: string): boolean {
  const actualBuf = Buffer.from(hashQrToken(rawToken), "utf8");
  const expectedBuf = Buffer.from(expectedHash, "utf8");
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}
