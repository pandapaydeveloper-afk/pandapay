import type { Metadata } from "next";
import { PandaPayLandingClient } from "@/components/landing/PandaPayLandingClient";

export const metadata: Metadata = {
  title: "PandaPay — Tu noche sin filas. Tu boliche en tiempo real.",
  description:
    "Plataforma digital para boliches y eventos nocturnos: entradas anticipadas, consumiciones en barra con PIN de 3 dígitos, Mercado Pago y QR individuales.",
};

export default function PayPandaLandingPage() {
  return <PandaPayLandingClient />;
}
