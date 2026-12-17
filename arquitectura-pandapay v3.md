# PROYECTO PANDAPAY — PROPUESTA DE ARQUITECTURA TÉCNICA (v3 — CORREGIDA PARA APROBACIÓN)

> [!NOTE]
> Este documento refleja todas las decisiones y correcciones confirmadas para **PandaPay** antes de iniciar la **Etapa 1**. No incluye código fuente; mantiene intactas todas las capacidades base y alinea el modelo de datos, relaciones orden–ítem–QR, flujos de pago/validación, pantallas de la aplicación y hoja de ruta.

---

## 1. Análisis de Requerimientos y Criterios Confirmados

### 1.1 Resumen de Actores y Entornos

| Entorno | Usuarios | Dispositivo Principal | Función Principal |
| :--- | :--- | :--- | :--- |
| **App Clientes** | Clientes finales | Móvil (PWA / Capacitor) | Descubrir boliches por cercanía, explorar dos secciones claras (**Entradas** y **Consumiciones**), pagar en una sola operación (incluyendo carrito mixto) sin ver desgloses de aranceles, y visualizar sus **QR individuales** (uno por cada unidad comprada) separados por sección. |
| **App Operativa Staff** | Personal de Barra y Puerta | Móvil (PWA / Capacitor) | Acceso discreto mediante **Código del Boliche + Usuario + Contraseña**. Puerta valida exclusivamente QR de entradas; Barra valida exclusivamente QR de consumiciones. Cada QR se consume en un único uso. |
| **Paneles Web Admin** | Superadmin, Dueño y Encargados | Desktop / Tablet | Superadmin: control global, habilitación de modalidades, comisiones Split, auditorías y registro de transferencias manuales (24 h). Dueño/Encargados: catálogo, eventos/recurrentes, preventas, staff interno, elección de modalidad habilitada y panel financiero con desglose de arancel MP, neto y liquidaciones. |

### 1.2 Criterios Críticos Confirmados
1. **Cobro Dual en Mercado Pago con tratamiento explícito del arancel MP**:
   - **Modalidad A (Split Payments 1:N)**: PandaPay (participante principal) + Boliche (participante secundario con *Split Consent* activo). PandaPay cobra su porcentaje de comisión individual (configurado por el Superadmin) y se contempla el arancel de procesamiento propio de Mercado Pago.
   - **Modalidad B (Cobro Centralizado)**: El pago ingresa a la cuenta de Mercado Pago de PandaPay. PandaPay cobra **0% de comisión propia**, pero el **arancel de procesamiento de Mercado Pago** se descuenta del importe correspondiente al boliche y queda registrado y visible en el panel financiero del dueño. El Superadmin transfiere manualmente el neto dentro de las 24 h.
   - **Experiencia del cliente**: En ambas modalidades el cliente únicamente ve y abona el **precio final** (sin desglose de comisiones ni aranceles de Mercado Pago).
2. **Un QR individual por cada unidad comprada (uso único)**:
   - Si el cliente compra 10 entradas → recibe **10 QR distintos** (uno por entrada).
   - Si compra 4 tragos → recibe **4 QR distintos** (uno por consumición).
   - Si compra entradas y consumiciones en el mismo pago → recibe todos sus QR individuales organizados en sus respectivas secciones (**Entradas** y **Consumiciones**).
   - Esto resuelve de raíz la entrega parcial de pedidos (el cliente presenta 1 QR por cada unidad que retira) y garantiza que cada QR sea estrictamente **de un solo uso** (`active` → `used`).
3. **Separación estricta de validación en Staff**:
   - `door_staff` solo puede validar QR de tipo `ticket`.
   - `bar_staff` solo puede validar QR de tipo `consumption`.
   - Acceso por `código del boliche + usuario + contraseña`, sin requerir correo ni teléfono personal.

---

## 2. Evaluación del Stack y Arquitectura Técnica

