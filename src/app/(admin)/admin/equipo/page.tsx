import { TeamManager, type TeamMemberRow } from "@/components/admin/TeamManager";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireVenueAdminContext } from "@/modules/auth/server";
import type { MembershipStatus, PermissionKey, VenueRole } from "@/types/domain";

export default async function AdminTeamPage() {
  const { membership, venue } = await requireVenueAdminContext({
    requiredPermission: "staff.manage",
  });

  const admin = createSupabaseAdminClient();
  const [{ data: membersData }, { data: permsData }] = await Promise.all([
    admin
      .from("venue_memberships")
      .select("id, profile_id, role, status, username, created_at")
      .eq("venue_id", venue.id)
      .order("created_at", { ascending: true }),
    admin
      .from("membership_permissions")
      .select("membership_id, permission_key")
      .eq("venue_id", venue.id),
  ]);

  const profileIds = Array.from(
    new Set((membersData ?? []).map((m) => m.profile_id as string)),
  );
  const { data: profilesData } = profileIds.length
    ? await admin
        .from("profiles")
        .select("id, full_name, email")
        .in("id", profileIds)
    : { data: [] };

  const profileById = new Map(
    (profilesData ?? []).map((p) => [
      p.id as string,
      {
        full_name: (p.full_name as string | null) ?? null,
        email: (p.email as string | null) ?? null,
      },
    ]),
  );

  const permsByMember = new Map<string, PermissionKey[]>();
  for (const row of permsData ?? []) {
    const mId = row.membership_id as string;
    const list = permsByMember.get(mId) ?? [];
    list.push(row.permission_key as PermissionKey);
    permsByMember.set(mId, list);
  }

  const members: TeamMemberRow[] = (membersData ?? []).map((row) => {
    const prof = profileById.get(row.profile_id as string);
    return {
      membershipId: row.id as string,
      role: row.role as VenueRole,
      status: row.status as MembershipStatus,
      username: (row.username as string | null) ?? null,
      fullName: prof?.full_name ?? null,
      email: prof?.email ?? null,
      permissions: permsByMember.get(row.id as string) ?? [],
    };
  });

  return (
    <TeamManager
      venueId={venue.id}
      venueCode={venue.venue_code}
      isOwner={membership.role === "owner"}
      members={members}
    />
  );
}
