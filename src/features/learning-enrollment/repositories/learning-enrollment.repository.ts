import type { Database } from "@/core/database/database.types";
import { supabase } from "@/core/infrastructure/supabase/client";
import type { LearningClassMembership, LearningClassMembershipInput } from "../types/learning-enrollment.types";

const ENROLLMENT_PAGE_SIZE = 1000;
const ENROLLMENT_ID_BATCH_SIZE = 200;

async function fetchAllPages<T>(query: {
  range: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>;
}): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += ENROLLMENT_PAGE_SIZE) {
    const { data, error } = await query.range(offset, offset + ENROLLMENT_PAGE_SIZE - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < ENROLLMENT_PAGE_SIZE) return rows;
  }
}

type Row = Database["public"]["Tables"]["learning_class_memberships"]["Row"];

const map = (r: Row): LearningClassMembership => ({
  id:r.id, tenantId:r.tenant_id, organizationId:r.organization_id, classGroupId:r.class_group_id,
  userId:r.user_id, membershipType:r.membership_type as LearningClassMembership["membershipType"],
  status:r.status as LearningClassMembership["status"], joinedAt:r.joined_at, createdAt:r.created_at, updatedAt:r.updated_at,
});

async function listActiveMemberships(userId: string) {
  return fetchAllPages(supabase.from("learning_class_memberships").select("*").eq("user_id", userId).eq("status", "active").order("created_at"));
}

export const learningEnrollmentRepository = {
  async listClassMembers(classGroupId: string, includeInactive = false) {
    let query = supabase.from("learning_class_memberships").select("*").eq("class_group_id", classGroupId);
    if (!includeInactive) query = query.eq("status", "active");
    const data = await fetchAllPages(query.order("membership_type").order("created_at"));
    return data.map(map);
  },

  async listClassMembersByClassGroupIds(classGroupIds: string[], includeInactive = false) {
    const uniqueIds = [...new Set(classGroupIds.filter(Boolean))];
    const rows: Row[] = [];
    for (let offset = 0; offset < uniqueIds.length; offset += ENROLLMENT_ID_BATCH_SIZE) {
      const batch = uniqueIds.slice(offset, offset + ENROLLMENT_ID_BATCH_SIZE);
      let query = supabase.from("learning_class_memberships").select("*").in("class_group_id", batch);
      if (!includeInactive) query = query.eq("status", "active");
      const data = await fetchAllPages(query.order("membership_type").order("created_at"));
      rows.push(...data);
    }
    return rows.map(map);
  },
  async listUserClasses(userId: string) {
    let rows = await listActiveMemberships(userId);
    if (!rows.length) {
      const { data: profile, error: profileError } = await supabase.from("users").select("id").eq("auth_user_id", userId).maybeSingle();
      if (profileError) throw profileError;
      if (profile?.id && profile.id !== userId) rows = await listActiveMemberships(profile.id);
    }
    return rows.map(map);
  },
  async addMember(input: LearningClassMembershipInput) {
    const { data, error } = await supabase.from("learning_class_memberships").upsert({
      tenant_id:input.tenantId, organization_id:input.organizationId, class_group_id:input.classGroupId,
      user_id:input.userId, membership_type:input.membershipType, status:input.status ?? "active", joined_at:input.joinedAt ?? new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "class_group_id,user_id,membership_type" }).select("*").single();
    if (error) throw error; return map(data);
  },
  async updateMember(id: string, data: Partial<LearningClassMembershipInput>) {
    const { data:row, error } = await supabase.from("learning_class_memberships").update({
      status:data.status, joined_at:data.joinedAt,
    }).eq("id",id).select("*").single();
    if (error) throw error; return map(row);
  },
  async removeMember(id: string) {
    const { error } = await supabase.from("learning_class_memberships").update({status:"inactive"}).eq("id",id);
    if (error) throw error;
  },
  async listPendingStudentInvitations(organizationId: string) {
    const { data, error } = await supabase
      .from("learning_student_invitations")
      .select("id,student_email,student_name,class_group_id,invited_at,expires_at,email_sent_at")
      .eq("organization_id", organizationId)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString())
      .order("invited_at", { ascending: false });
    if (error) throw error;
    return data ?? [];
  },
  async inviteStudent(input: { organizationId?: string; classGroupId?: string; studentEmail?: string; studentName?: string; invitationId?: string }) {
    const { data, error } = await supabase.functions.invoke("invite-student", { body: input });
    if (error) {
      const context = (error as Error & { context?: unknown }).context;
      let payload: { error?: string; invitationId?: string } = {};
      if (context instanceof Response) {
        try {
          payload = await context.clone().json() as typeof payload;
        } catch {
          // Fall back to the Supabase Functions error when no JSON body exists.
        }
      }
      const failure = new Error(payload.error || error.message || "Student invitation failed") as Error & { invitationId?: string };
      if (payload.invitationId) failure.invitationId = payload.invitationId;
      throw failure;
    }
    if (data?.error) {
      const failure = new Error(String(data.error)) as Error & { invitationId?: string };
      if (typeof data.invitationId === "string") failure.invitationId = data.invitationId;
      throw failure;
    }
    return data as { invitationId: string; sent: boolean; retryable?: boolean };
  },
  async acceptStudentInvitation(invitationId: string) {
    const { data, error } = await supabase.rpc("accept_learning_student_invitation", { p_invitation_id: invitationId });
    if (error) throw error;
    if (typeof data !== "string" || !data) throw new Error("This invitation has expired or is no longer active. Ask the school to send a new invitation.");
    return data;
  },
};