### 2.1 Stack Tecnológico Validado
- **Next.js (App Router) + TypeScript**: Unifica los tres entornos, API Routes, Server Actions, Webhooks de Mercado Pago y Cron Jobs.
- **Vercel**: Hosting escalable para picos nocturnos y tareas programadas (eventos recurrentes y liberación de reservas de stock).
- **Supabase + PostgreSQL + PostGIS**:
  - **PostgreSQL**: Transacciones ACID, bloqueo optimista/pesimista para consumo único de cada QR, y *ledger* financiero con conciliación de aranceles reales informados por Mercado Pago.
  - **PostGIS**: Búsqueda de boliches por cercanía (`GEOGRAPHY` + índice `GIST`).
  - **Supabase Auth**: OAuth (Google/Apple), SMS OTP, Email para clientes/admins e identidades internas sintéticas para credenciales de staff (`venue_code + username + password`).
  - **Supabase Storage**: Logos, fotos de locales/productos y comprobantes de transferencias manuales.
- **PWA + Capacitor**: Web responsive e instalable (con caché offline de los QR del cliente para zonas sin señal), preparada para empaquetado futuro en Android e iOS con Capacitor.

### 2.2 Diagrama de Arquitectura General

```mermaid
flowchart TB
    subgraph Clients["Dispositivos de Usuarios"]
        C["App Clientes (Secciones: Entradas | Consumiciones | Mis QR)"]
        S["App Staff (Login: Código Boliche + Usuario + Contraseña)"]
        A["Paneles Web Admin (Dueño / Encargados / Superadmin)"]
    end

    subgraph Edge["Vercel (Next.js App Router + TypeScript)"]
        MW["Middleware (Auth, Sesión, Subrutas y Rate Limit)"]
        UI["Frontend App Router"]
        API["Backend API / Server Actions / Webhooks / Cron"]
    end

    subgraph Supabase["Supabase Platform"]
        AUTH["Supabase Auth (OAuth, OTP, Email + Identidad Interna Staff)"]
        PG["PostgreSQL + PostGIS + RLS + Ledger + RPC Atómicos"]
        ST["Supabase Storage (Fotos y Comprobantes)"]
    end

    subgraph MP["Mercado Pago"]
        MP_SPLIT["Split Payments 1:N (Comisión PandaPay % + Arancel MP)"]
        MP_CENT["Cobro Centralizado (0% PandaPay, Arancel MP descontado al boliche)"]
    end

    C --> MW
    S --> MW
    A --> MW
    MW --> UI
    UI --> API
    API --> AUTH
    API --> PG
    API --> ST
    API <--> MP_SPLIT
    API <--> MP_CENT
    MP_SPLIT -- "Webhook + Consulta detalle pago (fee_details)" --> API
    MP_CENT -- "Webhook + Consulta detalle pago (fee_details)" --> API
```

### 2.3 Identidad Visual y UX Nocturna
- **Paleta**: Oscura nocturna (`#0B0A10` / `#12101B`) con acentos en **Naranja** (acciones principales, compra, validación) y **Lila/Violeta** (identidad PandaPay, navegación, tags).
- **Claridad en baja iluminación**: Separación visual nítida entre **Entradas** y **Consumiciones** mediante pestañas/tarjetas diferenciadas, QR de alto contraste sobre fondo claro protegido dentro de tarjeta oscura y respuestas inmediatas en escáner (`Verde` válido y consumido, `Rojo` ya usado / rol incorrecto / otro boliche / fuera de fecha u horario).

---

## 3. Estructura de Carpetas Propuesta

