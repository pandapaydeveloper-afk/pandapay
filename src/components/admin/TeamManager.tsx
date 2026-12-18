"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { MANAGER_PERMISSIONS_CATALOG } from "@/lib/permissions/catalog";
import type { MembershipStatus, PermissionKey, VenueRole } from "@/types/domain";

export interface TeamMemberRow {
  membershipId: string;
  role: VenueRole;
  status: MembershipStatus;
  username: string | null;
  fullName: string | null;
  email: string | null;
  permissions: PermissionKey[];
}

interface TeamManagerProps {
  venueId: string;
  venueCode: string;
  isOwner: boolean;
  members: TeamMemberRow[];
}

const ROLE_LABELS: Record<VenueRole, string> = {
  owner: "Dueño",
  manager: "Encargado",
  bar_staff: "Personal de Barra",
  door_staff: "Personal de Puerta",
};

export function TeamManager({
  venueId,
  venueCode,
  isOwner,
  members,
}: TeamManagerProps) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Alta de staff interno (Barra / Puerta)
  const [staffName, setStaffName] = useState("");
  const [staffUsername, setStaffUsername] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [staffRole, setStaffRole] = useState<"bar_staff" | "door_staff">(
    "bar_staff",
  );

  // Alta de encargado (solo Dueño)
  const [mgrName, setMgrName] = useState("");
  const [mgrEmail, setMgrEmail] = useState("");
  const [mgrPassword, setMgrPassword] = useState("");
  const [mgrPerms, setMgrPerms] = useState<PermissionKey[]>(["sales.view"]);

  // Estado para reset de clave
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");

  function toggleNewManagerPerm(key: PermissionKey) {
    setMgrPerms((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId,
          role: staffRole,
          fullName: staffName,
          username: staffUsername,
          password: staffPassword,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo crear el empleado.");
        return;
      }
      setFeedback(
        `Usuario interno @${staffUsername.toLowerCase()} creado. Puede ingresar en /staff/login con el código ${venueCode}.`,
      );
      setStaffName("");
      setStaffUsername("");
      setStaffPassword("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateManager(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId,
          role: "manager",
          fullName: mgrName,
          email: mgrEmail,
          password: mgrPassword,
          permissions: mgrPerms,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo crear el encargado.");
        return;
      }
      setFeedback(`Encargado ${mgrEmail.toLowerCase()} creado con sus permisos.`);
      setMgrName("");
      setMgrEmail("");
      setMgrPassword("");
      setMgrPerms(["sales.view"]);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(member: TeamMemberRow) {
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const nextStatus: MembershipStatus =
        member.status === "active" ? "suspended" : "active";
      const res = await fetch(`/api/admin/staff/${member.membershipId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueId, status: nextStatus }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo actualizar el estado.");
        return;
      }
      setFeedback("Estado del miembro actualizado.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleExistingManagerPerm(
    member: TeamMemberRow,
    key: PermissionKey,
  ) {
    setErrorMsg(null);
    setFeedback(null);
    const nextPerms = member.permissions.includes(key)
      ? member.permissions.filter((p) => p !== key)
      : [...member.permissions, key];

    setBusy(true);
    try {
      const res = await fetch(`/api/admin/staff/${member.membershipId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueId, permissions: nextPerms }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudieron actualizar los permisos.");
        return;
      }
      setFeedback("Permisos actualizados.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function submitPasswordReset(membershipId: string) {
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/staff/${membershipId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueId, newPassword: resetPassword }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo cambiar la contraseña.");
        return;
      }
      setFeedback("Contraseña del empleado actualizada.");
      setResetTargetId(null);
      setResetPassword("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <GlassCard accent="orange" className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-zinc-300">
            Código del boliche para el login de Barra y Puerta en{" "}
            <span className="font-mono text-white">/staff/login</span>:
          </p>
          <p className="mt-1 font-mono text-2xl font-extrabold tracking-wider text-[#FF8A3D]">
            {venueCode}
          </p>
        </div>
        <StatusBadge label="Sin email ni teléfono requerido para Staff" tone="orange" />
      </GlassCard>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-sm text-rose-200"
        >
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-200">
          {feedback}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Crear Personal de Barra / Puerta */}
        <GlassCard accent="orange" className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-white">
              Crear Personal de Barra o Puerta
            </h2>
            <p className="text-xs text-zinc-300">
              Generá usuario y contraseña internos según su función.
            </p>
          </div>

          <form onSubmit={handleCreateStaff} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Nombre visible"
                className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />
              <select
                value={staffRole}
                onChange={(e) =>
                  setStaffRole(e.target.value as "bar_staff" | "door_staff")
                }
                className="rounded-xl border border-white/15 bg-[#12101B] px-3 py-2 text-sm text-white"
              >
                <option value="bar_staff">Personal de Barra</option>
                <option value="door_staff">Personal de Puerta</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={staffUsername}
                onChange={(e) => setStaffUsername(e.target.value.toLowerCase())}
                placeholder="Usuario (ej: barra_1)"
                className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm lowercase text-white"
              />
              <input
                type="password"
                required
                minLength={6}
                value={staffPassword}
                onChange={(e) => setStaffPassword(e.target.value)}
                placeholder="Contraseña (6+)"
                className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="btn-pandapay-primary w-full cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              Crear empleado operativo
            </button>
          </form>
        </GlassCard>

        {/* Crear Encargado (solo Dueño) */}
        <GlassCard accent="violet" className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-white">
              Crear Encargado (Checkboxes)
            </h2>
            <p className="text-xs text-zinc-300">
              {isOwner
                ? "Activá o desactivá individualmente los permisos del encargado."
                : "Solo el dueño del boliche puede crear o editar encargados."}
            </p>
          </div>

          {isOwner ? (
            <form onSubmit={handleCreateManager} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={mgrName}
                  onChange={(e) => setMgrName(e.target.value)}
                  placeholder="Nombre completo"
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
                <input
                  type="email"
                  required
                  value={mgrEmail}
                  onChange={(e) => setMgrEmail(e.target.value)}
                  placeholder="Correo electrónico"
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
              </div>
              <input
                type="password"
                value={mgrPassword}
                onChange={(e) => setMgrPassword(e.target.value)}
                placeholder="Contraseña inicial (8+ si aún no tiene cuenta)"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />

              <div className="grid grid-cols-2 gap-2 pt-1">
                {MANAGER_PERMISSIONS_CATALOG.map((perm) => (
                  <label
                    key={perm.key}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-200"
                  >
                    <input
                      type="checkbox"
                      checked={mgrPerms.includes(perm.key)}
                      onChange={() => toggleNewManagerPerm(perm.key)}
                      className="accent-[#7C3AED]"
                    />
                    {perm.label}
                  </label>
                ))}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="glass-pill w-full cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-60"
              >
                Crear encargado con permisos
              </button>
            </form>
          ) : (
            <p className="text-xs text-zinc-400">
              Tenés permiso para administrar personal de barra y puerta, pero no
              para modificar encargados.
            </p>
          )}
        </GlassCard>
      </div>

      {/* Listado actual del equipo */}
      <GlassCard className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">Equipo del Boliche</h2>
          <StatusBadge label={`${members.length} miembros`} tone="neutral" />
        </div>

        <div className="space-y-3">
          {members.map((member) => {
            const isStaff =
              member.role === "bar_staff" || member.role === "door_staff";
            const canToggleMember =
              member.role !== "owner" && (isOwner || isStaff);

            return (
              <div
                key={member.membershipId}
                className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-white">
                        {member.fullName ?? member.username ?? member.email}
                      </p>
                      <StatusBadge
                        label={ROLE_LABELS[member.role]}
                        tone={
                          member.role === "bar_staff"
                            ? "orange"
                            : member.role === "door_staff" ||
                                member.role === "manager"
                              ? "violet"
                              : "neutral"
                        }
                      />
                      <StatusBadge
                        label={
                          member.status === "active" ? "Activo" : "Suspendido"
                        }
                        tone={
                          member.status === "active" ? "success" : "danger"
                        }
                      />
                    </div>
                    <p className="text-xs text-zinc-400">
                      {member.username
                        ? `Usuario interno: @${member.username}`
                        : member.email}
                    </p>
                  </div>

                  {canToggleMember && (
                    <div className="flex flex-wrap gap-2">
                      {isStaff && (
                        <button
                          type="button"
                          onClick={() => {
                            setResetTargetId(
                              resetTargetId === member.membershipId
                                ? null
                                : member.membershipId,
                            );
                            setResetPassword("");
                          }}
                          className="glass-pill cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
                        >
                          Cambiar clave
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggleStatus(member)}
                        className="glass-pill cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
                      >
                        {member.status === "active" ? "Suspender" : "Reactivar"}
                      </button>
                    </div>
                  )}
                </div>

                {resetTargetId === member.membershipId && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                    <input
                      type="password"
                      minLength={6}
                      value={resetPassword}
                      onChange={(e) => setResetPassword(e.target.value)}
                      placeholder="Nueva contraseña (6+)"
                      className="rounded-xl border border-white/15 bg-black/40 px-3 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={busy || resetPassword.length < 6}
                      onClick={() => submitPasswordReset(member.membershipId)}
                      className="btn-pandapay-primary cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Guardar nueva clave
                    </button>
                  </div>
                )}

                {member.role === "manager" && (
                  <div className="grid grid-cols-2 gap-2 border-t border-white/10 pt-3 sm:grid-cols-4">
                    {MANAGER_PERMISSIONS_CATALOG.map((perm) => (
                      <label
                        key={perm.key}
                        className="flex items-center gap-2 text-xs text-zinc-200"
                      >
                        <input
                          type="checkbox"
                          disabled={!isOwner || busy}
                          checked={member.permissions.includes(perm.key)}
                          onChange={() =>
                            toggleExistingManagerPerm(member, perm.key)
                          }
                          className="accent-[#7C3AED]"
                        />
                        {perm.label}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </GlassCard>
    </div>
  );
}
