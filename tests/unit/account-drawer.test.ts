import { describe, expect, it } from "vitest";
import {
  ACCOUNT_DRAWER_MENU_ORDER,
  PANDAPAY_SUPPORT_EMAIL,
} from "@/components/client/AccountDrawer";

describe("Panel Lateral Mi Cuenta", () => {
  it("mantiene exactamente el orden estricto de los 5 ítems especificados", () => {
    expect(ACCOUNT_DRAWER_MENU_ORDER).toEqual([
      "Datos personales",
      "Quiénes somos",
      "Soporte técnico (Próximamente)",
      "Contacto por email",
      "Cerrar sesión",
    ]);
  });

  it("usa el correo oficial de atención de PandaPay", () => {
    expect(PANDAPAY_SUPPORT_EMAIL).toBe("contacto@paypanda.online");
  });
});
