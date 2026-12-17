# PANDAPAY — IDENTIDAD VISUAL, LOGO Y MOCKUPS LIQUID GLASS

> [!NOTE]
> Propuesta visual integral previa al inicio de la **Etapa 1**, 100% alineada con las definiciones funcionales y técnicas de la arquitectura **v3.1** (sin generación de código).

---

## 1. Evolución y Mejora del Logo

Se conservó intacto el personaje original (panda amarillo, anteojos violetas y paleta naranja–amarillo–violeta), corrigiendo **simetría bilateral, proporciones faciales, limpieza de curvas vectoriales, consistencia cromática y legibilidad en tamaños pequeños**.

### 1.1 Comparativa y Legibilidad en Tamaños Pequeños

![Comparativa Original vs. Mejorado y prueba de escalabilidad](C:/Users/lucas/.gemini/antigravity/brain/e2dc1bb1-612d-4dfa-b607-ff40938c64e5/logo_comparativa_tamanos.png)

### 1.2 Variantes de Marca (Principal, Ícono de App y Horizontal)

````carousel
![Logo Principal Mejorado PandaPay](C:/Users/lucas/.gemini/antigravity/brain/e2dc1bb1-612d-4dfa-b607-ff40938c64e5/logo_principal.png)
<!-- slide -->
![Ícono de Aplicación Móvil (App Store / Google Play / PWA)](C:/Users/lucas/.gemini/antigravity/brain/e2dc1bb1-612d-4dfa-b607-ff40938c64e5/logo_app_icon_1797486787228.jpg)
<!-- slide -->
![Versión Horizontal PandaPay sobre Liquid Glass Nocturno](C:/Users/lucas/.gemini/antigravity/brain/e2dc1bb1-612d-4dfa-b607-ff40938c64e5/logo_horizontal.png)
````

**Mejoras aplicadas:**
- **Simetría y proporciones**: Orejas equidistantes, marco de anteojos equilibrado y rostro centrado para evitar desplazamientos visuales al escalar a 32 px.
- **Definición de rasgos**: Puente de los anteojos más limpio, sutil brillo cristalino en lentes, nariz triangular redondeada y sonrisa perfectamente centrada.
- **Versión Ícono de App**: Rostro del panda ampliado dentro del contenedor redondeado con borde sutil *Liquid Glass* para destacar en pantallas de inicio oscuras o claras.
- **Versión Horizontal**: Símbolo a la izquierda + tipografía geométrica moderna `PandaPay` (`Panda` blanco puro + `Pay` degradado naranja–violeta) dentro de cápsula translúcida nocturna.

---

## 2. Sistema Visual Liquid Glass Nocturno

| Elemento | Especificación Visual | Uso en la Aplicación |
| :--- | :--- | :--- |
| **Fondo Nocturno Base** | Negro violáceo profundo (`#0B0A10` / `#12101B`) con halos ambientales difusos | Base de todas las pantallas para evitar deslumbramiento en boliches. |
| **Superficies Liquid Glass** | Tarjetas translúcidas esmeriladas (`blur`), bordes luminosos sutiles (1 px) y reflejos especulares en esquina superior | Tarjetas de boliches, eventos, tragos, carrito, escáner y KPIs financieros. |
| **Naranja de Acción** | `#FF6B2B` → `#FF8A3D` | Botones principales (*Agregar*, *Pagar con Mercado Pago*, badges de barra y métricas clave). |
| **Lila / Violeta de Identidad** | `#7C3AED` → `#A855F7` | Pestañas activas, etiquetas de preventa, sección **Entradas** y badges de puerta. |
| **Amarillo PandaPay** | `#F9D43A` (reservado al personaje) | Integrado en el ícono de cabecera, pantalla de bienvenida y estados vacíos sin saturar la UI. |
| **Estados Operativos** | Verde esmeralda translúcido (válido) / Rojo rubí translúcido (inválido/usado) / Ámbar (pendiente) | Lectura instantánea a distancia en puerta y barra con mínima iluminación. |

---

## 3. Mockups Visuales de las Pantallas

