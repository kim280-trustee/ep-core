import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  "supabase/migrations/20261222150000_gradebook_integrity_hardening.sql",
  "utf8",
);
const gradebookRepository = readFileSync("src/features/learning-gradebook/repositories/learning-gradebook.repository.ts", "utf8");
const gradebookService = readFileSync("src/features/learning-gradebook/services/learning-gradebook.service.ts", "utf8");
const calc = migration.slice(
  migration.indexOf("create or replace function public.calculate_learning_term_grade"),
  migration.indexOf("revoke all on function public.calculate_learning_term_grade"),
);
const finalize = migration.slice(
  migration.indexOf("create or replace function public.finalize_learning_term_grade"),
  migration.indexOf("revoke all on function public.finalize_learning_term_grade"),
);
const manualUpdate = migration.slice(
  migration.indexOf("create or replace function public.update_learning_manual_gradebook_entry"),
  migration.indexOf("create or replace function public.delete_learning_manual_gradebook_entry"),
);
const inclusion = migration.slice(
  migration.indexOf("create or replace function public.set_learning_gradebook_entry_included"),
  migration.lastIndexOf("commit;"),
);
const manualDelete = migration.slice(
  migration.indexOf("create or replace function public.delete_learning_manual_gradebook_entry"),
  migration.indexOf("revoke all on function public.update_learning_manual_gradebook_entry"),
);

assert.ok(migration.includes("pg_advisory_xact_lock"), "gradebook scope must use transaction-scoped advisory locks");
assert.ok(migration.includes("before insert or update or delete on public.learning_gradebook_entries"), "all gradebook entry mutations must acquire the shared lock");
assert.ok(migration.includes("learning_gradebook_entry_assessment_result_fk"), "assessment-result retention FK must exist");
assert.ok(migration.includes("on delete restrict") && migration.includes("on update restrict"), "assessment-result FK must restrict deletion and key updates");
assert.ok(migration.includes("v_orphan_count > 0"), "migration must fail safely when existing orphan references are found");
assert.ok(migration.includes("Assessment-result provenance is immutable"), "gradebook assessment-result provenance must be immutable");
assert.ok(migration.includes("Assessment-result identity is immutable"), "assessment-result source identity must be immutable");
assert.ok(migration.includes("destination term grade is finalized"), "gradebook rows must not be moved into finalized scopes");
assert.ok(migration.includes("create trigger learning_guard_finalized_gradebook_entry_mutation"), "finalized-entry mutation guard must be attached to the gradebook table");
assert.ok(migration.includes("before insert or update or delete on public.learning_gradebook_entries"), "the guard must cover insert, update and delete operations");
assert.ok(migration.includes("drop trigger if exists learning_guard_finalized_gradebook_entry_update"), "the older update-only trigger must be replaced to avoid leaving insert/delete unguarded");

assert.ok(calc.includes("v_override_score") && calc.includes("v_override_grade"), "recalculation must preserve manual overrides");
assert.ok(calc.includes("'appliedScore', v_applied_score"), "calculation snapshot must distinguish calculated and applied scores");
assert.ok(calc.includes("'gradeScaleId', v_grade_scale_id"), "calculation snapshot must identify the grade scale");
assert.ok(calc.includes("'gradeScaleRules', v_grade_scale_rules"), "calculation snapshot must include the grade-scale rule set");
assert.ok(calc.includes("'includedInGrade', e.included_in_grade"), "snapshot must include excluded rows as well as included rows");

assert.ok(finalize.includes("learning_lock_gradebook_scope"), "finalization must share the gradebook advisory lock");
assert.ok(finalize.includes("v_grade.calculation->'allEntries' is distinct from v_current_entries"), "finalization must reject stale gradebook snapshots");
assert.ok(finalize.includes("v_grade.calculation->'gradeScaleRules' is distinct from v_current_grade_scale_rules"), "finalization must reject changed grade-scale rules");
assert.ok(finalize.includes("Student is no longer an active member"), "finalization must revalidate active class membership");
assert.ok(finalize.includes("learning_term_grade_history"), "finalization must preserve the immutable history snapshot");
assert.ok(finalize.includes("learning_gradebook_audit_log"), "finalization must retain its audit record");

assert.ok(manualUpdate.includes("A reason is required when editing a manual grade"), "manual edits must require a reason");
assert.ok(manualUpdate.includes("btrim(p_reason)"), "manual edit audit reason must be normalized and logged");
assert.ok(manualDelete.includes("A reason is required when deleting a manual grade"), "manual deletes must require a reason");
assert.ok(manualDelete.includes("btrim(p_reason)"), "manual delete audit reason must be normalized and logged");
assert.ok(manualUpdate.includes("v_entry.notes->>'source' = 'content_response'"), "manual edit RPC must preserve protection for response-derived grades");
assert.ok(manualDelete.includes("v_entry.notes->>'source' = 'content_response'"), "manual delete RPC must preserve protection for response-derived grades");
assert.ok(inclusion.includes("learning_lock_gradebook_scope"), "inclusion changes must share the gradebook lock");
assert.ok(inclusion.indexOf("learning_lock_gradebook_scope") < inclusion.indexOf("from public.learning_term_grades"), "inclusion changes must acquire the scope lock before locking the term grade");

assert.ok(migration.includes("grant execute on function public.calculate_learning_term_grade(uuid, uuid, uuid) to authenticated"), "calculation RPC must remain available to authenticated users");
assert.ok(migration.includes("grant execute on function public.finalize_learning_term_grade(uuid, uuid, uuid) to authenticated"), "finalization RPC must remain available to authenticated users");
assert.match(gradebookRepository, /reason:string/, "manual grade edits and deletes must require an audit reason in the repository API");
assert.match(gradebookService, /deleteManualEntry:\(entryId:string,reason:string\)/, "manual grade deletion must require an audit reason in the service API");

console.log("Gradebook integrity SQL contract passed: shared locking, override consistency, freshness, audit reasons and assessment-result retention.");
