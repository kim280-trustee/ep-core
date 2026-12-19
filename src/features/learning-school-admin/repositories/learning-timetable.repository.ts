import type { Database } from "@/core/database/database.types";
import { supabase } from "@/core/infrastructure/supabase/client";
import type { CreateLearningTimetableEntry, LearningTimetableEntry } from "../types/learning-timetable.types";

const TIMETABLE_PAGE_SIZE = 1000;

async function fetchAllPages<T>(query: {
  range: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>;
}): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += TIMETABLE_PAGE_SIZE) {
    const { data, error } = await query.range(offset, offset + TIMETABLE_PAGE_SIZE - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < TIMETABLE_PAGE_SIZE) return rows;
  }
}

type Row = Database["public"]["Tables"]["learning_timetable_entries"]["Row"];

function mapRow(row: Row): LearningTimetableEntry {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    organizationId: row.organization_id,
    classGroupId: row.class_group_id,
    subjectId: row.subject_id,
    teacherUserId: row.teacher_user_id,
    dayOfWeek: row.day_of_week,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    room: row.room,
    notes: row.notes,
    status: row.status as LearningTimetableEntry["status"],
    createdBy: row.created_by,
  };
}

export const learningTimetableRepository = {
  async list(organizationId: string): Promise<LearningTimetableEntry[]> {
    const data = await fetchAllPages(supabase
      .from("learning_timetable_entries")
      .select("*")
      .eq("organization_id", organizationId)
      .order("day_of_week", { ascending: true })
      .order("starts_at", { ascending: true }));
    return data.map(mapRow);
  },

  async listForCurrentTeacher(): Promise<LearningTimetableEntry[]> {
    const rpcClient = supabase as unknown as {
      rpc: (name: string, args: Record<string, never>) => Promise<{ data: Row[] | null; error: { message: string } | null }>;
    };
    const { data, error } = await rpcClient.rpc("list_learning_teacher_timetable", {});
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapRow);
  },

  async create(values: CreateLearningTimetableEntry): Promise<LearningTimetableEntry> {
    const { data, error } = await supabase
      .from("learning_timetable_entries")
      .insert({
        tenant_id: values.tenantId,
        organization_id: values.organizationId,
        class_group_id: values.classGroupId,
        subject_id: values.subjectId,
        teacher_user_id: values.teacherUserId,
        day_of_week: values.dayOfWeek,
        starts_at: values.startsAt,
        ends_at: values.endsAt,
        room: values.room,
        notes: values.notes,
        created_by: values.createdBy,
      })
      .select("*")
      .single();
    if (error) throw error;
    return mapRow(data);
  },

  async setStatus(id: string, status: LearningTimetableEntry["status"]): Promise<void> {
    const { error } = await supabase
      .from("learning_timetable_entries")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw error;
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase
      .from("learning_timetable_entries")
      .delete()
      .eq("id", id);
    if (error) throw error;
  },
};
