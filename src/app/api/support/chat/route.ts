import { NextResponse, type NextRequest } from "next/server";
import { isSuperadminActor } from "@/lib/permissions/guards";
import { getAuthenticatedActor } from "@/modules/auth/server";
import {
  askPandaSupportAssistant,
  SUPPORT_ASSISTANT_NAME,
  type SupportAudience,
  type SupportChatMessage,
} from "@/modules/support/ai-assistant";

export async function POST(request: NextRequest) {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json(
      { error: "Iniciá sesión para consultar a PANDA." },
      { status: 401 },
    );
  }

  let body: {
    audience?: SupportAudience;
    messages?: SupportChatMessage[];
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const audience: SupportAudience =
    body.audience === "admin" ? "admin" : "client";

  if (audience === "admin") {
    const isAdminOrSuperadmin =
      isSuperadminActor(actor.security) ||
      actor.security.memberships.some(
        (m) => m.role === "owner" || m.role === "manager",
      );

    if (!isAdminOrSuperadmin) {
      return NextResponse.json(
        { error: "No tenés permisos de administrador para este modo de PANDA." },
        { status: 403 },
      );
    }
  }

  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  if (rawMessages.length === 0) {
    return NextResponse.json(
      { error: "Escribí una consulta para PANDA." },
      { status: 400 },
    );
  }

  const sanitizedMessages: SupportChatMessage[] = rawMessages
    .filter(
      (m): m is SupportChatMessage =>
        Boolean(m) &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string",
    )
    .slice(-10);

  if (!sanitizedMessages.some((m) => m.role === "user")) {
    return NextResponse.json(
      { error: "Falta el mensaje de consulta." },
      { status: 400 },
    );
  }

  const result = await askPandaSupportAssistant({
    actor,
    audience,
    messages: sanitizedMessages,
  });

  return NextResponse.json({
    assistantName: SUPPORT_ASSISTANT_NAME,
    reply: result.reply,
    poweredBy: result.poweredBy,
  });
}