```text
pandapay/
├── .github/
│   └── workflows/                     # CI/CD: lint, typecheck, tests
├── public/
│   ├── icons/                         # Iconos PWA
│   └── manifest.webmanifest           # Manifiesto PWA instalable
├── capacitor/                         # Configuración futura Android / iOS
├── supabase/
│   ├── migrations/                    # Migraciones SQL (tablas, RLS, PostGIS, RPC)
│   └── seed.sql                       # Datos iniciales de desarrollo
├── src/
│   ├── app/
│   │   ├── (client)/                  # App Clientes: cercanía, boliche (Entradas / Consumiciones), carrito mixto, Mis QR
│   │   ├── (staff)/                   # App Staff: /staff/login, /staff/door, /staff/bar
│   │   ├── (admin)/                   # Panel Boliche: catálogo, eventos/recurrentes, finanzas/liquidaciones, staff
│   │   ├── (superadmin)/              # Panel PandaPay: boliches, modalidades/comisiones, transferencias 24h, auditorías
│   │   ├── (auth)/                    # Auth pública de clientes + callbacks OAuth
│   │   └── api/
│   │       ├── webhooks/mercadopago/  # Webhook verificado + extracción real de mp_fee desde API MP
│   │       ├── qr/validate/           # Validación atómica 1-uso diferenciada (Puerta vs Barra)
│   │       ├── cron/                  # Eventos recurrentes y expiración de reservas de stock
│   │       └── health/                # Healthcheck
│   ├── modules/
│   │   ├── auth/                      # Auth clientes, resolución venue_code + username para staff, superadmin guard
│   │   ├── venues/                    # Boliches, venue_code único, geolocalización, estado
│   │   ├── catalog/                   # Categorías y productos (Consumiciones)
│   │   ├── ticketing/                 # Plantillas recurrentes, eventos fechados, horarios ingreso, tandas preventa
│   │   ├── orders/                    # Órdenes mixtas/simples, snapshot de precios, reserva de cupos
│   │   ├── payments/                  # Mercado Pago Split 1:N + Centralizado + lectura de fee_details
│   │   ├── settlements/               # Ledger financiero, neto descontando arancel MP, transferencias 24h
│   │   ├── qr/                        # Emisión masiva de 1 QR por unidad (N unidades -> N QR), consumo atómico único
│   │   ├── staff/                     # Creación de credenciales internas, roles y checkboxes de encargados
│   │   └── audit/                     # Registro inmutable de acciones críticas
│   ├── lib/
│   │   ├── supabase/                  # Clientes browser, server, middleware y service_role (solo servidor)
│   │   ├── mercadopago/               # Cliente MP, validación de firmas, consulta de pagos y Split Consent
│   │   ├── permissions/               # Catálogo de permisos granulares y guards
│   │   ├── geo/                       # Utilidades PostGIS / cercanía
│   │   └── security/                  # Rate limiting, hashing, firma de tokens QR
│   ├── components/
│   │   ├── ui/                        # Design system oscuro Naranja/Lila
│   │   ├── client/                    # Tabs Entradas/Consumiciones, carrito unificado, carrusel/lista de QR por unidad
│   │   ├── staff/                     # Escáner Puerta y Escáner Barra
│   │   └── admin/                     # Matriz permisos, finanzas (bruto/arancel MP/neto/liquidaciones), transferencias
│   └── types/                         # Tipos compartidos
└── middleware.ts                      # Control de rutas, sesión y bloqueo de cuentas/boliches suspendidos
```

---

## 4. Modelo de Datos y Relaciones (Orden → Ítems → QR Individuales)

### 4.1 Diagrama Entidad-Relación Actualizado

```mermaid
erDiagram
    PROFILES ||--o{ VENUE_MEMBERSHIPS : "pertenece a"
    VENUES ||--o{ VENUE_MEMBERSHIPS : "tiene equipo"
    VENUE_MEMBERSHIPS ||--o{ MEMBERSHIP_PERMISSIONS : "posee permisos"
    VENUES ||--|| VENUE_PAYMENT_SETTINGS : "configura cobro"
    VENUES ||--o{ PRODUCT_CATEGORIES : "organiza"
    PRODUCT_CATEGORIES ||--o{ PRODUCTS : "contiene"
    VENUES ||--o{ EVENT_TEMPLATES : "define recurrencia"
    EVENT_TEMPLATES ||--o{ EVENTS : "genera fechas"
    VENUES ||--o{ EVENTS : "realiza"
    EVENTS ||--o{ TICKET_TYPES : "ofrece entradas"
    TICKET_TYPES ||--o{ PRESALE_BATCHES : "define tandas"
    VENUES ||--o{ ORDERS : "recibe"
    PROFILES ||--o{ ORDERS : "compra"
    ORDERS ||--|{ ORDER_ITEMS : "contiene líneas"
    ORDER_ITEMS ||--|{ QR_PASSES : "emite 1 QR por unidad"
    QR_PASSES ||--o{ QR_VALIDATIONS : "registra escaneos"
    VENUE_MEMBERSHIPS ||--o{ QR_VALIDATIONS : "ejecuta validación"
    VENUES ||--o{ VENUE_LEDGER_ENTRIES : "registra movimientos"
    ORDERS ||--o{ VENUE_LEDGER_ENTRIES : "origina crédito"
    VENUE_PAYOUTS ||--o{ VENUE_LEDGER_ENTRIES : "liquida saldo"
    VENUES ||--o{ VENUE_PAYOUTS : "recibe transferencias"
    VENUES ||--o{ AUDIT_LOGS : "audita"
```

