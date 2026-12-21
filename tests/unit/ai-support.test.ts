import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildPandaFallbackReply } from "@/modules/support/contracts";

describe("Asistente PANDA para clientes y administradores", () => {
  it("llama por nombre al cliente, no repite saludo cuando alreadyGreeted es true y no dice IA", () => {
    const firstReply = buildPandaFallbackReply({
      audience: "client",
      userMessage: "¿Por qué no veo mi QR?",
      alreadyGreeted: false,
      clientCtx: {
        firstName: "Lucas",
        activeQrCount: 2,
        preparingQrCount: 1,
        latestOrderStatus: "paid",
        latestOrderId: "12345678-abcd-4000-8000-000000000001",
        latestOrderVenue: "Amatis",
      },
    });

    expect(firstReply).toContain("¡Hola Lucas!");
    expect(firstReply).toContain("PANDA");
    expect(firstReply).toContain("2 QR(s) activos");

    const followUp = buildPandaFallbackReply({
      audience: "client",
      userMessage: "¿Cómo uso el PIN?",
      alreadyGreeted: true,
      clientCtx: {
        firstName: "Lucas",
        activeQrCount: 2,
        preparingQrCount: 0,
        latestOrderStatus: "paid",
        latestOrderId: "12345678-abcd-4000-8000-000000000001",
        latestOrderVenue: "Amatis",
      },
    });

    expect(followUp).not.toContain("¡Hola");
    expect(followUp).not.toContain("Soy");
    expect(followUp).toContain("Lucas,");
    expect(followUp).toContain("PIN de 3 dígitos");
  });

  it("llama por nombre al dueño/admin, responde directo sin repetir saludo ni mencionar IA", () => {
    const freeReply = buildPandaFallbackReply({
      audience: "admin",
      userMessage: "¿Cómo doy entradas o tragos FREE?",
      alreadyGreeted: true,
      adminCtx: {
        ownerFirstName: "Martín",
        venueName: "Amatis Club",
        venueCode: "AMATIS-01",
        paymentMode: "split",
        activeEventsCount: 2,
        activeProductsCount: 8,
        activeSchedulesCount: 2,
      },
    });
    expect(freeReply).not.toContain("¡Hola");
    expect(freeReply).toContain("Martín,");
    expect(freeReply).toContain("Amatis Club");
    expect(freeReply).toContain("/admin/cortesias");
  });

  it("integra PANDA como Asistente (sin mencionar IA) en cliente y botón flotante admin", () => {
    const chatSource = readFileSync(
      path.resolve(process.cwd(), "src/components/support/SupportAiChat.tsx"),
      "utf8",
    );
    expect(chatSource).not.toContain("con IA");
    expect(chatSource).toContain("personName");
    expect(chatSource).toContain("/brand/panda-soporte.png");
    expect(chatSource).toContain("renderRichAssistantText");

    const drawerSource = readFileSync(
      path.resolve(process.cwd(), "src/components/client/AccountDrawer.tsx"),
      "utf8",
    );
    expect(drawerSource).toContain("Soporte técnico (PANDA)");
    expect(drawerSource).toContain('label="Asistente"');
    expect(drawerSource).toContain("personName={user.fullName}");

    const floatingBtnSource = readFileSync(
      path.resolve(
        process.cwd(),
        "src/components/admin/AdminSupportFloatingButton.tsx",
      ),
      "utf8",
    );
    expect(floatingBtnSource).toContain("fixed right-4 bottom-4");
    expect(floatingBtnSource).toContain("PANDA");
    expect(floatingBtnSource).toContain("Asistente");
    expect(floatingBtnSource).not.toContain("Soporte IA");
    expect(floatingBtnSource).toContain("personName={adminName}");
  });
});
