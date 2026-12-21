"use client";

import Image from "next/image";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/ui/StatusBadge";

/**
 * Formatea negritas (**texto**) y código (`texto`) en mensajes de PANDA sin HTML crudo.
 */
function renderRichAssistantText(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[\s\S]+?\*\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-white/10 px-1 py-0.5 font-mono text-[11px] text-[#FF8A3D]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

export interface SupportUiMessage {
  role: "user" | "assistant";
  content: string;
}

const QUICK_PROMPTS: Record<"client" | "admin", string[]> = {
  client: [
    "¿Por qué no veo mi QR?",
    "¿Cómo uso el PIN en barra?",
    "¿Cuándo se desbloquea mi entrada?",
  ],
  admin: [
    "¿Cómo doy entradas o tragos FREE?",
    "¿Cómo funciona Split vs Centralizado?",
    "¿Cómo creo usuarios de Puerta y Barra?",
  ],
};

function buildInitialGreeting(params: {
  audience: "client" | "admin";
  personName?: string | null;
  venueName?: string | null;
}): string {
  const firstName = (params.personName ?? "").trim().split(/\s+/)[0] ?? "";
  const hello = firstName ? `¡Hola ${firstName}!` : "¡Hola!";

  if (params.audience === "admin") {
    const venuePart = params.venueName ? ` de ${params.venueName}` : "";
    return `${hello} Soy PANDA, tu asistente del panel${venuePart}. Te ayudo con pases FREE, Mercado Pago, tandas VIP, horarios o usuarios de Puerta y Barra.`;
  }

  return `${hello} Soy PANDA, tu asistente de PandaPay. Preguntame por tus entradas, QRs, PIN de barra o pagos con Mercado Pago.`;
}

interface SupportAiChatProps {
  audience: "client" | "admin";
  personName?: string | null;
  venueName?: string | null;
  compact?: boolean;
}

export function SupportAiChat({
  audience,
  personName,
  venueName,
  compact = false,
}: SupportAiChatProps) {
  const initialGreeting = buildInitialGreeting({
    audience,
    personName,
    venueName,
  });
  const [messages, setMessages] = useState<SupportUiMessage[]>([
    { role: "assistant", content: initialGreeting },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  async function sendMessage(text: string) {
    const clean = text.trim();
    if (!clean || sending) return;

    setErrorMsg(null);
    const nextHistory: SupportUiMessage[] = [
      ...messages,
      { role: "user", content: clean },
    ];
    setMessages(nextHistory);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/support/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audience,
          messages: nextHistory,
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setErrorMsg(data.error ?? "PANDA no pudo responder en este momento.");
        return;
      }
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.reply! },
      ]);
    } catch {
      setErrorMsg("Sin conexión para consultar a PANDA.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col space-y-3">
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#12101B]">
            <Image
              src="/brand/panda-soporte.png"
              alt="Asistente PANDA"
              fill
              sizes="36px"
              className="object-cover"
            />
          </div>
          <div>
            <p className="text-sm font-extrabold text-white">PANDA</p>
            <p className="text-[11px] text-[#FF8A3D]">
              Asistente •{" "}
              {audience === "admin" ? "Administradores" : "Clientes"}
            </p>
          </div>
        </div>
        <StatusBadge label="En línea" tone="success" />
      </div>

      {/* Chips rápidos */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_PROMPTS[audience].map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={sending}
            onClick={() => void sendMessage(prompt)}
            className="glass-pill cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:border-[#FF6B2B]/50 hover:text-white disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Historial de mensajes */}
      <div
        ref={scrollRef}
        className={`space-y-2.5 overflow-y-auto rounded-2xl border border-white/10 bg-black/40 p-3 ${
          compact ? "h-64" : "h-72"
        }`}
      >
        {messages.map((msg, idx) => (
          <div
            key={`${msg.role}-${idx}`}
            className={`flex ${
              msg.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[88%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                msg.role === "user"
                  ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] font-medium text-white"
                  : "border border-white/10 bg-white/[0.06] text-zinc-100"
              }`}
            >
              {msg.role === "assistant" && (
                <p className="mb-1 text-[10px] font-black tracking-wider text-[#FF8A3D] uppercase">
                  PANDA
                </p>
              )}
              {msg.role === "assistant"
                ? renderRichAssistantText(msg.content)
                : msg.content}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex justify-start">
            <div className="rounded-2xl border border-white/10 bg-white/[0.05] px-3.5 py-2 text-xs text-zinc-300">
              PANDA está escribiendo...
            </div>
          </div>
        )}
      </div>

      {errorMsg && (
        <p role="alert" className="text-xs text-rose-300">
          {errorMsg}
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Preguntale a PANDA..."
          className="flex-1 rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-base text-white placeholder:text-zinc-500 focus:border-[#FF6B2B] focus:outline-none sm:text-xs"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="btn-pandapay-primary cursor-pointer rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
        >
          Enviar
        </button>
      </form>

      <div className="flex items-center justify-between text-[11px] text-zinc-400">
        <a
          href="mailto:contacto@paypanda.online?subject=Soporte%20PandaPay"
          className="underline hover:text-[#FF8A3D]"
        >
          Hablar por email con soporte humano
        </a>
        <button
          type="button"
          onClick={() =>
            setMessages([{ role: "assistant", content: initialGreeting }])
          }
          className="cursor-pointer hover:text-white"
        >
          Reiniciar chat
        </button>
      </div>
    </div>
  );
}
