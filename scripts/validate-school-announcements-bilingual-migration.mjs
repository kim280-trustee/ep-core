import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const read = (path) => readFile(resolve(process.cwd(), path), "utf8");
const [migration, repository, adminPage, parentPage, types] = await Promise.all([
  read("supabase/migrations/20261213090000_learning_school_announcement_bilingual_content.sql"),
  read("src/features/learning-school-announcements/repositories/learning-school-announcements.repository.ts"),
  read("src/features/learning-school-admin/pages/SchoolAnnouncementsPage.tsx"),
  read("src/features/learning-parent/pages/ParentAnnouncementsPage.tsx"),
  read("src/features/learning-school-announcements/types/learning-school-announcement.types.ts"),
]);

assert.match(migration, /^begin;/i, "The migration must run in a transaction.");
assert.match(migration, /add column if not exists title_th text/i, "Thai title storage must be added idempotently.");
assert.match(migration, /add column if not exists body_th text/i, "Thai body storage must be added idempotently.");
assert.match(migration, /title_th_length_check[\s\S]*between 1 and 120/i, "Thai titles must be constrained to 1-120 characters.");
assert.match(migration, /body_th_length_check[\s\S]*between 1 and 3000/i, "Thai bodies must be constrained to 1-3000 characters.");

const createStart = migration.indexOf("create or replace function public.create_learning_school_announcement_bilingual");
const listStart = migration.indexOf("create or replace function public.list_manageable_learning_school_announcements_bilingual");
const parentStart = migration.indexOf("create or replace function public.list_learning_parent_school_announcements_bilingual");
assert.ok(createStart >= 0 && listStart > createStart && parentStart > listStart, "All three bilingual announcement RPCs must be defined in order.");

const createFn = migration.slice(createStart, listStart);
const adminListFn = migration.slice(listStart, parentStart);
const parentListFn = migration.slice(parentStart, migration.indexOf("revoke all on function", parentStart));

for (const [name, fn] of [["create", createFn], ["admin list", adminListFn], ["parent list", parentListFn]]) {
  assert.match(fn, /security definer/i, `The ${name} RPC must enforce its own authorization boundary.`);
  assert.match(fn, /set search_path\s*=\s*''/i, `The ${name} RPC must use a hardened search_path.`);
  assert.match(fn, /auth\.uid\(\)/, `The ${name} RPC must resolve the authenticated session.`);
  assert.match(fn, /public\.users[\s\S]*auth_user_id/, `The ${name} RPC must resolve the application user profile.`);
}

assert.match(createFn, /p_title_en text[\s\S]*p_body_en text[\s\S]*p_title_th text default null[\s\S]*p_body_th text default null/i,
  "The create RPC must accept required English and optional Thai content.");
assert.match(createFn, /between 1 and 120/i, "The create RPC must validate announcement title lengths.");
assert.match(createFn, /between 1 and 3000/i, "The create RPC must validate announcement body lengths.");
assert.match(createFn, /\(v_title_th is null\) <> \(v_body_th is null\)/i,
  "The create RPC must require both Thai fields together or neither.");
assert.match(createFn, /upper\(trim\(r\.name\)\) in \('OWNER', 'MANAGER'\)/i,
  "Only school owners and managers may create announcements.");
assert.match(createFn, /learning_can_manage_academic_records\(p_organization_id\)/i,
  "Creating announcements must require academic-record management permission.");
assert.match(createFn, /o\.status = 'active'/i, "Announcements may only be created for active schools.");
assert.match(createFn, /cg\.organization_id = p_organization_id[\s\S]*cg\.status = 'active'/i,
  "Class-targeted announcements must use an active class in the selected school.");
assert.match(createFn, /'draft', v_user_id/i, "New announcements must be saved as drafts.");

assert.match(adminListFn, /upper\(trim\(r\.name\)\) in \('OWNER', 'MANAGER'\)/i,
  "Listing announcements in School Admin must be owner/manager restricted.");
assert.match(adminListFn, /learning_can_manage_academic_records\(p_organization_id\)/i,
  "Listing announcements in School Admin must require academic-record management permission.");
assert.match(adminListFn, /limit 200/i, "The School Admin announcement list must be bounded.");

assert.match(parentListFn, /a\.status = 'published'/i, "Parents must only receive published announcements.");
assert.match(parentListFn, /l\.parent_user_id = v_parent_user_id[\s\S]*l\.status = 'active'/i,
  "Parents must only receive announcements for actively linked students.");
assert.match(parentListFn, /cm\.membership_type = 'student'[\s\S]*cm\.status = 'active'/i,
  "Parent visibility must require an active student class membership.");
assert.match(parentListFn, /a\.class_group_id is null or a\.class_group_id = cm\.class_group_id/i,
  "Class-targeted announcements must only reach parents of students in that class.");
assert.match(parentListFn, /greatest\(1, least\(coalesce\(p_limit, 50\), 100\)\)/i,
  "The parent announcement list must enforce a safe result limit.");

for (const signature of [
  "public.create_learning_school_announcement_bilingual(uuid, uuid, text, text, text, text)",
  "public.list_manageable_learning_school_announcements_bilingual(uuid)",
  "public.list_learning_parent_school_announcements_bilingual(integer)",
]) {
  assert.ok(migration.includes(`revoke all on function ${signature} from public, anon;`),
    `The ${signature} RPC must be revoked from public and anonymous callers.`);
  assert.ok(migration.includes(`grant execute on function ${signature} to authenticated;`),
    `The ${signature} RPC must be granted to authenticated callers.`);
}

assert.match(repository, /list_manageable_learning_school_announcements_bilingual/);
assert.match(repository, /create_learning_school_announcement_bilingual/);
assert.match(repository, /list_learning_parent_school_announcements_bilingual/);
assert.match(repository, /p_title_en:\s*input\.title[\s\S]*p_body_en:\s*input\.body[\s\S]*p_title_th:\s*input\.titleTh[\s\S]*p_body_th:\s*input\.bodyTh/,
  "The repository must pass all four content fields using the SQL RPC parameter names.");
assert.match(types, /title_th\??:\s*string \| null/);
assert.match(types, /body_th\??:\s*string \| null/);
assert.match(adminPage, /Boolean\(titleTh\.trim\(\)\) !== Boolean\(bodyTh\.trim\(\)\)/,
  "The School Admin form must require Thai title and body together.");
assert.match(parentPage, /language === "th" && item\.title_th\?\.trim\(\)/,
  "The Parent Portal must prefer the Thai title when Thai is selected and available.");
assert.match(parentPage, /language === "th" && item\.body_th\?\.trim\(\)/,
  "The Parent Portal must prefer the Thai body when Thai is selected and available.");

process.stdout.write("PASS: bilingual announcement migration, authorization, parent visibility, RPC contract and language fallback.\\n");
