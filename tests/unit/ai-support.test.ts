import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildPandaFallbackReply,
  SUPPORT_CHAT_TTL_MS,
} from "@/modules/support/contracts";

describe("Asistente PANDA para clientes y administradores", () => {
  it("llama por nombre al cliente, mantiene continuidad conversacional y no repite saludo", () => {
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

    const followUpOnSameTopic = buildPandaFallbackReply({
      audience: "client",
      userMessage: "y si sigue igual?",
      messages: [
        { role: "assistant", content: "¡Hola Lucas! Soy PANDA..." },
        { role: "user", content: "¿Por qué no veo mi QR?" },
        { role: "assistant", content: firstReply },
        { role: "user", content: "y si sigue igual?" },
      ],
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

    expect(followUpOnSameTopic).not.toContain("¡Hola");
    expect(followUpOnSameTopic).toContain("Lucas,");
    expect(followUpOnSameTopic).toContain("30 minutos antes");
  });

  it("depura conversaciones tras 10 minutos de inactividad y usa avatar telemarketer", () => {
    expect(SUPPORT_CHAT_TTL_MS).toBe(10 * 60 * 1000);

    const chatSource = readFileSync(
      path.resolve(process.cwd(), "src/components/support/SupportAiChat.tsx"),
      "utf8",
    );
    expect(chatSource).toContain("SUPPORT_CHAT_TTL_MS");
    expect(chatSource).toContain("purgeConversation");
    expect(chatSource).not.toContain("con IA");
    expect(chatSource).toContain("personName");
    expect(chatSource).toContain("/brand/panda-soporte.png");
    expect(chatSource).toContain("renderRichAssistantText");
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
