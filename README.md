# PandaPay

Plataforma digital multi-boliche para el descubrimiento de establecimientos nocturnos por cercanía, compra de entradas y consumiciones, pagos mediante Mercado Pago (Split Payments 1:N y Cobro Centralizado) y emisión de códigos QR individuales de un solo uso.

> **Estado actual:** **Etapa 1 (Fase 1 — Estructura, Base de Datos, Seguridad Multi-Tenant e Identidad Visual)**

---

## Stack Tecnológico

- **Framework:** Next.js (App Router) + TypeScript
- **Estilos:** Tailwind CSS (sistema visual Liquid Glass nocturno)
- **Base de Datos y Servicios:** Supabase (PostgreSQL + PostGIS + Auth + Storage)
- **Pruebas:** Vitest
- **CI/CD y Hosting:** GitHub Actions + Vercel

---

## Estructura de Carpetas

```text
├── .github/workflows/ci.yml        # Integración continua (typecheck, lint, test, build)
├── docs/design-system.md           # Documentación del sistema visual Liquid Glass
├── public/brand/                   # Variantes aprobadas del logo PandaPay
├── public/manifest.webmanifest     # Configuración PWA inicial
├── supabase/migrations/            # Migraciones SQL versionadas (0001..0006) + RLS
├── src/
│   ├── app/
│   │   ├── (client)/               # App para clientes (estructura base)
│   │   ├── (staff)/                # App operativa de puerta y barra (estructura base)
│   │   ├── (admin)/                # Panel administrativo del boliche (dueño y encargados)
│   │   ├── (superadmin)/           # Consola privada global del Superadministrador
│   │   └── api/health/             # Healthcheck de disponibilidad
│   ├── components/
│   │   ├── brand/                  # PandaLogo (variantes aprobadas)
│   │   ├── admin/                  # Componentes de administración (ej. WhatsApp comercial)
│   │   └── ui/                     # GlassCard, StatusBadge y estados del sistema
│   ├── lib/
│   │   ├── env.ts                  # Validación segura de variables públicas vs. servidor
│   │   ├── permissions/            # Catálogo de permisos y guards RBAC
│   │   ├── security/               # Hashes SHA-256 para QR y rate limiting base
│   │   └── supabase/               # Clientes browser, server, middleware y admin (server-only)
│   ├── modules/                    # Contratos e invariantes por dominio (auth, venues, catalog, ticketing, orders, payments, settlements, qr, staff, audit)
│   ├── types/domain.ts             # Tipos globales compartidos
│   └── middleware.ts               # Refresco de sesión Supabase y protección estructural
└── tests/
    ├── security/                   # Verificación de no exposición de service_role y secretos
    ├── unit/                       # Pruebas de aislamiento RBAC, QR individuales y finanzas
    └── integration/                # Pruebas reales de RLS, PostGIS y unicidad contra Supabase (Fase 2)
```

---

## Scripts Disponibles

```bash
npm run dev              # Servidor de desarrollo local
npm run typecheck        # Verificación estricta de TypeScript
npm run lint             # Validación ESLint
npm run test             # Pruebas unitarias y de seguridad locales (Vitest)
npm run test:integration # Pruebas reales contra proyecto Supabase de desarrollo (Fase 2)
npm run build            # Compilación de producción Next.js
```

---

## Variables de Entorno

Copiar `.env.example` a `.env.local` y completar únicamente con credenciales del entorno de desarrollo en la **Fase 2 de la Etapa 1**. Nunca subir `.env.local` ni claves reales a GitHub.
