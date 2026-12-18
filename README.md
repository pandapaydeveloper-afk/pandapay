# PandaPay

Plataforma digital multi-boliche para el descubrimiento de establecimientos nocturnos por cercanía, compra de entradas (General y VIP con cupo máximo) y consumiciones (con preventas promocionales y marca de agua automática), pagos mediante Mercado Pago (Split Payments 1:N y Cobro Centralizado) y emisión de códigos QR individuales de un solo uso.

---

## Stack Tecnológico

- **Framework:** Next.js (App Router) + TypeScript
- **Estilos:** Tailwind CSS (sistema visual Liquid Glass nocturno)
- **Base de Datos y Servicios:** Supabase (PostgreSQL + PostGIS + Auth + Storage)
- **Procesamiento de Imágenes:** `sharp` (marca de agua automática en esquina inferior derecha)
- **Pruebas:** Vitest (unitarias, seguridad e integración contra Supabase)
- **CI/CD, Hosting y Móvil:** GitHub Actions + Vercel (con Cron) + PWA / Capacitor

---

## Módulos y Rutas Principales

- **App Cliente:** `/`, `/explorar` (lista + mapa interactivo), `/boliche/[slug]` (perfil completo, carrusel dinámico + lightbox, video, redes, horarios, entradas General/VIP, barra con preventas `% OFF`), `/mis-qr` (billetera agrupada con desbloqueo 30 min antes y estado *Preparando* con PIN), `/mis-compras` (historial de órdenes), `/checkout/resultado`
- **App Staff Operativo:** `/staff/login`, `/staff/door`, `/staff/bar`
- **Panel Admin (Dueño / Encargados):** `/admin`, `/admin/boliche`, `/admin/carrusel`, `/admin/horarios`, `/admin/entradas`, `/admin/consumiciones`, `/admin/consumiciones/preventa`, `/admin/equipo`, `/admin/finanzas`, `/admin/auditoria`
- **Superadmin:** `/superadmin/login` (con soporte MFA TOTP), `/superadmin`

---

## Scripts Disponibles

```bash
npm run dev              # Servidor de desarrollo local
npm run typecheck        # Verificación estricta de TypeScript
npm run lint             # Validación ESLint
npm run test             # Pruebas unitarias y de seguridad locales (Vitest)
npm run test:integration # Pruebas reales contra proyecto Supabase de desarrollo
npm run build            # Compilación de producción Next.js
```

---

## Variables de Entorno y Despliegue

1. Copiar `.env.example` a `.env.local` para desarrollo local. Nunca subir `.env.local` ni claves reales a GitHub.
2. En **Supabase SQL Editor**, aplicar en orden las migraciones versionadas de `supabase/migrations/` (`0001` a `0016`).
3. En **Vercel**, configurar las variables de entorno de producción (incluyendo `NEXT_PUBLIC_APP_URL`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `QR_SIGNING_SECRET`, `CRON_SECRET` y credenciales Supabase). El cron `/api/cron/release-expired` está configurado en `vercel.json`.
4. **Capacitor (Android / iOS):** `capacitor.config.json` deja definida la identidad móvil (`online.paypanda.app`). Para empaquetar las apps nativas, apuntar el `server.url` de Capacitor a la URL HTTPS productiva de Vercel y ejecutar `npx cap add android` / `npx cap add ios` + `npx cap sync`.