### 4.2 Relación Exacta entre `orders`, `order_items` y `qr_passes`
Ejemplo concreto: un cliente realiza una compra mixta de **2 Entradas VIP** + **4 Fernets**:
- **`orders`**: `1` registro (un único pago en Mercado Pago, total abonado por el cliente, sin mostrar aranceles al comprador).
- **`order_items`**: `2` líneas:
  - Línea A: `item_type = 'ticket'`, `snapshot_name = 'Entrada VIP'`, `quantity = 2`.
  - Línea B: `item_type = 'product'`, `snapshot_name = 'Fernet'`, `quantity = 4`.
- **`qr_passes`**: **`6` registros individuales** (uno por cada unidad comprada):
  - `2` QR con `pass_type = 'ticket'` (`unit_index = 1/2` y `2/2`, vinculados a Línea A), visibles en la sección **Entradas**.
  - `4` QR con `pass_type = 'consumption'` (`unit_index = 1/4`, `2/4`, `3/4`, `4/4`, vinculados a Línea B), visibles en la sección **Consumiciones**.

### 4.3 Definición de Entidades

| Entidad | Campos Clave | Rol en el Modelo |
| :--- | :--- | :--- |
| **`profiles`** | `id`, `full_name`, `email`, `phone`, `avatar_url`, `global_role` (`superadmin` \| `user`), `is_internal_staff`, `is_active`. | Índice único parcial asegurando **1 único Superadmin**. |
| **`venues`** | `id`, `name`, `slug`, `venue_code` (código corto único legible, ej. `PANDA01`), `description`, `logo_url`, `cover_url`, `address`, `location` (`geography(Point, 4326)`), `status` (`active` \| `suspended`). | `venue_code` identifica al boliche en el login del staff. |
| **`venue_payment_settings`** | `venue_id`, `split_enabled`, `centralized_enabled`, `active_mode` (`split` \| `centralized`), `split_commission_bps`, `mp_collector_id`, `mp_split_consent_status`, `mp_oauth_data_encrypted`. | Superadmin controla habilitaciones y `split_commission_bps`. Dueño elige `active_mode` entre las habilitadas y gestiona Split Consent. |
| **`venue_memberships`** | `id`, `venue_id`, `profile_id`, `role` (`owner` \| `manager` \| `bar_staff` \| `door_staff`), `username` (único por `venue_id`), `status` (`active` \| `suspended`), `created_by`. | Índice único `(venue_id, lower(username))`. Soporta usuarios internos sin correo ni teléfono. |
| **`membership_permissions`** | `membership_id`, `permission_key`, `granted_by`, `granted_at`. | Checkboxes individuales para Encargados. |
| **`product_categories` y `products`** | `id`, `venue_id`, `category_id`, `name`, `description`, `image_url`, `price_cents`, `is_available`, `sort_order`. | Catálogo de la sección **Consumiciones**. |
| **`event_templates`** | `id`, `venue_id`, `name`, `day_of_week`, `release_mode` (`weekly` \| `advance`), `advance_days`, `default_doors_open_time`, `default_doors_close_time`, `default_tiers_config`, `is_active`. | Noches recurrentes (ej. todos los sábados) con publicación semanal o anticipada. |
| **`events`** | `id`, `venue_id`, `template_id` (nullable), `title`, `event_date` (`DATE`), `doors_open_at`, `doors_close_at`, `status`. | Eventos puntuales o fechas materializadas; toda entrada tiene fecha específica. |
| **`ticket_types`** | `id`, `event_id`, `venue_id`, `name`, `total_capacity`, `entry_valid_from`, `entry_valid_until`, `is_active`. | Tipos de entrada y horarios de ingreso permitidos. |
| **`presale_batches`** | `id`, `ticket_type_id`, `venue_id`, `name`, `batch_order`, `price_cents`, `stock_total`, `stock_reserved`, `stock_sold`, `starts_at`, `ends_at`, `is_active`. | Tandas de preventa con cupo, precio y vigencia. |
| **`orders`** | `id`, `venue_id`, `buyer_id`, `payment_mode_snapshot` (`split` \| `centralized`), `gross_amount_cents` (precio final pagado por el cliente), `mp_fee_cents` (arancel real informado por MP), `platform_fee_cents` (`0` en centralizado; comisión % en Split), `net_venue_cents` (`gross - mp_fee - platform_fee`), `status`, `mp_preference_id`, `mp_payment_id`, `idempotency_key`, `paid_at`, `expires_at`. | Captura el arancel exacto desde `fee_details` de la API de Mercado Pago al confirmarse el pago. |
| **`order_items`** | `id`, `order_id`, `item_type` (`ticket` \| `product`), `item_ref_id`, `event_date_snapshot`, `entry_window_snapshot`, `snapshot_name`, `unit_price_cents`, `quantity_purchased`. | Líneas congeladas de la compra. |
| **`qr_passes`** | `id`, `order_id`, `order_item_id`, `venue_id`, `buyer_id`, `pass_type` (`ticket` \| `consumption`), `unit_index`, `total_units_in_item`, `label_snapshot` (ej. *"Entrada VIP (1 de 2)"* o *"Fernet (3 de 4)"*), `event_date_snapshot`, `entry_window_snapshot`, `token_hash`, `status` (`active` \| `used` \| `revoked` \| `expired`), `used_at`, `used_by_membership_id`. | **1 fila = 1 QR individual = 1 único uso.** No existe estado parcial en un QR; cada unidad se valida y consume por separado. |
| **`qr_validations`** | `id`, `qr_pass_id`, `venue_id`, `staff_membership_id`, `staff_role_snapshot`, `result` (`approved` \| `rejected_already_used` \| `rejected_wrong_venue` \| `rejected_wrong_role` \| `rejected_invalid_time`), `validated_at`. | Auditoría inmutable de cada intento o validación exitosa. |
| **`venue_ledger_entries`** | `id`, `venue_id`, `order_id`, `payout_id`, `payment_mode`, `entry_type` (`sale_credit` \| `refund_debit` \| `payout_debit`), `gross_cents`, `mp_fee_cents`, `platform_fee_cents`, `net_to_venue_cents`, `settlement_status` (`settled_via_split` \| `pending_transfer` \| `transferred`), `created_at`. | Permite al dueño ver cada venta con su bruto, arancel MP descontado, neto y estado de liquidación. |
| **`venue_payouts`** | `id`, `venue_id`, `total_transferred_cents`, `covered_from`, `covered_to`, `transfer_reference`, `receipt_url`, `status`, `executed_by_superadmin_id`, `transferred_at`, `notes`, `created_at`. | Registro de transferencias manuales del Superadmin dentro de las 24 h en Cobro Centralizado. |
| **`audit_logs` y `global_settings`** | Auditoría inmutable de sistema/admin y configuración global de PandaPay. | Solo Superadmin edita `global_settings`; `audit_logs` es de solo inserción. |

