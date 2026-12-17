/**
 * Limitador de tasa en memoria para desarrollo y validación estructural.
 * En producción distribuida se reemplazará por almacenamiento compartido (Redis/KV)
 * manteniendo exactamente la misma interfaz.
 */

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
}

const buckets = new Map<string, { count: number; resetAtMs: number }>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  nowMs: number = Date.now(),
): RateLimitResult {
  const current = buckets.get(key);

  if (!current || nowMs >= current.resetAtMs) {
    const resetAtMs = nowMs + windowMs;
    buckets.set(key, { count: 1, resetAtMs });
    return { allowed: true, remaining: Math.max(0, maxRequests - 1), resetAtMs };
  }

  if (current.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAtMs: current.resetAtMs };
  }

  current.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - current.count),
    resetAtMs: current.resetAtMs,
  };
}
