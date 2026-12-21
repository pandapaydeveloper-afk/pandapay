import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildPandaFallbackReply } from "@/modules/support/contracts";

describe("Soporte técnico con IA PANDA para clientes y administradores", () => {
  it("mantiene el nombre PANDA y responde en modo cliente usando su estado real", () => {
    const reply = buildPandaFallbackReply({
      audience: "client",
      userMessage: "¿Por qué no veo mi QR?",
      clientCtx: {
        firstName: "Lucas",
        activeQrCount: 2,
        preparingQrCount: 1,
        latestOrderStatus: "paid",
        latestOrderId: "12345678-abcd-4000-8000-000000000001",
        latestOrderVenue: "Amatis",
      },
    });

    expect(reply).toContain("PANDA");
    expect(reply).toContain("2 QR(s) activos");
    expect(reply).toContain("1 en preparación");
    expect(reply).toContain("30 minutos antes");
  });

  it("responde en modo administrador sobre pases FREE, Mercado Pago y staff", () => {
    const freeReply = buildPandaFallbackReply({
      audience: "admin",
      userMessage: "¿Cómo doy entradas o tragos FREE?",
      adminCtx: {
        venueName: "Amatis Club",
        venueCode: "AMATIS-01",
        paymentMode: "split",
        activeEventsCount: 2,
        activeProductsCount: 8,
        activeSchedulesCount: 2,
      },
    });
    expect(freeReply).toContain("PANDA");
    expect(freeReply).toContain("Amatis Club");
    expect(freeReply).toContain("/admin/cortesias");

    const mpReply = buildPandaFallbackReply({
      audience: "admin",
      userMessage: "¿Cómo funciona Split?",
      adminCtx: {
        venueName: "Amatis Club",
        venueCode: "AMATIS-01",
        paymentMode: "split",
        activeEventsCount: 2,
        activeProductsCount: 8,
        activeSchedulesCount: 2,
      },
    });
    expect(mpReply).toContain("Split 1:N");
  });

  it("integra PANDA en AccountDrawer del cliente, en botón flotante del panel admin y exige permisos en API", () => {
    const drawerSource = readFileSync(
      path.resolve(process.cwd(), "src/components/client/AccountDrawer.tsx"),
      "utf8",
    );
    expect(drawerSource).toContain("Soporte técnico (PANDA)");
    expect(drawerSource).toContain('<SupportAiChat audience="client"');

    const adminLayoutSource = readFileSync(
      path.resolve(process.cwd(), "src/app/(admin)/layout.tsx"),
      "utf8",
    );
    expect(adminLayoutSource).toContain("AdminSupportFloatingButton");

    const floatingBtnSource = readFileSync(
      path.resolve(
        process.cwd(),
        "src/components/admin/AdminSupportFloatingButton.tsx",
      ),
      "utf8",
    );
    expect(floatingBtnSource).toContain("fixed right-4 bottom-4");
    expect(floatingBtnSource).toContain("PANDA");
    expect(floatingBtnSource).toContain('<SupportAiChat audience="admin"');

    const apiSource = readFileSync(
      path.resolve(process.cwd(), "src/app/api/support/chat/route.ts"),
      "utf8",
    );
    expect(apiSource).toContain("getAuthenticatedActor");
    expect(apiSource).toContain('m.role === "owner" || m.role === "manager"');
    expect(apiSource).toContain("SUPPORT_ASSISTANT_NAME");
  });
});
