import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Pantalla principal exclusiva para clientes", () => {
  it("mantiene la landing limpia sin textos repetidos ni enlaces admin/explorar y con Google/Apple", () => {
    const homeSource = readFileSync(
      path.resolve(process.cwd(), "src/app/page.tsx"),
      "utf8",
    );

    expect(homeSource).not.toContain("/admin");
    expect(homeSource).not.toContain("/superadmin");
    expect(homeSource).not.toContain("/explorar");
    expect(homeSource).not.toContain("descubrir boliches");
    expect(homeSource).not.toContain("boliches cerca");
    expect(homeSource).toContain("/login?mode=signup");
    expect(homeSource).toContain("/login?mode=login");
    expect(homeSource).toContain("Crear usuario");
    expect(homeSource).toContain("Ya sos usuario");
    expect(homeSource).toContain("QuickOAuthButtons");
    expect(homeSource).toContain("InteractivePandaToken");
    expect(homeSource).toContain("DynamicNightBackdrop");
    expect(homeSource).toContain("StaffOrVenueModal");
    expect(homeSource).toContain("redirectIfAuthenticatedFromLanding");

    const oauthSource = readFileSync(
      path.resolve(process.cwd(), "src/components/auth/QuickOAuthButtons.tsx"),
      "utf8",
    );
    expect(oauthSource).toContain("o también podés registrarte con");
    expect(oauthSource).toContain("Google");
    expect(oauthSource).toContain("Apple");
    expect(oauthSource).toContain("Facebook");
    expect(oauthSource).toContain("startOAuthSignIn");
  });

  it("unifica el acceso de staff (/staff/login) y boliches (contacto@paypanda.online) en ¿Sos staff o boliche?", () => {
    const modalSource = readFileSync(
      path.resolve(process.cwd(), "src/components/client/StaffOrVenueModal.tsx"),
      "utf8",
    );
    expect(modalSource).toContain("¿Sos staff o boliche?");
    expect(modalSource).toContain("/staff/login");
    expect(modalSource).toContain("contacto@paypanda.online");
  });

  it("muestra únicamente la frase en el dorso de la ficha sin repetir PandaPay atrás", () => {
    const tokenSource = readFileSync(
      path.resolve(process.cwd(), "src/components/brand/InteractivePandaToken.tsx"),
      "utf8",
    );
    expect(tokenSource).toContain("Tu trago, tu entrada,");
    expect(tokenSource).toContain("tu noche");
    // El dorso no debe contener un bloque de texto "PandaPay" dentro de la cara trasera
    const afterBackStart = tokenSource.split("backContent={")[1] ?? "";
    const backSection = afterBackStart.split("Debajo de la ficha")[0] ?? "";
    expect(backSection).not.toContain("PandaPay");
    expect(backSection).not.toContain(">Panda<");
    expect(afterBackStart).toContain(">Panda<");
    expect(afterBackStart).toContain("text-[#FF8A3D]");
  });

  it("sirve la landing comercial de paypanda.online sin alterar pandapay-peach.vercel.app", () => {
    const middlewareSource = readFileSync(
      path.resolve(process.cwd(), "src/middleware.ts"),
      "utf8",
    );
    expect(middlewareSource).toContain("paypanda.online");
    expect(middlewareSource).toContain("www.paypanda.online");
    expect(middlewareSource).toContain('"/landing"');

    const landingSource = readFileSync(
      path.resolve(
        process.cwd(),
        "src/components/landing/PandaPayLandingClient.tsx",
      ),
      "utf8",
    );
    expect(landingSource).toContain("https://pandapay-peach.vercel.app");
    expect(landingSource).toContain("contacto@paypanda.online");
    expect(landingSource).toContain("25 días de prueba gratis para boliches y eventos");
    expect(landingSource).toContain("Clientes");
    expect(landingSource).toContain("Boliches y Eventos");
    expect(landingSource).not.toContain("Simulador en vivo");

    const loginFormSource = readFileSync(
      path.resolve(process.cwd(), "src/components/auth/ClientLoginForm.tsx"),
      "utf8",
    );
    expect(loginFormSource).toContain("StaffOrVenueModal");

    const screensSource = readFileSync(
      path.resolve(
        process.cwd(),
        "src/components/landing/AppScreensShowcase.tsx",
      ),
      "utf8",
    );
    expect(screensSource).toContain("Lado del Cliente");
    expect(screensSource).toContain("Panel Administrador & App de Staff");
    expect(screensSource).toContain("STAFF PUERTA");
    expect(screensSource).toContain("STAFF BARRA");
  });
});