---

## 5. Sistema de Autenticación Actualizado

### 5.1 Clientes y Registro Público
- Acceso mediante **Google**, **Apple**, **Teléfono (SMS OTP)** y **Correo electrónico** vía Supabase Auth.
- Crea únicamente perfiles de cliente (`global_role = 'user'`).

### 5.2 Staff Operativo (Código del Boliche + Usuario + Contraseña)
- Desde el enlace discreto **`"¿Sos parte del staff? Ingresá acá"`** en la parte inferior de la pantalla inicial se accede a `/staff/login`.
- **Formulario de Staff**: solicita **3 campos**:
  1. **Código del boliche** (`venue_code`, ej. `KLUB01`).
  2. **Usuario** (`username`, ej. `barra_lucas`).
  3. **Contraseña**.
- **Provisionamiento por el Dueño (o Encargado con `staff.manage`)**:
  - El Dueño crea al empleado ingresando Nombre, Usuario, Contraseña y Rol (`bar_staff` o `door_staff`), sin requerir email ni teléfono.
  - El servidor crea la cuenta en `auth.users` con un email sintético interno (`{username}.{venue_id}@staff.pandapay.internal`) y `email_confirm = true`, vinculándola en `venue_memberships`.
- **Enrutamiento estricto tras login**:
  - `door_staff` → `/staff/door` (únicamente escáner de entradas).
  - `bar_staff` → `/staff/bar` (únicamente escáner de consumiciones).
  - Suspensión o cambio de contraseña desde el panel del dueño surte efecto inmediato en el servidor.

### 5.3 Superadministrador y Administradores del Boliche
- **Superadmin**: Cuenta única, sin registro público, aprovisionada de forma privada con MFA (2FA) obligatorio.
- **Dueños y Encargados**: Acceso al panel web `/admin` (provistos por Superadmin o por el Dueño).

