import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Pases FREE para administradores y mail de bienvenida personalizado", () => {
  it("soporta otorgamiento FREE de entradas y consumiciones y checkout $0 sin Mercado Pago", () => {
    const courtesyApi = readFileSync(
      path.resolve(process.cwd(), "src/app/api/admin/courtesy/route.ts"),
      "utf8",
    );
    expect(courtesyApi).toContain("tickets.manage");
    expect(courtesyApi).toContain("products.manage");
    expect(courtesyApi).toContain("grantVenueCourtesyFreePasses");

    const courtesyModule = readFileSync(
      path.resolve(process.cwd(), "src/modules/admin/courtesy.ts"),
      "utf8",
    );
    expect(courtesyModule).toContain("confirmZeroCostOrder");
    expect(courtesyModule).toContain("courtesy_free_granted");
    expect(courtesyModule).toContain("unit_price_cents: 0");

    const checkoutApi = readFileSync(
      path.resolve(process.cwd(), "src/app/api/client/checkout/route.ts"),
      "utf8",
    );
    expect(checkoutApi).toContain("created.gross_amount_cents === 0");
    expect(checkoutApi).toContain("isFreeOrder: true");
  });

  it("incluye la sección Dar Free en navegación y dashboard del administrador", () => {
    const layoutSource = readFileSync(
      path.resolve(process.cwd(), "src/app/(admin)/layout.tsx"),
      "utf8",
    );
    expect(layoutSource).toContain("/admin/cortesias");
    expect(layoutSource).toContain("Dar Free");

    const managerSource = readFileSync(
      path.resolve(process.cwd(), "src/components/admin/CourtesyManager.tsx"),
      "utf8",
    );
    expect(managerSource).toContain("Entrada FREE");
    expect(managerSource).toContain("Consumición FREE");
  });

  it("incluye plantillas HTML con logo PandaPay y mensaje de bienvenida para correo de verificación", () => {
    const confirmHtml = readFileSync(
      path.resolve(process.cwd(), "supabase/templates/confirm-signup.html"),
      "utf8",
    );
    expect(confirmHtml).toContain("logo-app-icon.png");
    expect(confirmHtml).toContain("¡Bienvenido a PandaPay!");
    expect(confirmHtml).toContain("{{ .ConfirmationURL }}");
    expect(confirmHtml).toContain("Confirmar mi cuenta");

    const magicHtml = readFileSync(
      path.resolve(process.cwd(), "supabase/templates/magic-link.html"),
      "utf8",
    );
    expect(magicHtml).toContain("logo-app-icon.png");
    expect(magicHtml).toContain("{{ .ConfirmationURL }}");
  });
});
