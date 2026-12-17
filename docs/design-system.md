# PandaPay — Sistema de Diseño Liquid Glass Nocturno

Este documento formaliza la identidad visual aprobada para **PandaPay**, preservando intacto el personaje original del panda amarillo con anteojos violetas y la paleta naranja–amarillo–violeta.

---

## 1. Paleta Cromática

| Token | Valor Hex | Uso |
| :--- | :--- | :--- |
| `--bg-primary` | `#0B0A10` | Fondo principal nocturno de todas las pantallas. |
| `--bg-secondary` | `#12101B` | Fondo secundario para superficies y degradados internos de tarjetas. |
| `--orange-primary` | `#FF6B2B` | Botones de acción primaria, badges de barra y foco comercial. |
| `--orange-secondary` | `#FF8A3D` | Hover, degradados luminosos y enlaces destacados. |
| `--violet-primary` | `#7C3AED` | Sección Entradas, pestañas activas, badges de puerta y preventas. |
| `--violet-secondary` | `#A855F7` | Acentos secundarios y bordes luminosos. |
| `--panda-yellow` | `#F9D43A` | **Reservado principalmente al personaje del panda** (sin saturar la UI). |

---

## 2. Tipografía, Pesos y Jerarquías

- **Familia principal (UI)**: `Plus Jakarta Sans` (`--font-sans`), geométrica moderna de alta legibilidad nocturna.
- **Familia monoespaciada (códigos, precios tabulares, referencias)**: `JetBrains Mono` (`--font-mono`).

| Nivel | Tamaño | Peso | Uso |
| :--- | :--- | :--- | :--- |
| **Display / Hero** | `30px` (`text-3xl`) a `48px` (`sm:text-5xl`) | `800` (ExtraBold) | Titulares de portada y bienvenida. |
| **Título de Pantalla (H1)** | `20px–24px` (`text-xl` / `text-2xl`) | `700` (Bold) | Cabecera de sección (`Explorar`, `Finanzas`, `Superadmin`). |
| **Título de Tarjeta (H2)** | `16px–18px` (`text-base` / `text-lg`) | `700` (Bold) | Encabezado de tarjetas Liquid Glass y modales. |
| **Cuerpo estándar** | `14px` (`text-sm`) | `400` / `500` | Descripciones, ítems de orden, explicaciones financieras. |
| **Etiquetas y badges** | `12px` (`text-xs`) | `600` (SemiBold) | Badges de estado, etiquetas de formulario y enlaces discretos. |

---

## 3. Componentes Reutilizables (Etapa 1)

- `PandaLogo` (`src/components/brand/PandaLogo.tsx`): renderiza las variantes aprobadas (`icon`, `primary`, `horizontal`) desde `public/brand/`.
- `GlassCard` (`src/components/ui/GlassCard.tsx`): tarjeta translúcida con `backdrop-filter: blur(20px)`, borde luminoso de `1px` y acentos opcionales (`orange`, `violet`, `emerald`, `danger`).
- `StatusBadge` (`src/components/ui/StatusBadge.tsx`): píldoras de estado accesibles con contraste reforzado para baja iluminación.
- `LoadingState`, `ErrorState`, `ConnectionBanner`, `PaymentStatusCard` (`src/components/ui/SystemStates.tsx`): estados estandarizados de carga, error, conectividad y pago pendiente/rechazado.
- `WhatsAppSupportButton` (`src/components/admin/WhatsAppSupportButton.tsx`): enlace comercial configurable sin números hardcodeados.

---

## 4. Estados Operativos, Accesibilidad y Contraste

- **Contraste nocturno**: texto principal `#F8F7FC` sobre `#0B0A10` / `#12101B` (ratio > 14:1); textos secundarios `zinc-300` (`#D4D4D8`, ratio > 10:1) cumpliendo WCAG AA+.
- **Estados de carga**: `LoadingState` con pulso moderado y atributo `aria-busy="true"` evitando saltos bruscos de brillo.
- **Errores**: `ErrorState` con `role="alert"`, borde rubí translúcido y mensaje amigable sin exponer detalles técnicos internos.
- **Pagos pendientes y rechazados**: `PaymentStatusCard` diferencia visualmente `pending` (ámbar/naranja, esperando confirmación oficial del webhook) de `rejected` (rojo rubí, confirmando ausencia de emisión QR).
- **Estados de conexión**: `ConnectionBanner` comunica `online` (verde), `reconnecting` (ámbar) y `offline` (aviso de que los QR guardados en PWA siguen visibles).
- **Adaptabilidad responsive**:
  - **Móvil (`< 640px`)**: App Clientes y App Staff optimizadas a 1 columna (`max-w-md`) para operación con una mano.
  - **Tablet (`sm:` / `md:`)**: grillas de 2 columnas para tarjetas y permisos.
  - **Escritorio (`lg:`)**: grillas de 2 a 4 columnas y paneles administrativos anchos (`max-w-6xl`).