---

## 6. Roles, Permisos y Flujos de Validación

### 6.1 Matriz de Roles

| Rol | Entorno | Capacidades | Restricciones |
| :--- | :--- | :--- | :--- |
| **Superadmin** | `/superadmin` | Control total de boliches, productos/entradas, admins; habilitar/deshabilitar Modalidad A y B por boliche; configurar comisión % de Split; ver ventas globales; registrar transferencias manuales (24 h) en Centralizado; auditorías y config global. | Cuenta única privada; sin registro público; acciones auditadas. |
| **Dueño** | `/admin` | Editar boliche, productos, precios, eventos puntuales/recurrentes, preventas/horarios; elegir modalidad de cobro activa (entre las habilitadas); vincular Split Consent; consultar ventas, **arancel de MP descontado**, **neto correspondiente** y **liquidaciones**; crear encargados y crear usuarios/contraseñas de staff. | No modifica comisiones de PandaPay, no habilita modalidades no autorizadas por Superadmin, no marca transferencias propias como pagadas, no ve otros boliches. |
| **Encargado** | `/admin` | Checkboxes individuales: `sales.view`, `prices.edit`, `products.manage`, `presales.manage`, `tickets.manage`, `staff.manage`, `reports.view`, `audits.view`. | Sin escalación de privilegios; sin cambio de modalidad financiera ni Split Consent. |
| **Personal de Puerta** | `/staff/door` | Escanear y validar exclusivamente QR de **entradas** (`pass_type = 'ticket'`). Verifica fecha, horario de ingreso y consume el QR (1 uso). | Bloqueado en servidor y UI para QR de consumiciones y para `/admin`. |
| **Personal de Barra** | `/staff/bar` | Escanear y validar exclusivamente QR de **consumiciones** (`pass_type = 'consumption'`). Muestra producto exacto y consume el QR (1 uso). | Bloqueado en servidor y UI para QR de entradas y para `/admin`. |

### 6.2 Flujo de Validación de QR Individual (1 Uso Atómico)

```mermaid
sequenceDiagram
    actor Staff as Personal (Puerta o Barra)
    participant App as App Staff
    participant API as Backend / RPC Atómico
    participant DB as PostgreSQL (TX + Lock)

    Staff->>App: Escanea un QR individual
    App->>API: POST /api/qr/validate (token)
    API->>DB: BEGIN + SELECT ... FROM qr_passes FOR UPDATE
    DB->>DB: Verifica firma/hash y venue_id === staff.venue_id
    alt QR pertenece a otro boliche
        DB-->>API: Rechazo (rejected_wrong_venue)
    else Rol incompatible (ej. Puerta escanea trago, o Barra escanea entrada)
        DB-->>API: Rechazo explícito (rejected_wrong_role)
    else QR ya utilizado (status === 'used')
        DB-->>API: Rechazo con fecha/hora de uso previo (rejected_already_used)
    else Es entrada fuera de fecha o fuera de horario de ingreso
        DB-->>API: Rechazo con motivo horario/fecha (rejected_invalid_time)
    else QR válido y activo
        DB->>DB: UPDATE qr_passes SET status='used', used_at=NOW(), used_by=staff_id + INSERT qr_validations
        DB-->>API: COMMIT -> APROBADO (muestra producto o entrada validada)
    end
    API-->>App: Resultado visual inmediato (Verde / Rojo)
```

---

## 7. Pantallas de la Aplicación (Mapa Coherente por Entorno)

### 7.1 App Clientes (`(client)`)
1. **Pantalla Inicial / Login**: Acceso Google, Apple, Teléfono, Email + enlace discreto inferior `"¿Sos parte del staff? Ingresá acá"`.
2. **Explorar Boliches**: Búsqueda por nombre y listado/mapa por **cercanía (PostGIS)** de boliches activos.
3. **Detalle del Boliche (dos secciones claramente separadas)**:
   - **Sección `Entradas`**: Próximas fechas (eventos especiales + fechas generadas de noches recurrentes), tipos de entrada, horario de ingreso y tanda de preventa activa con cupos/precios.
   - **Sección `Consumiciones`**: Categorías y catálogo de bebidas/combos con fotos y precios.
4. **Carrito Unificado y Checkout**:
   - Permite agregar entradas y/o consumiciones en una misma operación, visualmente agrupados bajo los bloques **Entradas** y **Consumiciones**.
   - Muestra **únicamente el precio final** a pagar y redirige a **Mercado Pago**.
