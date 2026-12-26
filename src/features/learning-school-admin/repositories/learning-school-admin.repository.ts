import type { Database } from "@/core/database/database.types";
import { supabase } from "@/core/infrastructure/supabase/client";
import type { Organization } from "@/core/organization/types/organization.types";

const SCHOOL_ADMIN_PAGE_SIZE = 1000;

async function fetchAllPages<T>(query: {
  range: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>;
}): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += SCHOOL_ADMIN_PAGE_SIZE) {
    const { data, error } = await query.range(offset, offset + SCHOOL_ADMIN_PAGE_SIZE - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < SCHOOL_ADMIN_PAGE_SIZE) return rows;
  }
}

const SCHOOL_ADMIN_ID_BATCH_SIZE = 200;

async function fetchByIdBatches<T>(
  ids: string[],
  fetchBatch: (batch: string[]) => Promise<T[]>,
): Promise<T[]> {
  const uniqueIds = [...new Set(ids)].filter(Boolean);
  const rows: T[] = [];
  for (let offset = 0; offset < uniqueIds.length; offset += SCHOOL_ADMIN_ID_BATCH_SIZE) {
    rows.push(...await fetchBatch(uniqueIds.slice(offset, offset + SCHOOL_ADMIN_ID_BATCH_SIZE)));
  }
  return rows;
}

type OrganizationRow = Database["public"]["Tables"]["organizations"]["Row"];
type UserRow = Pick<Database["public"]["Tables"]["users"]["Row"], "id" | "name" | "email" | "auth_user_id">;

export type SchoolStaffMembershipStatus = "active" | "inactive";

export interface SchoolAdminUser {
  id: string;
  name: string;
  email: string;
}

