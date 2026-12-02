import { supabase } from "@/core/infrastructure/supabase/client";

export type LearningAudience = "student" | "teacher" | "parent" | "school-admin";

export async function hasLearningAccess(
  userId: string,
  role: LearningAudience,
): Promise<boolean> {
  if (role === "student" || role === "teacher") {
    const { data, error } = await supabase
      .from("learning_class_memberships")
      .select("id")
      .eq("user_id", userId)
      .eq("membership_type", role)
      .eq("status", "active")
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return Boolean(data);
  }

  if (role === "parent") {
    const { data, error } = await supabase
      .from("learning_parent_student_links")
      .select("id")
      .eq("parent_user_id", userId)
      .eq("status", "active")
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return Boolean(data);
  }

  const { data: memberships, error: membershipError } = await supabase
    .from("organization_memberships")
    .select("organization_id")
    .eq("user_id", userId)
    .eq("status", "active");

  if (membershipError) throw membershipError;
  const organizationIds = [...new Set((memberships ?? []).map((item) => item.organization_id))];
  if (organizationIds.length === 0) return false;

  const permissionClient = supabase as unknown as {
    rpc: (name: string, args: Record<string, unknown>) => Promise<{
      data: unknown;
      error: { message: string } | null;
    }>;
  };

  const results = await Promise.all(
    organizationIds.map((organizationId) =>
      permissionClient.rpc("learning_can_manage_academic_records", {
        target_organization_id: organizationId,
      }),
    ),
  );

  const failed = results.find((result) => result.error);
  if (failed?.error) throw new Error(failed.error.message);
  return results.some((result) => result.data === true);
}
