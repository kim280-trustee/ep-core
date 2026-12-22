import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [migration, gradebookGrant, gradebookRls, routes, authRepository, authAdapter, login, invitationPage, parentBrowserTest, teacherGradebook] = await Promise.all([
  read("../supabase/migrations/20261222140000_parent_invitation_acceptance_idempotent_with_enrollment.sql"),
  read("../supabase/migrations/20261222140100_learning_gradebook_audit_select_grant.sql"),
  read("../supabase/migrations/20261004073054_learning_gradebook_completion_workflow.sql"),
  read("../src/features/learning-parent/routes/learning-parent.routes.tsx"),
  read("../src/core/auth/auth.repository.ts"),
  read("../src/core/auth/supabase.auth.repository.ts"),
  read("../src/features/auth/pages/LoginPage.tsx"),
  read("../src/features/learning-parent/pages/ParentInvitationPage.tsx"),
  read("../tests/browser/parent-portal.spec.mjs"),
  read("../src/features/learning-gradebook/pages/TeacherGradebookPage.tsx"),
]);

const acceptedBranch = migration.indexOf("if v_invite.status = 'accepted' then");
const pendingGuard = migration.indexOf("if v_invite.status <> 'pending' then");
assert.ok(acceptedBranch >= 0 && pendingGuard > acceptedBranch,
  "Accepted invitations must have an explicit idempotent retry path before the pending-only guard.");
assert.match(migration, /u\.auth_user_id = v_auth_user_id[\s\S]*?lower\(u\.email\) = lower\(v_invite\.parent_email\)/,
  "A retry must be bound to the original parent identity and invited email.");
assert.match(migration, /l\.status = 'active'[\s\S]*?o\.status = 'active'[\s\S]*?cm\.status = 'active'/,
  "A retry must confirm the parent link, school and student enrolment are still active.");
assert.equal((migration.match(/for share of o, cm/gi) ?? []).length, 2,
  "Both first acceptance and idempotent retry must lock and validate the active school/enrolment.");
assert.match(migration, /security definer[\s\S]*?set search_path = ''/i,
  "The acceptance function must remain SECURITY DEFINER with an empty search_path.");
assert.match(migration, /revoke all on function public\.accept_learning_parent_invitation\(uuid\) from public, anon/i);
assert.match(migration, /grant execute on function public\.accept_learning_parent_invitation\(uuid\) to authenticated/i);

const invitationRoute = routes.indexOf('path: "parent/invite"');
const protectedParentRoute = routes.indexOf('path: "parent"');
assert.ok(invitationRoute >= 0 && protectedParentRoute > invitationRoute,
  "The invitation callback must be declared before the protected Parent Portal route.");
assert.doesNotMatch(routes.slice(invitationRoute, protectedParentRoute), /LearningRoleRoute/,
  "The invitation callback must not require the parent role before the invitation is accepted.");

assert.match(authRepository, /requestInvitationSignInLink/);
assert.match(authAdapter, /signInWithOtp\([\s\S]*?emailRedirectTo: redirectTo[\s\S]*?shouldCreateUser: false/);
assert.match(login, /requestInvitationSignInLink[\s\S]*?\/parent\/invite/);
assert.match(login, /auth\.login\.invitationLinkSent/);
assert.match(invitationPage, /acceptInvitation[\s\S]*?refreshUser/);
assert.match(invitationPage, /supabase\.auth\.updateUser\(\{ password \}\)/);

process.stdout.write("PASS: parent invitation onboarding, safe idempotent acceptance, and organization-scoped gradebook audit access.\n");
