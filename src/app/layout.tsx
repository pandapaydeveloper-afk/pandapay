import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { ServiceWorkerRegistrar } from "@/components/pwa/ServiceWorkerRegistrar";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "PandaPay — Entradas, Consumiciones y QR Nocturno",
    template: "%s | PandaPay",
  },
  description:
    "Plataforma multi-boliche para descubrir establecimientos cercanos, comprar entradas y consumiciones y validar QR individuales.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "PandaPay",
  },
  icons: {
    icon: "/brand/logo-app-icon.png",
    apple: "/brand/logo-app-icon-maskable.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#0B0A10",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="ambient-backdrop font-sans antialiased selection:bg-[#FF6B2B]/30 selection:text-white">
        <ServiceWorkerRegistrar />
        {children}
      </body>
    </html>
  );
}
