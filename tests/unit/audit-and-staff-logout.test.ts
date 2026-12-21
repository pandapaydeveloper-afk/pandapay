import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Auditoría detallada y confirmación de deslogueo del Staff", () => {
  it("exige confirmación con aviso de horario de deslogueo en puerta y barra", () => {
    const signOutSource = readFileSync(
      path.resolve(process.cwd(), "src/components/auth/SignOutButton.tsx"),
      "utf8",
    );
    expect(signOutSource).toContain("confirmStaffLogout");
    expect(signOutSource).toContain("¿Estás seguro que querés cerrar sesión?");
    expect(signOutSource).toContain("horario exacto de deslogueo");
    expect(signOutSource).toContain("Confirmar cierre de sesión");

    const doorPage = readFileSync(
      path.resolve(process.cwd(), "src/app/(staff)/staff/door/page.tsx"),
      "utf8",
    );
    const barPage = readFileSync(
      path.resolve(process.cwd(), "src/app/(staff)/staff/bar/page.tsx"),
      "utf8",
    );
    expect(doorPage).toContain("confirmStaffLogout");
    expect(barPage).toContain("confirmStaffLogout");
  });

  it("registra ingreso y salida de staff, emisión de entradas y consumo QR por persona en audit_logs", () => {
    const staffLogin = readFileSync(
      path.resolve(process.cwd(), "src/app/api/auth/staff-login/route.ts"),
      "utf8",
    );
    expect(staffLogin).toContain("staff_login");

    const logoutRoute = readFileSync(
      path.resolve(process.cwd(), "src/app/api/auth/logout/route.ts"),
      "utf8",
    );
    expect(logoutRoute).toContain("staff_logout");

    const auditService = readFileSync(
      path.resolve(process.cwd(), "src/modules/audit/service.ts"),
      "utf8",
    );
    expect(auditService).toContain("recordQrConsumptionAudit");
    expect(auditService).toContain("qr_consumed");
    expect(auditService).toContain("buyer_name");
    expect(auditService).toContain("buyer_dni");

    const validateRoute = readFileSync(
      path.resolve(process.cwd(), "src/app/api/qr/validate/route.ts"),
      "utf8",
    );
    expect(validateRoute).toContain("recordQrConsumptionAudit");

    const barAction = readFileSync(
      path.resolve(process.cwd(), "src/modules/qr/bar-action.ts"),
      "utf8",
    );
    expect(barAction).toContain("recordQrConsumptionAudit");

    const confirmOrder = readFileSync(
      path.resolve(process.cwd(), "src/modules/payments/confirm-order.ts"),
      "utf8",
    );
    expect(confirmOrder).toContain("qr_passes_emitted");
  });

  it("muestra categorías claras y resúmenes legibles en AuditLogList", () => {
    const listSource = readFileSync(
      path.resolve(process.cwd(), "src/components/shared/AuditLogList.tsx"),
      "utf8",
    );
    expect(listSource).toContain("Staff (Ingreso / Salida)");
    expect(listSource).toContain("Consumo QR");
    expect(listSource).toContain("Eventos y Entradas");
    expect(listSource).toContain("Ítems y Precios");
    expect(listSource).toContain("Consumido por");
  });
});
