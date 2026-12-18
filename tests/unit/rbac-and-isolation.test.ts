import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  canActorApprovePaymentModeChange,
  canAssignVenueRole,
  canRoleValidatePassType,
  hasVenuePermission,
  type ActorSecurityContext,
} from "@/lib/permissions/guards";
import { canPubliclyRegisterRole } from "@/modules/auth/contracts";

const VENUE_A = "11111111-1111-1111-1111-111111111111";
const VENUE_B = "22222222-2222-2222-2222-222222222222";

const ownerVenueA: ActorSecurityContext = {
  profileId: "user-owner-a",
  globalRole: "user",
  isActive: true,
  memberships: [
    {
      id: "mem-owner-a",
      venue_id: VENUE_A,
      profile_id: "user-owner-a",
      role: "owner",
      username: null,
      status: "active",
      created_by: null,
      created_at: "",
      updated_at: "",
    },
  ],
  permissionsByMembershipId: {},
};

const managerVenueA: ActorSecurityContext = {
  profileId: "user-manager-a",
  globalRole: "user",
  isActive: true,
  memberships: [
    {
      id: "mem-manager-a",
      venue_id: VENUE_A,
      profile_id: "user-manager-a",
      role: "manager",
      username: null,
      status: "active",
      created_by: "user-owner-a",
      created_at: "",
      updated_at: "",
    },
  ],
  permissionsByMembershipId: {
    "mem-manager-a": ["sales.view", "products.manage"],
  },
};

const superadminActor: ActorSecurityContext = {
  profileId: "superadmin-1",
  globalRole: "superadmin",
  isActive: true,
  memberships: [],
  permissionsByMembershipId: {},
};

describe("Aislamiento multi-tenant y permisos por rol", () => {
  it("impide que el dueño de un boliche acceda a permisos de otro boliche", () => {
    expect(hasVenuePermission(ownerVenueA, VENUE_A, "sales.view")).toBe(true);
    expect(hasVenuePermission(ownerVenueA, VENUE_B, "sales.view")).toBe(false);
    expect(hasVenuePermission(ownerVenueA, VENUE_B, "staff.manage")).toBe(false);
  });

  it("aplica estrictamente los checkboxes asignados al encargado", () => {
    expect(hasVenuePermission(managerVenueA, VENUE_A, "sales.view")).toBe(true);
    expect(hasVenuePermission(managerVenueA, VENUE_A, "products.manage")).toBe(true);
    expect(hasVenuePermission(managerVenueA, VENUE_A, "prices.edit")).toBe(false);
    expect(hasVenuePermission(managerVenueA, VENUE_A, "audits.view")).toBe(false);
    expect(hasVenuePermission(managerVenueA, VENUE_B, "sales.view")).toBe(false);
  });

  it("separa estrictamente validación QR de puerta (entradas) y barra (consumiciones)", () => {
    expect(canRoleValidatePassType("door_staff", "ticket")).toBe(true);
    expect(canRoleValidatePassType("door_staff", "consumption")).toBe(false);

    expect(canRoleValidatePassType("bar_staff", "consumption")).toBe(true);
    expect(canRoleValidatePassType("bar_staff", "ticket")).toBe(false);

    expect(canRoleValidatePassType("owner", "ticket")).toBe(false);
    expect(canRoleValidatePassType("manager", "consumption")).toBe(false);
  });

  it("impide escalación de privilegios al asignar roles dentro del boliche", () => {
    expect(canAssignVenueRole("owner", "manager")).toBe(true);
    expect(canAssignVenueRole("owner", "owner")).toBe(false);
    expect(canAssignVenueRole("manager", "bar_staff")).toBe(true);
    expect(canAssignVenueRole("manager", "manager")).toBe(false);
    expect(canAssignVenueRole("bar_staff", "door_staff")).toBe(false);
  });

  it("bloquea el registro público como Superadmin y reserva a Superadmin la aprobación de modalidades", () => {
    expect(canPubliclyRegisterRole("user")).toBe(true);
    expect(canPubliclyRegisterRole("superadmin")).toBe(false);
    expect(canActorApprovePaymentModeChange(ownerVenueA)).toBe(false);
    expect(canActorApprovePaymentModeChange(superadminActor)).toBe(true);
  });

  it("permite al Superadmin ingresar directamente a la vista dueño de cualquier boliche sin perder aislamiento de dueños", () => {
    expect(hasVenuePermission(superadminActor, VENUE_A, "sales.view")).toBe(true);
    expect(hasVenuePermission(superadminActor, VENUE_B, "staff.manage")).toBe(true);
    expect(canAssignVenueRole("superadmin", "owner")).toBe(true);

    const enterVenueApi = readFileSync(
      path.resolve(process.cwd(), "src/app/api/superadmin/enter-venue/route.ts"),
      "utf8",
    );
    expect(enterVenueApi).toContain("requireSuperadminApi");
    expect(enterVenueApi).toContain("SUPERADMIN_ADMIN_VENUE_COOKIE");

    const apiGuardsSource = readFileSync(
      path.resolve(process.cwd(), "src/modules/auth/api-guards.ts"),
      "utf8",
    );
    expect(apiGuardsSource).toContain("isSuperadminActor");
    expect(apiGuardsSource).toContain("isSuperadminOverride");

    const consoleSource = readFileSync(
      path.resolve(
        process.cwd(),
        "src/components/superadmin/SuperadminConsole.tsx",
      ),
      "utf8",
    );
    expect(consoleSource).toContain("Entrar como Dueño");
    expect(consoleSource).toContain("/api/superadmin/enter-venue");
  });
});
