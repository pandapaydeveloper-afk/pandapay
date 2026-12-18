import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Pantalla principal exclusiva para clientes", () => {
  it("no expone enlaces ni accesos al panel admin o superadmin desde la portada", () => {
    const homeSource = readFileSync(
      path.resolve(process.cwd(), "src/app/page.tsx"),
      "utf8",
    );

    expect(homeSource).not.toContain("/admin");
    expect(homeSource).not.toContain("/superadmin");
    expect(homeSource).toContain("/explorar");
    expect(homeSource).toContain("/login");
    expect(homeSource).toContain("/staff/login");
    expect(homeSource).toContain("InteractivePandaToken");
    expect(homeSource).toContain("DynamicNightBackdrop");
    expect(homeSource).toContain("VenuePartnerModal");
  });

  it("incluye la invitación comercial a contacto@paypanda.online en ¿Sos boliche?", () => {
    const modalSource = readFileSync(
      path.resolve(process.cwd(), "src/components/client/VenuePartnerModal.tsx"),
      "utf8",
    );
    expect(modalSource).toContain("¿Sos boliche?");
    expect(modalSource).toContain("contacto@paypanda.online");
  });
});
