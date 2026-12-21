import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parsePostGisPoint } from "@/lib/geo/format";
import {
  isClientProfileComplete,
  validateClientIdentityProfile,
} from "@/modules/auth/contracts";

describe("Registro obligatorio (Nombre, Edad, DNI), PIN barra y Panda Bartender", () => {
  it("valida Nombre completo, Edad >= 18 y DNI numérico normalizado", () => {
    const valid = validateClientIdentityProfile({
      fullName: "  Sofía   Martínez ",
      age: "23",
      dni: "40.123.456",
    });
    expect(valid).toEqual({
      ok: true,
      data: {
        fullName: "Sofía Martínez",
        age: 23,
        dni: "40123456",
      },
    });

    expect(
      validateClientIdentityProfile({
        fullName: "So",
        age: 22,
        dni: "40123456",
      }).ok,
    ).toBe(false);

    expect(
      validateClientIdentityProfile({
        fullName: "Lucas Pérez",
        age: 17,
        dni: "45123456",
      }).ok,
    ).toBe(false);

    expect(
      validateClientIdentityProfile({
        fullName: "Lucas Pérez",
        age: 25,
        dni: "12345",
      }).ok,
    ).toBe(false);
  });

  it("exige perfil completo solo a clientes finales y no bloquea staff interno ni superadmin", () => {
    expect(
      isClientProfileComplete({
        full_name: "Ana Gómez",
        age: null,
        dni: null,
        is_internal_staff: false,
        global_role: "user",
      }),
    ).toBe(false);

    expect(
      isClientProfileComplete({
        full_name: "Ana Gómez",
        age: 24,
        dni: "39111222",
        is_internal_staff: false,
        global_role: "user",
      }),
    ).toBe(true);

    expect(
      isClientProfileComplete({
        full_name: "Barra 1",
        age: null,
        dni: null,
        is_internal_staff: true,
        global_role: "user",
      }),
    ).toBe(true);

    expect(
      isClientProfileComplete({
        full_name: "Admin Global",
        age: null,
        dni: null,
        is_internal_staff: false,
        global_role: "superadmin",
      }),
    ).toBe(true);
  });

  it("incluye la ficha giratoria Panda Bartender y el estado Preparando con PIN de 3 cifras", () => {
    const bartenderSource = readFileSync(
      path.resolve(process.cwd(), "src/components/brand/PandaBartenderToken.tsx"),
      "utf8",
    );
    expect(bartenderSource).toContain("/brand/ficha-panda-bartender.png");
    expect(bartenderSource).toContain("El bartender está");
    expect(bartenderSource).toContain("preparando tu trago");

    const modalSource = readFileSync(
      path.resolve(process.cwd(), "src/components/client/QrPassListAndModal.tsx"),
      "utf8",
    );
    expect(modalSource).toContain("Preparando");
    expect(modalSource).toContain("PandaBartenderToken");
    expect(modalSource).toContain("pickupPin");
    expect(modalSource).toContain("QrPassItemList");
    expect(modalSource).toContain("QrPassDetailModal");
    expect(modalSource).not.toContain("El bartender está preparando tu trago");

    const walletSource = readFileSync(
      path.resolve(process.cwd(), "src/components/client/MyQrWalletClient.tsx"),
      "utf8",
    );
    expect(walletSource).toContain("groupedByVenue");
    expect(walletSource).toContain("QrPassItemList");

    const layoutSource = readFileSync(
      path.resolve(process.cwd(), "src/app/(client)/layout.tsx"),
      "utf8",
    );
    expect(layoutSource).toContain("Mis QRs");
    expect(layoutSource).toContain("availableQrCount");
    expect(layoutSource).not.toContain("ConnectionBanner");

    const exploreSource = readFileSync(
      path.resolve(process.cwd(), "src/components/client/ExploreVenuesClient.tsx"),
      "utf8",
    );
    expect(exploreSource).not.toContain("Mis QRs");
    expect(exploreSource).toContain("Boliches");
    expect(exploreSource).toContain("Mapa");
    expect(exploreSource).toContain("VenuesMapView");
    expect(exploreSource).toContain("enableHighAccuracy: false");

    const mapSource = readFileSync(
      path.resolve(process.cwd(), "src/components/client/VenuesMapView.tsx"),
      "utf8",
    );
    expect(mapSource).toContain("tile.openstreetmap.org");
    expect(mapSource).toContain("server.arcgisonline.com");
    expect(mapSource).not.toContain("basemaps.cartocdn.com");
    expect(mapSource).toContain("logo_url");
    expect(mapSource).toContain("Activo");

    const nextConfigSource = readFileSync(
      path.resolve(process.cwd(), "next.config.ts"),
      "utf8",
    );
    expect(nextConfigSource).toContain("geolocation=(self)");

    expect(walletSource).not.toContain('status={isOnline ? "online"');

    const decoded = parsePostGisPoint(
      "0101000020E6100000008C67D0D0B34EC0BDA8DDAF026840C0",
    );
    expect(decoded).not.toBeNull();
    expect(decoded!.lat).toBeCloseTo(-32.81258, 3);
    expect(decoded!.lng).toBeCloseTo(-61.40481, 3);

    const venueSource = readFileSync(
      path.resolve(process.cwd(), "src/components/client/VenueDetailClient.tsx"),
      "utf8",
    );
    expect(venueSource).toContain("venue.id");
    expect(venueSource).toContain("venueConsumptionPasses");
    expect(venueSource).toContain("venueTicketPasses");
  });

  it("garantiza liberación doble en barra y protección de endpoints exclusivos de bar_staff", () => {
    const sqlSource = readFileSync(
      path.resolve(
        process.cwd(),
        "supabase/migrations/0013_bar_pin_preparing_and_user_dni.sql",
      ),
      "utf8",
    );
    expect(sqlSource).toContain("generate_unique_bar_pin");
    expect(sqlSource).toContain("confirm_bar_qr_delivery_atomic");
    expect(sqlSource).toContain("FOR UPDATE");
    expect(sqlSource).toContain("preparing");

    const barActionModule = readFileSync(
      path.resolve(process.cwd(), "src/modules/qr/bar-action.ts"),
      "utf8",
    );
    expect(barActionModule).toContain('role === "bar_staff"');

    const confirmApi = readFileSync(
      path.resolve(process.cwd(), "src/app/api/qr/confirm-delivery/route.ts"),
      "utf8",
    );
    expect(confirmApi).toContain("confirm_bar_qr_delivery_atomic");

    const cancelApi = readFileSync(
      path.resolve(process.cwd(), "src/app/api/qr/cancel-delivery/route.ts"),
      "utf8",
    );
    expect(cancelApi).toContain("cancel_bar_qr_preparation_atomic");

    const cancelSql = readFileSync(
      path.resolve(
        process.cwd(),
        "supabase/migrations/0014_bar_cancel_preparing_rpc.sql",
      ),
      "utf8",
    );
    expect(cancelSql).toContain("cancel_bar_qr_preparation_atomic");
    expect(cancelSql).toContain("status = 'active'");
    expect(cancelSql).toContain("TO service_role");

    const scannerSource = readFileSync(
      path.resolve(process.cwd(), "src/components/staff/StaffQrScanner.tsx"),
      "utf8",
    );
    expect(scannerSource.match(/"Confirmar entrega"/g)?.length).toBe(1);
    expect(scannerSource).toContain("Cancelar entrega");
    expect(scannerSource).toContain("/api/qr/cancel-delivery");
    expect(scannerSource).toContain("h-[100dvh] w-screen");
    expect(scannerSource).toContain("focusMode");
    expect(scannerSource).toContain("}, [cameraActive]);");

    const pendingApi = readFileSync(
      path.resolve(process.cwd(), "src/app/api/qr/bar-pending/route.ts"),
      "utf8",
    );
    expect(pendingApi).toContain('role === "bar_staff"');
  });
});
