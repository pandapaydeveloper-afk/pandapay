import { describe, expect, it } from "vitest";
import { buildPaymentModeAuditPayload } from "@/modules/audit/contracts";
import {
  buildInternalStaffEmail,
  getStaffLandingPath,
  isValidInternalUsername,
  isValidVenueCode,
} from "@/modules/auth/contracts";
import { normalizePermissionList } from "@/modules/staff/contracts";

describe("Etapa 2 — Contratos de autenticación interna, permisos y auditoría", () => {
  it("construye emails internos sintéticos no ruteables y valida formatos de código/usuario", () => {
    expect(buildInternalStaffEmail("venue-123", "Barra_Lucas")).toBe(
      "barra_lucas.venue-123@staff.pandapay.internal",
    );
    expect(isValidVenueCode("NEON01")).toBe(true);
    expect(isValidVenueCode("ab")).toBe(false);
    expect(isValidInternalUsername("barra_1")).toBe(true);
    expect(isValidInternalUsername("a")).toBe(false);
    expect(isValidInternalUsername("con espacio")).toBe(false);
  });

  it("enruta estrictamente puerta y barra a su pantalla operativa correspondiente", () => {
    expect(getStaffLandingPath("door_staff")).toBe("/staff/door");
    expect(getStaffLandingPath("bar_staff")).toBe("/staff/bar");
  });

  it("filtra claves inválidas y deduplica permisos de encargados", () => {
    const normalized = normalizePermissionList([
      "sales.view",
      "sales.view",
      "superadmin.override",
      "audits.view",
    ]);
    expect(normalized).toEqual(["sales.view", "audits.view"]);
  });

  it("genera payload de auditoría coherente para solicitudes de cambio de modalidad", () => {
    const audit = buildPaymentModeAuditPayload({
      venueId: "v1",
      requestId: "req-1",
      actorProfileId: "owner-1",
      actorRole: "owner",
      previousMode: "centralized",
      requestedMode: "split",
      status: "pending",
    });

    expect(audit.action).toBe("payment_mode_change_pending");
    expect(audit.beforeData).toEqual({ active_mode: "centralized" });
    expect(audit.afterData).toMatchObject({
      previous_mode: "centralized",
      requested_mode: "split",
      status: "pending",
    });
  });
});
