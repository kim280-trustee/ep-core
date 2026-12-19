import { supabase } from "@/core/infrastructure/supabase/client";
import type {
  LearningAttendanceRegister,
  LearningAttendanceStatus,
  SaveLearningAttendanceInput,
} from "../types/learning-attendance.types";

const ATTENDANCE_PAGE_SIZE = 1000;

async function fetchAllPages<T>(query: {
  range: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>;
}): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += ATTENDANCE_PAGE_SIZE) {
    const { data, error } = await query.range(offset, offset + ATTENDANCE_PAGE_SIZE - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < ATTENDANCE_PAGE_SIZE) return rows;
  }
}

const ATTENDANCE_ID_BATCH_SIZE = 200;

async function fetchByIdBatches<T>(
  ids: string[],
  fetchBatch: (batch: string[]) => Promise<T[]>,
): Promise<T[]> {
  const uniqueIds = [...new Set(ids)].filter(Boolean);
  const rows: T[] = [];
  for (let offset = 0; offset < uniqueIds.length; offset += ATTENDANCE_ID_BATCH_SIZE) {
    rows.push(...await fetchBatch(uniqueIds.slice(offset, offset + ATTENDANCE_ID_BATCH_SIZE)));
  }
  return rows;
}

export const learningAttendanceRepository = {
  async getHistory(organizationId: string, classGroupId: string, startDate: string, endDate: string): Promise<import("../types/learning-attendance.types").LearningAttendanceHistoryRow[]> {
    if (startDate > endDate) throw new Error("Start date must be on or before end date.");
    const sessions = await fetchAllPages(supabase
      .from("learning_attendance_sessions")
      .select("id,attendance_date")
      .eq("organization_id", organizationId)
      .eq("class_group_id", classGroupId)
      .gte("attendance_date", startDate)
      .lte("attendance_date", endDate)
      .order("attendance_date", { ascending: false }));
    const counts = new Map<string, { present: number; absent: number; late: number; excused: number; marked: number }>();
    for (const session of sessions ?? []) counts.set(session.attendance_date, { present: 0, absent: 0, late: 0, excused: 0, marked: 0 });
    const sessionIds = (sessions ?? []).map((session) => session.id);
    if (sessionIds.length) {
      const records = await fetchByIdBatches(sessionIds, (batch) => fetchAllPages(supabase
        .from("learning_attendance_records")
        .select("attendance_session_id,attendance_status")
        .eq("organization_id", organizationId)
        .in("attendance_session_id", batch)));
      const dateBySessionId = new Map((sessions ?? []).map((session) => [session.id, session.attendance_date]));
      for (const record of records ?? []) {
        const date = dateBySessionId.get(record.attendance_session_id);
        const row = date ? counts.get(date) : undefined;
        if (!row) continue;
        if (record.attendance_status === "present" || record.attendance_status === "absent" || record.attendance_status === "late" || record.attendance_status === "excused") {
          row[record.attendance_status] += 1;
          row.marked += 1;
        }
      }
    }
    return [...counts.entries()].map(([date, row]) => ({ date, ...row }));
  },
  async getSchoolWideHistory(organizationId: string, startDate: string, endDate: string): Promise<import("../types/learning-attendance.types").SchoolAttendanceReportRow[]> {
    if (startDate > endDate) throw new Error("Start date must be on or before end date.");
    const rpcClient = supabase as unknown as {
      rpc: (name: string, args: Record<string, unknown>) => {
        range: (from: number, to: number) => PromiseLike<{
          data: unknown[] | null;
          error: { message: string } | null;
        }>;
      };
    };
    const data = await fetchAllPages(rpcClient.rpc("get_learning_school_attendance_report", {
      p_organization_id: organizationId,
      p_start_date: startDate,
      p_end_date: endDate,
    }));
    return data.map((value) => {
      const row = value as Record<string, unknown>;
      return {
        classGroupId: String(row.class_group_id ?? ""),
        className: String(row.class_name ?? "Class"),
        classCode: String(row.class_code ?? ""),
        attendanceDate: String(row.attendance_date ?? ""),
        presentCount: Number(row.present_count ?? 0),
        absentCount: Number(row.absent_count ?? 0),
        lateCount: Number(row.late_count ?? 0),
        excusedCount: Number(row.excused_count ?? 0),
        markedCount: Number(row.marked_count ?? 0),
      };
    });
  },

  async getRegister(organizationId: string, classGroupId: string, attendanceDate: string): Promise<LearningAttendanceRegister> {
    const { data: session, error: sessionError } = await supabase
      .from("learning_attendance_sessions")
      .select("id,status")
      .eq("organization_id", organizationId)
      .eq("class_group_id", classGroupId)
      .eq("attendance_date", attendanceDate)
      .maybeSingle();
    if (sessionError) throw sessionError;

    const statusByStudentId: Record<string, LearningAttendanceStatus> = {};
    const noteByStudentId: Record<string, string> = {};
    if (session?.id) {
      const records = await fetchAllPages(supabase
        .from("learning_attendance_records")
        .select("student_user_id,attendance_status,note")
        .eq("organization_id", organizationId)
        .eq("attendance_session_id", session.id));
      for (const record of records) {
        statusByStudentId[record.student_user_id] = record.attendance_status as LearningAttendanceStatus;
        noteByStudentId[record.student_user_id] = record.note ?? "";
      }
    }
    return { sessionId: session?.id ?? null, sessionStatus: session?.status === "submitted" ? "submitted" : session?.id ? "open" : null, date: attendanceDate, statusByStudentId, noteByStudentId };
  },

  async submitRegister(sessionId: string): Promise<string> {
    const rpcClient = supabase as unknown as {
      rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
    };
    const { data, error } = await rpcClient.rpc("submit_learning_attendance_register", {
      p_session_id: sessionId,
    });
    if (error) throw new Error(error.message);
    if (typeof data !== "string" || !data) {
      throw new Error("The attendance register was not confirmed as submitted.");
    }
    return data;
  },

  async saveRegister(input: SaveLearningAttendanceInput): Promise<void> {
    const { data: existingSession, error: existingSessionError } = await supabase
      .from("learning_attendance_sessions")
      .select("id,status")
      .eq("organization_id", input.organizationId)
      .eq("class_group_id", input.classGroupId)
      .eq("attendance_date", input.attendanceDate)
      .maybeSingle();
    if (existingSessionError) throw existingSessionError;
    if (existingSession?.status === "submitted") {
      throw new Error("Submitted attendance registers cannot be changed.");
    }

    const now = new Date().toISOString();
    const { data: session, error: sessionError } = await supabase
      .from("learning_attendance_sessions")
      .upsert({
        tenant_id: input.tenantId,
        organization_id: input.organizationId,
        class_group_id: input.classGroupId,
        attendance_date: input.attendanceDate,
        taken_by: input.takenBy,
        status: "open",
        updated_at: now,
      }, { onConflict: "class_group_id,attendance_date" })
      .select("id")
      .single();
    if (sessionError) throw sessionError;

    const recordsToSave = input.records
      .filter((record) => record.status !== "unmarked")
      .map((record) => ({
        tenant_id: input.tenantId,
        organization_id: input.organizationId,
        attendance_session_id: session.id,
        student_user_id: record.studentUserId,
        attendance_status: record.status,
        note: record.note.trim() || null,
        marked_by: input.takenBy,
        marked_at: now,
        updated_at: now,
      }));
    const recordsToClear = input.records
      .filter((record) => record.status === "unmarked")
      .map((record) => record.studentUserId);

    // Submit records in bounded bulk requests instead of one network round-trip
    // per student. Keep batches small enough for large class registers.
    for (let offset = 0; offset < recordsToSave.length; offset += ATTENDANCE_ID_BATCH_SIZE) {
      const batch = recordsToSave.slice(offset, offset + ATTENDANCE_ID_BATCH_SIZE);
      const { error } = await supabase
        .from("learning_attendance_records")
        .upsert(batch, { onConflict: "attendance_session_id,student_user_id" });
      if (error) throw error;
    }

    for (let offset = 0; offset < recordsToClear.length; offset += ATTENDANCE_ID_BATCH_SIZE) {
      const batch = recordsToClear.slice(offset, offset + ATTENDANCE_ID_BATCH_SIZE);
      const { error } = await supabase
        .from("learning_attendance_records")
        .delete()
        .eq("organization_id", input.organizationId)
        .eq("attendance_session_id", session.id)
        .in("student_user_id", batch);
      if (error) throw error;
    }
  },
};
