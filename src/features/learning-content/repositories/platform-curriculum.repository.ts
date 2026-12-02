import type { Json } from "@/core/database/database.types";
import { supabase } from "@/core/infrastructure/supabase/client";
import type { LearningPackImportLesson } from "./learning-pack-import.repository";

export const platformCurriculumRepository = {
  async isAdministrator(): Promise<boolean> {
    const { data, error } = await supabase.rpc("is_learning_platform_curriculum_admin", {});
    if (error) throw error;
    return data === true;
  },

  async importChunk(input: {
    curriculumId: string;
    subjectId: string;
    lessons: LearningPackImportLesson[];
  }): Promise<{ lessons: number; questions: number; status: "draft" }> {
    if (!input.curriculumId || !input.subjectId || !input.lessons.length) {
      throw new Error("Choose a curriculum, subject and at least one validated lesson.");
    }
    const { data, error } = await supabase.rpc("import_global_learning_pack_chunk", {
      p_curriculum_id: input.curriculumId,
      p_subject_id: input.subjectId,
      p_lessons: input.lessons as unknown as Json,
    });
    if (error) throw error;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("The central import did not return a valid acknowledgement.");
    }
    const result = data as { lessons?: unknown; questions?: unknown; status?: unknown };
    if (typeof result.lessons !== "number" || typeof result.questions !== "number" || result.status !== "draft") {
      throw new Error("The central import acknowledgement was incomplete.");
    }
    return { lessons: result.lessons, questions: result.questions, status: "draft" };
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
