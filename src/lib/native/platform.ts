/**
 * Detección segura sin dependencias externas del runtime nativo Capacitor (Android / iOS).
 */

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
}

export function isCapacitorNative(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (window as unknown as { Capacitor?: CapacitorBridge }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export function getRuntimePlatform(): "android" | "ios" | "web" {
  if (typeof window === "undefined") return "web";
  const cap = (window as unknown as { Capacitor?: CapacitorBridge }).Capacitor;
  const platform = cap?.getPlatform?.();
  if (platform === "android" || platform === "ios") {
    return platform;
  }
  return "web";
}