### 3.1 Inicio, Exploración de Boliches y Detalle (Sección Entradas)
- **Izquierda**: Barra superior discreta con el panda, ubicación (`Palermo, CABA`), buscador, filtros de cercanía, tarjetas translúcidas de boliches y acceso discreto inferior **`"¿Sos parte del staff? Ingresá acá"`**.
- **Derecha**: Detalle del boliche con pestañas separadas **Entradas** / **Consumiciones**, fechas específicas, tandas de preventa, cupos y barra flotante de carrito.

![Inicio, exploración por cercanía y detalle del boliche](C:/Users/lucas/.gemini/antigravity/brain/e2dc1bb1-612d-4dfa-b607-ff40938c64e5/mockup_cliente_inicio_detalle_1797486783784.jpg)

---

### 3.2 Sección Consumiciones, Carrito Mixto y Checkout
- **Izquierda**: Pestaña **Consumiciones** con categorías (*Tragos*, *Botellas*, *Sin alcohol*) y tarjetas de vidrio esmerilado con fotos de bebidas y suma rápida.
- **Derecha**: Carrito unificado organizado en dos bloques claros (**Entradas** y **Consumiciones**), mostrando al cliente **únicamente el precio final** sin desglose de aranceles y botón directo a **Mercado Pago**.

![Sección Consumiciones y Carrito/Checkout unificado](C:/Users/lucas/.gemini/antigravity/brain/e2dc1bb1-612d-4dfa-b607-ff40938c64e5/mockup_consumiciones_checkout_1797486778454.jpg)

---

### 3.3 Mis Entradas y Mis Consumiciones (QR Individual por Unidad)
- Pestañas separadas (**Entradas** y **Consumiciones**), disponibles con caché offline en la PWA.
- Cada unidad comprada genera su propio QR individual de **un único uso** (ej. *Entrada VIP 1 de 2*, *2 de 2* / *Fernet con Coca 1 de 3*, *2 de 3*, *3 de 3*) con contraste protegido sobre tarjeta clara y badge de estado (`Disponible` vs. `Utilizada` / `Entregado` con hora exacta).

![Billetera de QR individuales separados en Entradas y Consumiciones](C:/Users/lucas/.gemini/antigravity/brain/e2dc1bb1-612d-4dfa-b607-ff40938c64e5/mockup_mis_qr_1797486799592.jpg)

---

### 3.4 Interfaz Operativa del Personal de Puerta y Barra
- **Puerta (`/staff/door`)**: Identificador `Solo Entradas`, visor de cámara nocturno y tarjeta verde esmerilada confirmando entrada válida, fecha y horario de ingreso permitido.
- **Barra (`/staff/bar`)**: Identificador `Solo Consumiciones`, visor de cámara con acento naranja y confirmación inmediata del producto exacto entregado (`1x Fernet con Coca (2 de 3)`).

![Escáner operativo de Puerta y Barra para ambientes con poca luz](C:/Users/lucas/.gemini/antigravity/brain/e2dc1bb1-612d-4dfa-b607-ff40938c64e5/mockup_staff_puerta_barra_1797486791310.jpg)

---

### 3.5 Panel Web del Dueño del Boliche
- Barra lateral Liquid Glass con el `Código: NEON01` para el login del staff.
- KPIs financieros claros: **Ventas Brutas**, **Arancel Mercado Pago** descontado, **Comisión PandaPay** (`$0 (Centralizado)`) y **Neto del Boliche**.
- Selector de modalidad activa (**Split Payments 1:N** vs. **Cobro Centralizado**), tabla de **Liquidaciones Recientes** (`Transferido` / `Pendiente < 24h`) y gestión de **Equipo del Boliche** (Encargados por checkboxes y Staff Barra/Puerta con usuarios internos).

![Panel Web Liquid Glass del Dueño del Boliche](C:/Users/lucas/.gemini/antigravity/brain/e2dc1bb1-612d-4dfa-b607-ff40938c64e5/mockup_panel_dueno_1797486794307.jpg)

---

> [!IMPORTANT]
> Revisá el logo mejorado, sus variantes y los mockups de todas las pantallas. Decime qué ajustes visuales querés realizar o si aprobás la identidad visual para avanzar con la **Etapa 1**.