5. **Mis QR / Mis Compras** *(disponible con caché offline PWA)*:
   - Dos pestañas/secciones claramente separadas:
     - **Mis Entradas**: Lista de QR individuales (ej. *Entrada VIP 1 de 3*, *2 de 3*, *3 de 3*), con fecha del evento, horario de ingreso y badge de estado (`Disponible` / `Utilizada` con fecha y hora).
     - **Mis Consumiciones**: Lista de QR individuales (ej. *Fernet 1 de 4*, *2 de 4*, etc.) agrupados por boliche/producto, con estado (`Disponible` / `Entregado` con fecha y hora).

### 7.2 App Operativa Staff (`(staff)`)
1. **Login Staff (`/staff/login`)**: Campos `Código del boliche`, `Usuario` y `Contraseña`.
2. **Pantalla Puerta (`/staff/door`)**: Escáner de cámara a pantalla completa (tema oscuro alto contraste), resultado inmediato mostrando nombre de entrada, fecha y horario válido, y contador de ingresos validados en el turno. Rechaza automáticamente QR de barra.
3. **Pantalla Barra (`/staff/bar`)**: Escáner de cámara a pantalla completa, resultado inmediato mostrando **el producto exacto** de ese QR (ej. *1x Fernet Branca 750ml*) y confirmación de entrega. Rechaza automáticamente QR de entradas.

### 7.3 Panel Web del Dueño / Encargados (`(admin)`)
1. **Dashboard y Resumen Financiero**: Ventas brutas, desglose de **arancel de Mercado Pago**, comisión PandaPay (0% en Centralizado / % en Split), **neto correspondiente al boliche**, saldo pendiente a recibir y listado de liquidaciones/transferencias recibidas con fechas y comprobantes.
2. **Configuración de Cobro**: Selector entre modalidades habilitadas por Superadmin + botón de vinculación de *Split Consent* (si aplica).
3. **Gestión de Entradas y Eventos**: Eventos puntuales, plantillas recurrentes (semanal/anticipado), tipos de entrada, horarios de ingreso y tandas de preventa.
4. **Gestión de Consumiciones**: Categorías, productos, fotos, precios y disponibilidad.
5. **Equipo y Permisos**: Alta de **Encargados** (checkboxes individuales) y alta de **Staff Barra/Puerta** (usuario y contraseña internos, sin email/teléfono, más visualización del `Código del boliche` para compartir con el equipo).
6. **Auditoría y Reportes** *(según permisos)*.

### 7.4 Panel Web Superadministrador (`(superadmin)`)
1. **Boliches**: Alta, edición, fotos/logos, suspensión/habilitación y asignación de `venue_code`.
2. **Modalidades y Comisiones por Boliche**: Activar/desactivar Modalidad A (Split) y/o Modalidad B (Centralizado) por establecimiento y definir el `%` de comisión individual para Split.
3. **Liquidaciones 24 h (Cobro Centralizado)**: Bandeja de boliches con saldo pendiente neto (ya descontado el arancel real de Mercado Pago), detalle de ventas incluidas y acción para registrar transferencia manual + referencia/comprobante.
4. **Control Global**: Administración de productos/entradas de cualquier boliche, administradores, estadísticas globales, auditoría completa y configuración global.

---

## 8. Aislamiento Multi-Tenant, Seguridad y Escalabilidad

### 8.1 Aislamiento de Datos entre Boliches
- `venue_id NOT NULL` en toda tabla operativa, catálogo, eventos, órdenes, QR y ledger.
- **RLS 100% activo**:
  - `venue_memberships` aísla staff y admins por `venue_id`.
  - `qr_passes` solo es validable si `qr_passes.venue_id === staff.venue_id` y `qr_passes.pass_type` coincide con el rol (`door_staff` → `ticket`, `bar_staff` → `consumption`).
  - `venue_payment_settings` y `venue_payouts`: Dueño lee su propio boliche; Superadmin administra habilitaciones, comisiones y liquidaciones.
- **Storage aislado**: rutas `venues/{venue_id}/...` y `payout-receipts/{venue_id}/...`.

### 8.2 Riesgos de Seguridad y Escalabilidad Clave

