"use client";

import { useEffect } from "react";

/**
 * Registra el Service Worker en entornos de producción para habilitar
 * la visualización offline de la billetera Mis QR cuando hay baja señal.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Silencioso si el navegador bloquea o no soporta SW en este origen
    });
  }, []);

  return null;
}
