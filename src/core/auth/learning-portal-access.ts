import { supabase } from "@/core/infrastructure/supabase/client";

export type LearningAudience = "student" | "teacher" | "parent";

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
