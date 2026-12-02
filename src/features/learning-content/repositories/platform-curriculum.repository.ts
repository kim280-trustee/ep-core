import type { Json } from "@/core/database/database.types";
import { supabase } from "@/core/infrastructure/supabase/client";
import type { LearningPackImportLesson } from "./learning-pack-import.repository";

export const platformCurriculumRepository = {
  async listGlobalQuestionsForReview(input: {
    page: number;
    pageSize: number;
    status: "pending" | "all" | "draft" | "review" | "published" | "retired";
  }) {
    const page = Math.max(0, Math.floor(input.page));
    const pageSize = Math.min(100, Math.max(1, Math.floor(input.pageSize)));
    let countQuery = supabase
      .from("learning_questions")
      .select("id", { count: "exact", head: true })
      .is("organization_id", null);
    let pageQuery = supabase
      .from("learning_questions")
      .select("id,code,status")
      .is("organization_id", null);

    if (input.status === "pending") {
      countQuery = countQuery.in("status", ["draft", "review"]);
      pageQuery = pageQuery.in("status", ["draft", "review"]);
    } else if (input.status !== "all") {
      countQuery = countQuery.eq("status", input.status);
      pageQuery = pageQuery.eq("status", input.status);
    }

    const [{ count, error: countError }, { data: questions, error: questionError }] = await Promise.all([
      countQuery,
      pageQuery.order("code").range(page * pageSize, (page + 1) * pageSize - 1),
    ]);
    if (countError) throw countError;
    if (questionError) throw questionError;

    const rows = questions ?? [];
    if (!rows.length) return { items: [], total: count ?? 0, page, pageSize };

    const { data: versions, error: versionError } = await supabase
      .from("learning_question_versions")
      .select("id,question_id,version_no,prompt,published_at")
      .in("question_id", rows.map((question) => question.id))
      .order("version_no", { ascending: false });
    if (versionError) throw versionError;

    const latest = new Map<string, NonNullable<typeof versions>[number]>();
    for (const version of versions ?? []) {
      if (!latest.has(version.question_id)) latest.set(version.question_id, version);
    }
    return {
      items: rows.map((question) => ({
        ...question,
        latestVersion: latest.get(question.id) ?? null,
      })),
      total: count ?? 0,
      page,
      pageSize,
    };
  },

  async isAdministrator(): Promise<boolean> {
    const { data, error } = await supabase.rpc("is_learning_platform_curriculum_admin", {});
    if (error) throw error;
    return data === true;
  },

  async importChunk(input: {
    curriculumId: string;
    subjectId: string;
    importKey: string;
    lessons: LearningPackImportLesson[];
  }): Promise<{ lessons: number; questions: number; status: "draft"; resumed: boolean }> {
    if (!input.curriculumId || !input.subjectId || !input.importKey.trim() || !input.lessons.length) {
      throw new Error("Choose a curriculum, subject and at least one validated lesson.");
    }
    const { data, error } = await supabase.rpc("import_global_learning_pack_chunk", {
      p_curriculum_id: input.curriculumId,
      p_subject_id: input.subjectId,
      p_import_key: input.importKey,
      p_lessons: input.lessons as unknown as Json,
    });
    if (error) throw error;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("The central import did not return a valid acknowledgement.");
    }
    const result = data as { lessons?: unknown; questions?: unknown; status?: unknown; resumed?: unknown };
    if (typeof result.lessons !== "number" || typeof result.questions !== "number" || result.status !== "draft" || typeof result.resumed !== "boolean") {
      throw new Error("The central import acknowledgement was incomplete.");
    }
    return { lessons: result.lessons, questions: result.questions, status: "draft", resumed: result.resumed };
  },

  async transitionContent(contentItemId: string, status: "draft" | "review" | "published" | "retired") {
    const { data, error } = await supabase.rpc("transition_global_learning_content_status", {
      p_content_item_id: contentItemId,
      p_status: status,
    });
    if (error) throw error;
    return data;
  },

  async transitionQuestion(questionId: string, status: "draft" | "review" | "published" | "retired") {
    const { data, error } = await supabase.rpc("transition_global_learning_question_status", {
      p_question_id: questionId,
      p_status: status,
    });
    if (error) throw error;
    return data;
  },
};
