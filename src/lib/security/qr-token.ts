import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Genera un token opaco criptográficamente seguro y su hash SHA-256 para persistir en qr_passes.
 * Uso reservado a etapas posteriores de emisión/validación QR.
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
 * Comparación en tiempo constante para evitar ataques de temporización sobre hashes.
 */
export function verifyQrTokenHash(rawToken: string, expectedHash: string): boolean {
  const actualBuf = Buffer.from(hashQrToken(rawToken), "utf8");
  const expectedBuf = Buffer.from(expectedHash, "utf8");
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}
