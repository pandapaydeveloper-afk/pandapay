# Preparación de PandaPay para Android e iOS con Capacitor

PandaPay utiliza Next.js App Router con SSR y API routes protegidas. Para empaquetarlo en Google Play Store y Apple App Store mediante **Capacitor**:

## 1. Arquitectura recomendada (Live App Shell)

En lugar de exportar estáticamente las rutas SSR/API, la app nativa apunta al despliegue HTTPS productivo (Vercel) mediante `server.url` en `capacitor.config.json`, manteniendo:
- Cookies de sesión HttpOnly seguras y Supabase Auth.
- Service Worker (`/sw.js`) + `localStorage` para mostrar `/mis-qr` sin señal dentro del boliche.
- Permisos nativos de cámara (`NSCameraUsageDescription` / `CAMERA`) para el escáner QR de `/staff/door` y `/staff/bar`.

## 2. Pasos de inicialización (cuando se prepare el build móvil)

```bash
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
```

Luego configurar `server.url` apuntando al dominio productivo (por ejemplo `https://app.paypanda.online`) en `capacitor.config.json` y sincronizar:

```bash
npx cap add android
npx cap add ios
npx cap sync
```

## 3. Deep Links y Mercado Pago

- Configurar **App Links (Android)** y **Universal Links (iOS)** para que los `back_urls` de Mercado Pago (`/checkout/resultado`) y los callbacks de Google/Apple OAuth regresen directamente dentro de la app.
- El helper `src/lib/native/platform.ts` ya detecta `Capacitor.isNativePlatform()` sin acoplar dependencias nativas al bundle web.
