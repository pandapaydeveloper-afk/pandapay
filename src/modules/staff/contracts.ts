import { ALL_PERMISSION_KEYS } from "@/lib/permissions/catalog";
import type { PermissionKey, StaffOperationalRole } from "@/types/domain";

export interface CreateInternalStaffInput {
  venueId: string;
  fullName: string;
  username: string;
  password: string;
  role: StaffOperationalRole;
}

export interface UpdateManagerPermissionsInput {
  venueId: string;
  membershipId: string;
  permissions: readonly PermissionKey[];
}

export function normalizePermissionList(
  permissions: readonly string[],
): PermissionKey[] {
  const validSet = new Set<string>(ALL_PERMISSION_KEYS);
  const deduped = new Set<PermissionKey>();

  for (const perm of permissions) {
    if (validSet.has(perm)) {
      deduped.add(perm as PermissionKey);
    }
  }
  return Array.from(deduped);
}
