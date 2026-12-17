import type { PermissionKey, QrPassType, VenueRole } from "@/types/domain";

export interface PermissionDefinition {
  key: PermissionKey;
  label: string;
  description: string;
}

/**
 * Catálogo oficial de permisos granulares asignables por checkbox a Encargados.
 */
export const MANAGER_PERMISSIONS_CATALOG: readonly PermissionDefinition[] = [
  {
    key: "sales.view",
    label: "Ver ventas",
    description: "Consultar órdenes, importes y detalle de compras del boliche.",
  },
  {
    key: "prices.edit",
    label: "Modificar precios",
    description: "Actualizar precios de productos existentes sin crear ni borrar ítems.",
  },
  {
    key: "products.manage",
    label: "Gestionar productos",
    description: "Crear, editar, pausar o eliminar consumiciones y categorías.",
  },
  {
    key: "presales.manage",
    label: "Gestionar preventas",
    description: "Configurar tandas de preventa, cupos y fechas de vigencia.",
  },
  {
    key: "tickets.manage",
    label: "Gestionar entradas",
    description: "Administrar eventos puntuales, plantillas recurrentes y tipos de entrada.",
  },
  {
    key: "staff.manage",
    label: "Administrar empleados",
    description: "Gestionar usuarios internos de personal de barra y puerta.",
  },
  {
    key: "reports.view",
    label: "Ver reportes",
    description: "Acceder a métricas de ventas, saldos y liquidaciones del boliche.",
  },
  {
    key: "audits.view",
    label: "Consultar auditorías",
    description: "Revisar el historial de cambios y validaciones QR del establecimiento.",
  },
] as const;

export const ALL_PERMISSION_KEYS = MANAGER_PERMISSIONS_CATALOG.map(
  (item) => item.key,
) as readonly PermissionKey[];

/**
 * Mapa estricto de validación QR permitida por rol operativo.
 */
export const STAFF_ALLOWED_PASS_TYPE: Record<
  Extract<VenueRole, "door_staff" | "bar_staff">,
  QrPassType
> = {
  door_staff: "ticket",
  bar_staff: "consumption",
};