function mapOrganization(row: OrganizationRow): Organization {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    code: row.code,
    country: row.country,
    currency: row.currency,
    timezone: row.timezone,
    status: row.status as Organization["status"],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapUser(row: UserRow): SchoolAdminUser {
  return { id: row.id, name: row.name ?? "Unnamed user", email: row.email ?? "" };
}

export const learningSchoolAdminRepository = {
  async listManageableOrganizations(userId: string): Promise<Organization[]> {
    const memberships = await fetchAllPages(supabase
      .from("organization_memberships")
      .select("organization_id")
      .eq("user_id", userId)
      .eq("status", "active"));

    const organizationIds = [...new Set((memberships ?? []).map((item) => item.organization_id))];
    if (!organizationIds.length) return [];

    const data = await fetchByIdBatches(organizationIds, (batch) => fetchAllPages(supabase
      .from("organizations")
      .select("*")
      .in("id", batch)
      .eq("status", "active")
      .order("name", { ascending: true })));
    return data.map(mapOrganization);
  },

  async listUsersByIds(tenantId: string, userIds: string[]): Promise<SchoolAdminUser[]> {
    const ids = [...new Set(userIds)].filter(Boolean);
    if (!ids.length) return [];

    // Class memberships can reference either the application user ID or the
    // linked Supabase Auth ID. Resolve both forms without crossing tenants.
    const [byApplicationId, byAuthId] = await Promise.all([
      fetchByIdBatches(ids, (batch) => fetchAllPages(supabase
        .from("users")
        .select("id,name,email,auth_user_id")
        .eq("tenant_id", tenantId)
        .in("id", batch))),
      fetchByIdBatches(ids, (batch) => fetchAllPages(supabase
        .from("users")
        .select("id,name,email,auth_user_id")
        .eq("tenant_id", tenantId)
        .in("auth_user_id", batch))),
    ]);

    const profiles = new Map<string, SchoolAdminUser>();
    for (const row of byApplicationId as UserRow[]) {
      profiles.set(row.id, mapUser(row));
    }
    for (const row of byAuthId as UserRow[]) {
      if (row.auth_user_id && ids.includes(row.auth_user_id)) {
        profiles.set(row.auth_user_id, { ...mapUser(row), id: row.auth_user_id });
      }
    }
    return [...profiles.values()].sort((a, b) => a.name.localeCompare(b.name));
  },

  async listEligibleUsers(organizationId: string, tenantId: string): Promise<SchoolAdminUser[]> {
    const [memberships, profiles] = await Promise.all([
      fetchAllPages(supabase
        .from("organization_memberships")
        .select("organization_id,user_id")
        .eq("tenant_id", tenantId)
        .eq("status", "active")),
      fetchAllPages(supabase
        .from("users")
        .select("id,name,email,auth_user_id")
        .eq("tenant_id", tenantId)
        .not("auth_user_id", "is", null)
        .order("name", { ascending: true })),
    ]);

    const organizationsByUser = new Map<string, Set<string>>();
    for (const membership of memberships) {
      const organizations = organizationsByUser.get(membership.user_id) ?? new Set<string>();
      organizations.add(membership.organization_id);
      organizationsByUser.set(membership.user_id, organizations);
    }

    // Include accounts attached to this school and authenticated accounts not
    // yet attached to any organization. Exclude accounts assigned elsewhere.
    return (profiles as UserRow[])
      .filter((profile) => {
        const organizations = organizationsByUser.get(profile.id);
        return !organizations?.size || organizations.has(organizationId);
      })
      .map(mapUser);
  },

  async setStaffMembershipStatus(membershipId: string, status: SchoolStaffMembershipStatus): Promise<boolean> {
    const { data, error } = await supabase.rpc("set_learning_staff_membership_status", {
      p_membership_id: membershipId,
      p_status: status,
    });
    if (error) throw error;
    return data === true;
  },

  async listStaff(organizationId: string) {
    const memberships = await fetchAllPages(supabase.from("organization_memberships").select("id,tenant_id,user_id,role_id,status").eq("organization_id", organizationId));
    if (!memberships.length) return [];
    const tenantId = memberships[0].tenant_id;
    const roles = await fetchAllPages(supabase.from("roles").select("id,name").eq("tenant_id", tenantId).ilike("name", "STAFF"));
    const roleIds = new Set((roles ?? []).map((role) => role.id));
    const staff = memberships.filter((item) => item.role_id && roleIds.has(item.role_id));
    if (!staff.length) return [];
    const ids = [...new Set(staff.map((item) => item.user_id))];
    const users = await fetchByIdBatches(ids, (batch) => fetchAllPages(supabase.from("users").select("id,name,email").eq("tenant_id", tenantId).in("id", batch)));
    const byId = new Map((users as UserRow[]).map((item) => [item.id, item]));
    const classMemberships = await fetchAllPages(supabase
      .from("learning_class_memberships")
      .select("user_id,class_group_id,status")
      .eq("organization_id", organizationId)
      .eq("membership_type", "teacher"));
    const activeTeacherMemberships = (classMemberships ?? []).filter((item) => item.status === "active");
    const classIds = [...new Set(activeTeacherMemberships.map((item) => item.class_group_id))];
    const classes = classIds.length
      ? await fetchByIdBatches(classIds, (batch) => fetchAllPages(supabase.from("learning_class_groups").select("id,name,code").eq("organization_id", organizationId).in("id", batch)))
      : [];
    const classById = new Map(classes.map((item) => [item.id, item]));
    const assignmentsByUser = new Map<string, string[]>();
    for (const membership of activeTeacherMemberships) {
      const classGroup = classById.get(membership.class_group_id);
      if (!classGroup) continue;
      const assignments = assignmentsByUser.get(membership.user_id) ?? [];
      assignments.push(classGroup.name || classGroup.code);
      assignmentsByUser.set(membership.user_id, assignments);
    }
    return staff.map((item) => ({
      membershipId: item.id,
      userId: item.user_id,
      name: byId.get(item.user_id)?.name ?? "Unnamed user",
      email: byId.get(item.user_id)?.email ?? "",
      status: item.status,
      teachingAssignments: [...new Set(assignmentsByUser.get(item.user_id) ?? [])].sort((a, b) => a.localeCompare(b)),
    }));
  },
};