| Riesgo | Mitigación |
| :--- | :--- |
| **Doble escaneo / captura compartida de un QR individual** | Cada QR representa 1 única unidad y pasa atómicamente de `active` a `used` mediante `FOR UPDATE` en PostgreSQL; el segundo intento falla al instante mostrando fecha y hora del primer uso. |
| **Error en cálculo del arancel de Mercado Pago en Centralizado** | El Webhook nunca confía en montos del frontend: consulta el pago real en la API de Mercado Pago (`fee_details` / `net_received_amount`) para registrar el `mp_fee_cents` exacto en `orders` y `venue_ledger_entries`. |
| **Puerta validando tragos o Barra validando entradas** | Validación estricta en el RPC de servidor (`pass_type` vs `staff_role`) además de pantallas separadas. |
| **Generación masiva de QR en compras grandes** | Si un cliente compra 20 ítems juntos, la emisión de los 20 `qr_passes` ocurre dentro de la misma transacción idempotente del webhook de pago confirmado, evitando duplicados si Mercado Pago reintenta el webhook. |
| **Fuerza bruta en login interno de staff** | Rate limiting por IP y `(venue_code, username)`, contraseñas con política mínima segura y suspensión instantánea por el Dueño. |
| **Mala señal del cliente en barra/puerta** | Los QR individuales se cachean offline en la PWA del cliente tras la compra; solo el dispositivo del Staff requiere conexión ligera (< 1 KB por escaneo) para validar contra servidor. |

---

## 9. Hoja de Ruta Coherente por Etapas

1. **Etapa 1 — Fundaciones, BD Multi-Tenant y Arquitectura Financiera**:
   - Proyecto Next.js + TypeScript + Tailwind (tema oscuro Naranja/Lila).
   - Esquema PostgreSQL completo en Supabase: perfiles, boliches (`venue_code`, PostGIS), membresías con `username`, `venue_payment_settings`, `event_templates`, `events`, `ticket_types`, `presale_batches`, `orders`, `order_items`, `qr_passes` (1 por unidad), `qr_validations`, `venue_ledger_entries`, `venue_payouts` y `audit_logs`.
   - RLS completo en todas las tablas y bootstrap seguro del Superadmin único.
2. **Etapa 2 — Autenticación, Roles, Credenciales Internas y Paneles Base**:
   - Auth de clientes (Google, Apple, Teléfono, Email) + pantalla inicial con acceso discreto `"¿Sos parte del staff? Ingresá acá"`.
   - Login interno de staff (`venue_code + username + password`).
   - Panel Superadmin (gestión boliches, habilitación de modalidades, comisiones Split) y Panel Dueño (gestión encargados con checkboxes + alta de usuarios/contraseñas de barra y puerta).
3. **Etapa 3 — Entradas, Preventas, Consumiciones y App Clientes (Cercanía)**:
   - CRUD de **Consumiciones** (categorías, productos, fotos, precios).
   - Motor de **Entradas**: eventos puntuales + plantillas recurrentes (semanal/anticipado) + horarios de ingreso + tandas de preventa con reserva temporal de cupo.
   - App Clientes: búsqueda por cercanía y detalle del boliche con secciones separadas **Entradas** y **Consumiciones**.
4. **Etapa 4 — Checkout Mixto Mercado Pago Dual, Emisión de QR Individuales y Escáner Staff**:
   - Carrito unificado (agrupado en Entradas y Consumiciones, precio final limpio para el cliente).
   - Integración Mercado Pago Modalidad A (Split 1:N con Split Consent) y Modalidad B (Cobro Centralizado capturando `mp_fee` real).
   - Emisión automática de 1 QR único por cada unidad comprada y sección **Mis QR** dividida en **Entradas** y **Consumiciones** (con soporte offline PWA).
   - App Operativa: `/staff/door` (solo entradas) y `/staff/bar` (solo consumiciones) con validación atómica de un solo uso.
5. **Etapa 5 — Panel Financiero, Liquidaciones 24 h, Auditoría, PWA y Capacitor**:
   - Panel financiero del Dueño (ventas brutas, arancel MP descontado, neto y liquidaciones) y bandeja de transferencias manuales del Superadmin.
   - Auditoría integral, optimización PWA y preparación para Capacitor (Android / iOS).

---

> [!IMPORTANT]
> Todos los criterios solicitados han quedado integrados sin inconsistencias. Confirmame si aprobás esta versión (`v3`) para comenzar inmediatamente con la **Etapa 1**.
