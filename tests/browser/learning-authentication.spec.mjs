import { expect, test } from "@playwright/test";

const accounts = {
  "student@example.test": { id: "11111111-1111-4111-8111-111111111111", profileId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", roles: ["student"] },
  "teacher@example.test": { id: "22222222-2222-4222-8222-222222222222", profileId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", roles: ["teacher"] },
  "parent@example.test": { id: "33333333-3333-4333-8333-333333333333", profileId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", roles: ["parent"] },
  "admin@example.test": { id: "44444444-4444-4444-8444-444444444444", profileId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", roles: ["school-admin"] },
  "teacher-parent@example.test": { id: "55555555-5555-4555-8555-555555555555", profileId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", roles: ["teacher", "parent"] },
  "student-teacher@example.test": { id: "10101010-1010-4010-8010-101010101010", profileId: "20202020-2020-4020-8020-202020202020", roles: ["student", "teacher"] },
  "admin-parent@example.test": { id: "66666666-6666-4666-8666-666666666666", profileId: "ffffffff-ffff-4fff-8fff-ffffffffffff", roles: ["school-admin", "parent"] },
  "unassigned@example.test": { id: "77777777-7777-4777-8777-777777777777", profileId: "abababab-abab-4bab-8bab-abababababab", roles: [] },
  "admin-unprivileged@example.test": { id: "88888888-8888-4888-8888-888888888888", profileId: "bcbcbcbc-bcbc-4cbc-8cbc-bcbcbcbcbcbc", roles: ["school-admin-candidate"] },
  "admin-rpc-error@example.test": { id: "99999999-9999-4999-8999-999999999999", profileId: "cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd", roles: ["school-admin-rpc-error"] },
};

const portalForRole = {
  student: "/learning",
  teacher: "/teacher",
  parent: "/parent",
  "school-admin": "/school-admin",
};

function jwt() {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp: Math.floor(Date.now() / 1000) + 3600, sub: "test" })}.signature`;
}

async function mockSupabase(page) {
  let activeAccount = null;
  await page.route("http://127.0.0.1:54321/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();

    const reply = (body, status = 200) => route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(body),
    });

    if (path === "/auth/v1/token" && method === "POST") {
      const payload = request.postDataJSON();
      activeAccount = accounts[String(payload.email).toLowerCase()] ?? null;
      if (!activeAccount) return reply({ message: "Invalid login credentials" }, 400);
      const user = { id: activeAccount.id, aud: "authenticated", role: "authenticated", email: payload.email, app_metadata: {}, user_metadata: activeAccount.user_metadata ?? {}, created_at: "2026-01-01T00:00:00Z" };
      return reply({ access_token: jwt(), token_type: "bearer", expires_in: 3600, refresh_token: "test-refresh-token", user });
    }

    if (path === "/auth/v1/logout" && method === "POST") {
      activeAccount = null;
      return route.fulfill({ status: 204, body: "" });
    }

    if (path === "/auth/v1/user") {
      if (!activeAccount) return reply({ message: "Auth session missing!" }, 401);
      if (method === "PATCH" || method === "PUT") {
        const payload = request.postDataJSON();
        activeAccount.user_metadata = { ...(activeAccount.user_metadata ?? {}), ...(payload.data ?? {}) };
      }
      return reply({ id: activeAccount.id, aud: "authenticated", role: "authenticated", email: Object.keys(accounts).find((email) => accounts[email] === activeAccount), app_metadata: {}, user_metadata: activeAccount.user_metadata ?? {}, created_at: "2026-01-01T00:00:00Z" });
    }

    if (path === "/rest/v1/rpc/get_learning_parent_language_preference") {
      return reply(activeAccount?.parentLanguage ?? "en");
    }
    if (path === "/rest/v1/rpc/set_learning_parent_language_preference") {
      if (!activeAccount) return reply({ message: "Auth session missing!" }, 401);
      activeAccount.parentLanguage = request.postDataJSON().p_language === "th" ? "th" : "en";
      return reply(activeAccount.parentLanguage);
    }

    if (path.startsWith("/rest/v1/rpc/")) {
      if (activeAccount?.roles.includes("school-admin-rpc-error")) {
        return reply({ message: "Permission check unavailable" }, 500);
      }
      return reply(activeAccount?.roles.includes("school-admin") === true);
    }

    if (path.startsWith("/rest/v1/")) {
      if (!activeAccount) return reply({ message: "JWT expired" }, 401);
      const table = path.split("/").pop();
      const roles = activeAccount.roles;
      const email = Object.keys(accounts).find((item) => accounts[item] === activeAccount);
      const profile = {
        id: activeAccount.profileId,
        auth_user_id: activeAccount.id,
        tenant_id: "99999999-9999-4999-8999-999999999999",
        name: email.split("@")[0],
        email,
        created_at: "2026-01-01T00:00:00Z",
      };
      let rows = [];
      if (table === "users") rows = [profile];
      if (table === "user_roles") rows = [{ role_id: "role-staff" }];
      if (table === "roles") rows = [{ name: "STAFF" }];
      if (table === "tenants") rows = [{ id: profile.tenant_id, name: "Test School" }];
      if (table === "learning_class_memberships") {
        const requestedRole = url.searchParams.get("membership_type")?.replace("eq.", "");
        rows = roles.filter((role) => (role === "student" || role === "teacher") && (!requestedRole || requestedRole === role))
          .map((role) => ({ id: `membership-${role}`, tenant_id: profile.tenant_id, organization_id: "organization-test", user_id: profile.id, membership_type: role, status: "active", class_group_id: "test-class", joined_at: "2026-01-01T00:00:00Z", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }));
      }
      if (table === "learning_class_groups") rows = [{ id: "test-class", organization_id: "organization-test", academic_year_id: "test-year", curriculum_id: null, grade_level_id: "grade-7", code: "TEST-CLASS", name: "Test Class", status: "active", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }];
      if (table === "learning_parent_student_links" && roles.includes("parent")) {
        rows = [{ id: "parent-link", parent_user_id: profile.id, status: "active" }];
      }
      if (table === "organization_memberships" && (roles.includes("school-admin") || roles.includes("school-admin-candidate") || roles.includes("school-admin-rpc-error"))) {
        rows = [{ organization_id: "organization-test", user_id: profile.id, status: "active" }];
      }
      const wantsObject = request.headers()["accept"]?.includes("application/vnd.pgrst.object");
      if (wantsObject) return reply(rows[0] ?? { message: "No rows found" }, rows.length ? 200 : 406);
      return reply(rows);
    }

    return reply({});
  });
}

async function signIn(page, email, startPath = "/login") {
  await page.goto(startPath);
  await expect(page).toHaveURL(/login$/);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill("test-password-not-a-real-credential");
  await page.getByRole("button", { name: "Sign In" }).click();
}

test.describe("Learning authentication browser acceptance", () => {
  test.beforeEach(async ({ page }) => {
    await mockSupabase(page);
  });

  for (const role of ["student", "teacher", "parent", "school-admin"]) {
    test(`routes a single-role ${role} account to its authorized portal and shows its workspace navigation`, async ({ page }) => {
      const accountEmail = role === "school-admin" ? "admin@example.test" : `${role}@example.test`;
      await signIn(page, accountEmail);
      await expect(page).toHaveURL(new RegExp(`${portalForRole[role]}$`));
      await expect(page.getByText("Access denied")).toHaveCount(0);
      const navNames = {
        student: "Student portal navigation",
        teacher: "Teacher portal navigation",
        parent: "Parent portal navigation",
        "school-admin": "School Admin portal navigation",
      };
      await expect(page.getByRole("navigation", { name: navNames[role] })).toBeVisible();
      await expect(page.getByRole("button", { name: "Logout" })).toBeVisible();
      await expect(page.getByLabel("Switch portal")).toHaveCount(0);
      await expect(page.getByText("No additional portals are currently linked to this account.")).toBeVisible();
    });
  }

  test("preserves an authorized teacher deep link after sign-in", async ({ page }) => {
    await signIn(page, "teacher@example.test", "/teacher/classes/test-class");
    await expect(page).toHaveURL(/\/teacher\/classes\/test-class$/);
  });

  test("does not send a parent to a requested teacher-only deep link", async ({ page }) => {
    await signIn(page, "parent@example.test", "/teacher/classes/test-class");
    await expect(page).toHaveURL(/\/parent$/);
    await expect(page.getByRole("heading", { name: "Access denied" })).toHaveCount(0);
  });

  test("offers both eligible portals to a teacher-parent account", async ({ page }) => {
    await signIn(page, "teacher-parent@example.test");
    await expect(page.getByRole("heading", { name: "Choose your portal" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Teacher Portal/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Parent Portal/ })).toBeVisible();
    await page.getByRole("button", { name: /Parent Portal/ }).click();
    await expect(page).toHaveURL(/\/parent$/);
  });

  test("lets a teacher-parent switch between both workspaces without signing out", async ({ page }) => {
    await signIn(page, "teacher-parent@example.test");
    await page.getByRole("button", { name: /Teacher Portal/ }).click();
    await expect(page).toHaveURL(/\/teacher$/);
    await expect(page.getByLabel("Switch portal")).toHaveValue("/teacher");
    await page.getByLabel("Switch portal").selectOption("/parent");
    await expect(page).toHaveURL(/\/parent$/);
    await expect(page.getByRole("navigation", { name: "Parent portal navigation" })).toBeVisible();
    await page.getByLabel("Switch portal").selectOption("/teacher");
    await expect(page).toHaveURL(/\/teacher$/);
    await expect(page.getByRole("navigation", { name: "Teacher portal navigation" })).toBeVisible();
  });

  test("lets a School Admin who is also a parent switch workspaces without signing out", async ({ page }) => {
    await signIn(page, "admin-parent@example.test");
    await page.getByRole("button", { name: /School Admin Portal/ }).click();
    await expect(page).toHaveURL(/\/school-admin$/);
    await expect(page.getByLabel("Switch portal")).toHaveValue("/school-admin");
    await page.getByLabel("Switch portal").selectOption("/parent");
    await expect(page).toHaveURL(/\/parent$/);
    await expect(page.getByRole("navigation", { name: "Parent portal navigation" })).toBeVisible();
    await page.getByLabel("Switch portal").selectOption("/school-admin");
    await expect(page).toHaveURL(/\/school-admin$/);
    await expect(page.getByRole("navigation", { name: "School Admin portal navigation" })).toBeVisible();
  });

  test("offers School Admin and Parent to a multi-role administrator and routes the chosen portal", async ({ page }) => {
    await signIn(page, "admin-parent@example.test");
    await expect(page.getByRole("heading", { name: "Choose your portal" })).toBeVisible();
    await expect(page.getByRole("button", { name: /School Admin Portal/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Parent Portal/ })).toBeVisible();
    await page.getByRole("button", { name: /School Admin Portal/ }).click();
    await expect(page).toHaveURL(/\/school-admin$/);
    await expect(page.getByRole("button", { name: "Logout" })).toBeVisible();
  });

  test("denies a student who manually opens the teacher portal", async ({ page }) => {
    await signIn(page, "student@example.test");
    await expect(page).toHaveURL(/\/learning$/);
    await page.goto("/teacher");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("denies a teacher who manually opens the parent portal", async ({ page }) => {
    await signIn(page, "teacher@example.test");
    await expect(page).toHaveURL(/\/teacher$/);
    await page.goto("/parent");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("denies a teacher who manually opens the School Admin portal", async ({ page }) => {
    await signIn(page, "teacher@example.test");
    await expect(page).toHaveURL(/\/teacher$/);
    await page.goto("/school-admin");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("denies a parent who manually opens the teacher portal", async ({ page }) => {
    await signIn(page, "parent@example.test");
    await expect(page).toHaveURL(/\/parent$/);
    await page.goto("/teacher");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("rejects valid credentials when the account has no active Learning portal access", async ({ page }) => {
    await signIn(page, "unassigned@example.test");
    await expect(page.getByRole("alert")).toContainText("not linked to an E&P Learning");
    await expect(page).toHaveURL(/login$/);
  });

  test("does not grant School Admin from organization membership without the required permission", async ({ page }) => {
    await signIn(page, "admin-unprivileged@example.test");
    await expect(page.getByRole("alert")).toContainText("not linked to an E&P Learning");
    await expect(page).toHaveURL(/login$/);
  });

  test("fails closed when the School Admin permission check errors", async ({ page }) => {
    await signIn(page, "admin-rpc-error@example.test");
    await expect(page.getByRole("alert")).toContainText("Permission check unavailable");
    await expect(page).toHaveURL(/login$/);
  });

  test("shows a credential error for an unknown account", async ({ page }) => {
    await signIn(page, "unknown@example.test");
    await expect(page.getByRole("alert")).toContainText("Invalid login credentials");
    await expect(page).toHaveURL(/login$/);
  });

  async function verifyIndependentLanguagePreferences(page, email, firstLabel, firstPath, secondLabel, secondPath) {
    const languageSelector = page.locator("select").filter({ has: page.locator('option[value="th"]') });
    const portalSelector = page.locator("select").filter({ has: page.locator(`option[value="${secondPath}"]`) });

    await signIn(page, email);
    await page.getByRole("button", { name: new RegExp(firstLabel) }).click();
    await expect(page).toHaveURL(new RegExp(`${firstPath}import { expect, test } from "@playwright/test";

const accounts = {
  "student@example.test": { id: "11111111-1111-4111-8111-111111111111", profileId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", roles: ["student"] },
  "teacher@example.test": { id: "22222222-2222-4222-8222-222222222222", profileId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", roles: ["teacher"] },
  "parent@example.test": { id: "33333333-3333-4333-8333-333333333333", profileId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", roles: ["parent"] },
  "admin@example.test": { id: "44444444-4444-4444-8444-444444444444", profileId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", roles: ["school-admin"] },
  "teacher-parent@example.test": { id: "55555555-5555-4555-8555-555555555555", profileId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", roles: ["teacher", "parent"] },
  "student-teacher@example.test": { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", profileId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", roles: ["student", "teacher"] },
  "admin-parent@example.test": { id: "66666666-6666-4666-8666-666666666666", profileId: "ffffffff-ffff-4fff-8fff-ffffffffffff", roles: ["school-admin", "parent"] },
  "unassigned@example.test": { id: "77777777-7777-4777-8777-777777777777", profileId: "abababab-abab-4bab-8bab-abababababab", roles: [] },
  "admin-unprivileged@example.test": { id: "88888888-8888-4888-8888-888888888888", profileId: "bcbcbcbc-bcbc-4cbc-8cbc-bcbcbcbcbcbc", roles: ["school-admin-candidate"] },
  "admin-rpc-error@example.test": { id: "99999999-9999-4999-8999-999999999999", profileId: "cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd", roles: ["school-admin-rpc-error"] },
};

const portalForRole = {
  student: "/learning",
  teacher: "/teacher",
  parent: "/parent",
  "school-admin": "/school-admin",
};

function jwt() {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp: Math.floor(Date.now() / 1000) + 3600, sub: "test" })}.signature`;
}

async function mockSupabase(page) {
  let activeAccount = null;
  await page.route("http://127.0.0.1:54321/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();

    const reply = (body, status = 200) => route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(body),
    });

    if (path === "/auth/v1/token" && method === "POST") {
      const payload = request.postDataJSON();
      activeAccount = accounts[String(payload.email).toLowerCase()] ?? null;
      if (!activeAccount) return reply({ message: "Invalid login credentials" }, 400);
      const user = { id: activeAccount.id, aud: "authenticated", role: "authenticated", email: payload.email, app_metadata: {}, user_metadata: activeAccount.user_metadata ?? {}, created_at: "2026-01-01T00:00:00Z" };
      return reply({ access_token: jwt(), token_type: "bearer", expires_in: 3600, refresh_token: "test-refresh-token", user });
    }

    if (path === "/auth/v1/logout" && method === "POST") {
      activeAccount = null;
      return route.fulfill({ status: 204, body: "" });
    }

    if (path === "/auth/v1/user") {
      if (!activeAccount) return reply({ message: "Auth session missing!" }, 401);
      if (method === "PATCH") {
        const payload = request.postDataJSON();
        activeAccount.user_metadata = { ...(activeAccount.user_metadata ?? {}), ...(payload.data ?? {}) };
      }
      return reply({ id: activeAccount.id, aud: "authenticated", role: "authenticated", email: Object.keys(accounts).find((email) => accounts[email] === activeAccount), app_metadata: {}, user_metadata: activeAccount.user_metadata ?? {}, created_at: "2026-01-01T00:00:00Z" });
    }

    if (path === "/rest/v1/rpc/get_learning_parent_language_preference") {
      return reply(activeAccount?.parentLanguage ?? "en");
    }
    if (path === "/rest/v1/rpc/set_learning_parent_language_preference") {
      if (!activeAccount) return reply({ message: "Auth session missing!" }, 401);
      activeAccount.parentLanguage = request.postDataJSON().p_language === "th" ? "th" : "en";
      return reply(activeAccount.parentLanguage);
    }

    if (path.startsWith("/rest/v1/rpc/")) {
      if (activeAccount?.roles.includes("school-admin-rpc-error")) {
        return reply({ message: "Permission check unavailable" }, 500);
      }
      return reply(activeAccount?.roles.includes("school-admin") === true);
    }

    if (path.startsWith("/rest/v1/")) {
      if (!activeAccount) return reply({ message: "JWT expired" }, 401);
      const table = path.split("/").pop();
      const roles = activeAccount.roles;
      const email = Object.keys(accounts).find((item) => accounts[item] === activeAccount);
      const profile = {
        id: activeAccount.profileId,
        auth_user_id: activeAccount.id,
        tenant_id: "99999999-9999-4999-8999-999999999999",
        name: email.split("@")[0],
        email,
        created_at: "2026-01-01T00:00:00Z",
      };
      let rows = [];
      if (table === "users") rows = [profile];
      if (table === "user_roles") rows = [{ role_id: "role-staff" }];
      if (table === "roles") rows = [{ name: "STAFF" }];
      if (table === "tenants") rows = [{ id: profile.tenant_id, name: "Test School" }];
      if (table === "learning_class_memberships") {
        const requestedRole = url.searchParams.get("membership_type")?.replace("eq.", "");
        rows = roles.filter((role) => (role === "student" || role === "teacher") && (!requestedRole || requestedRole === role))
          .map((role) => ({ id: `membership-${role}`, tenant_id: profile.tenant_id, organization_id: "organization-test", user_id: profile.id, membership_type: role, status: "active", class_group_id: "test-class", joined_at: "2026-01-01T00:00:00Z", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }));
      }
      if (table === "learning_class_groups") rows = [{ id: "test-class", organization_id: "organization-test", academic_year_id: "test-year", curriculum_id: null, grade_level_id: "grade-7", code: "TEST-CLASS", name: "Test Class", status: "active", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }];
      if (table === "learning_parent_student_links" && roles.includes("parent")) {
        rows = [{ id: "parent-link", parent_user_id: profile.id, status: "active" }];
      }
      if (table === "organization_memberships" && (roles.includes("school-admin") || roles.includes("school-admin-candidate") || roles.includes("school-admin-rpc-error"))) {
        rows = [{ organization_id: "organization-test", user_id: profile.id, status: "active" }];
      }
      const wantsObject = request.headers()["accept"]?.includes("application/vnd.pgrst.object");
      if (wantsObject) return reply(rows[0] ?? { message: "No rows found" }, rows.length ? 200 : 406);
      return reply(rows);
    }

    return reply({});
  });
}

async function signIn(page, email, startPath = "/login") {
  await page.goto(startPath);
  await expect(page).toHaveURL(/login$/);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill("test-password-not-a-real-credential");
  await page.getByRole("button", { name: "Sign In" }).click();
}

test.describe("Learning authentication browser acceptance", () => {
  test.beforeEach(async ({ page }) => {
    await mockSupabase(page);
  });

  for (const role of ["student", "teacher", "parent", "school-admin"]) {
    test(`routes a single-role ${role} account to its authorized portal and shows its workspace navigation`, async ({ page }) => {
      const accountEmail = role === "school-admin" ? "admin@example.test" : `${role}@example.test`;
      await signIn(page, accountEmail);
      await expect(page).toHaveURL(new RegExp(`${portalForRole[role]}$`));
      await expect(page.getByText("Access denied")).toHaveCount(0);
      const navNames = {
        student: "Student portal navigation",
        teacher: "Teacher portal navigation",
        parent: "Parent portal navigation",
        "school-admin": "School Admin portal navigation",
      };
      await expect(page.getByRole("navigation", { name: navNames[role] })).toBeVisible();
      await expect(page.getByRole("button", { name: "Logout" })).toBeVisible();
      await expect(page.getByLabel("Switch portal")).toHaveCount(0);
      await expect(page.getByText("No additional portals are currently linked to this account.")).toBeVisible();
    });
  }

  test("preserves an authorized teacher deep link after sign-in", async ({ page }) => {
    await signIn(page, "teacher@example.test", "/teacher/classes/test-class");
    await expect(page).toHaveURL(/\/teacher\/classes\/test-class$/);
  });

  test("does not send a parent to a requested teacher-only deep link", async ({ page }) => {
    await signIn(page, "parent@example.test", "/teacher/classes/test-class");
    await expect(page).toHaveURL(/\/parent$/);
    await expect(page.getByRole("heading", { name: "Access denied" })).toHaveCount(0);
  });

  test("offers both eligible portals to a teacher-parent account", async ({ page }) => {
    await signIn(page, "teacher-parent@example.test");
    await expect(page.getByRole("heading", { name: "Choose your portal" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Teacher Portal/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Parent Portal/ })).toBeVisible();
    await page.getByRole("button", { name: /Parent Portal/ }).click();
    await expect(page).toHaveURL(/\/parent$/);
  });

  test("lets a teacher-parent switch between both workspaces without signing out", async ({ page }) => {
    await signIn(page, "teacher-parent@example.test");
    await page.getByRole("button", { name: /Teacher Portal/ }).click();
    await expect(page).toHaveURL(/\/teacher$/);
    await expect(page.getByLabel("Switch portal")).toHaveValue("/teacher");
    await page.getByLabel("Switch portal").selectOption("/parent");
    await expect(page).toHaveURL(/\/parent$/);
    await expect(page.getByRole("navigation", { name: "Parent portal navigation" })).toBeVisible();
    await page.getByLabel("Switch portal").selectOption("/teacher");
    await expect(page).toHaveURL(/\/teacher$/);
    await expect(page.getByRole("navigation", { name: "Teacher portal navigation" })).toBeVisible();
  });

  test("lets a School Admin who is also a parent switch workspaces without signing out", async ({ page }) => {
    await signIn(page, "admin-parent@example.test");
    await page.getByRole("button", { name: /School Admin Portal/ }).click();
    await expect(page).toHaveURL(/\/school-admin$/);
    await expect(page.getByLabel("Switch portal")).toHaveValue("/school-admin");
    await page.getByLabel("Switch portal").selectOption("/parent");
    await expect(page).toHaveURL(/\/parent$/);
    await expect(page.getByRole("navigation", { name: "Parent portal navigation" })).toBeVisible();
    await page.getByLabel("Switch portal").selectOption("/school-admin");
    await expect(page).toHaveURL(/\/school-admin$/);
    await expect(page.getByRole("navigation", { name: "School Admin portal navigation" })).toBeVisible();
  });

  test("offers School Admin and Parent to a multi-role administrator and routes the chosen portal", async ({ page }) => {
    await signIn(page, "admin-parent@example.test");
    await expect(page.getByRole("heading", { name: "Choose your portal" })).toBeVisible();
    await expect(page.getByRole("button", { name: /School Admin Portal/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Parent Portal/ })).toBeVisible();
    await page.getByRole("button", { name: /School Admin Portal/ }).click();
    await expect(page).toHaveURL(/\/school-admin$/);
    await expect(page.getByRole("button", { name: "Logout" })).toBeVisible();
  });

  test("denies a student who manually opens the teacher portal", async ({ page }) => {
    await signIn(page, "student@example.test");
    await expect(page).toHaveURL(/\/learning$/);
    await page.goto("/teacher");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("denies a teacher who manually opens the parent portal", async ({ page }) => {
    await signIn(page, "teacher@example.test");
    await expect(page).toHaveURL(/\/teacher$/);
    await page.goto("/parent");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("denies a teacher who manually opens the School Admin portal", async ({ page }) => {
    await signIn(page, "teacher@example.test");
    await expect(page).toHaveURL(/\/teacher$/);
    await page.goto("/school-admin");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("denies a parent who manually opens the teacher portal", async ({ page }) => {
    await signIn(page, "parent@example.test");
    await expect(page).toHaveURL(/\/parent$/);
    await page.goto("/teacher");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("rejects valid credentials when the account has no active Learning portal access", async ({ page }) => {
    await signIn(page, "unassigned@example.test");
    await expect(page.getByRole("alert")).toContainText("not linked to an E&P Learning");
    await expect(page).toHaveURL(/login$/);
  });

  test("does not grant School Admin from organization membership without the required permission", async ({ page }) => {
    await signIn(page, "admin-unprivileged@example.test");
    await expect(page.getByRole("alert")).toContainText("not linked to an E&P Learning");
    await expect(page).toHaveURL(/login$/);
  });

  test("fails closed when the School Admin permission check errors", async ({ page }) => {
    await signIn(page, "admin-rpc-error@example.test");
    await expect(page.getByRole("alert")).toContainText("Permission check unavailable");
    await expect(page).toHaveURL(/login$/);
  });

  test("shows a credential error for an unknown account", async ({ page }) => {
    await signIn(page, "unknown@example.test");
    await expect(page.getByRole("alert")).toContainText("Invalid login credentials");
    await expect(page).toHaveURL(/login$/);
  });

));
    await expect(languageSelector).toHaveValue("en");
    await languageSelector.selectOption("th");
    await expect(languageSelector).toHaveValue("th");
    await expect(languageSelector).toBeEnabled();

    await portalSelector.selectOption(secondPath);
    await expect(page).toHaveURL(new RegExp(`${secondPath}import { expect, test } from "@playwright/test";

const accounts = {
  "student@example.test": { id: "11111111-1111-4111-8111-111111111111", profileId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", roles: ["student"] },
  "teacher@example.test": { id: "22222222-2222-4222-8222-222222222222", profileId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", roles: ["teacher"] },
  "parent@example.test": { id: "33333333-3333-4333-8333-333333333333", profileId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", roles: ["parent"] },
  "admin@example.test": { id: "44444444-4444-4444-8444-444444444444", profileId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", roles: ["school-admin"] },
  "teacher-parent@example.test": { id: "55555555-5555-4555-8555-555555555555", profileId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", roles: ["teacher", "parent"] },
  "student-teacher@example.test": { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", profileId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", roles: ["student", "teacher"] },
  "admin-parent@example.test": { id: "66666666-6666-4666-8666-666666666666", profileId: "ffffffff-ffff-4fff-8fff-ffffffffffff", roles: ["school-admin", "parent"] },
  "unassigned@example.test": { id: "77777777-7777-4777-8777-777777777777", profileId: "abababab-abab-4bab-8bab-abababababab", roles: [] },
  "admin-unprivileged@example.test": { id: "88888888-8888-4888-8888-888888888888", profileId: "bcbcbcbc-bcbc-4cbc-8cbc-bcbcbcbcbcbc", roles: ["school-admin-candidate"] },
  "admin-rpc-error@example.test": { id: "99999999-9999-4999-8999-999999999999", profileId: "cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd", roles: ["school-admin-rpc-error"] },
};

const portalForRole = {
  student: "/learning",
  teacher: "/teacher",
  parent: "/parent",
  "school-admin": "/school-admin",
};

function jwt() {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp: Math.floor(Date.now() / 1000) + 3600, sub: "test" })}.signature`;
}

async function mockSupabase(page) {
  let activeAccount = null;
  await page.route("http://127.0.0.1:54321/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();

    const reply = (body, status = 200) => route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(body),
    });

    if (path === "/auth/v1/token" && method === "POST") {
      const payload = request.postDataJSON();
      activeAccount = accounts[String(payload.email).toLowerCase()] ?? null;
      if (!activeAccount) return reply({ message: "Invalid login credentials" }, 400);
      const user = { id: activeAccount.id, aud: "authenticated", role: "authenticated", email: payload.email, app_metadata: {}, user_metadata: activeAccount.user_metadata ?? {}, created_at: "2026-01-01T00:00:00Z" };
      return reply({ access_token: jwt(), token_type: "bearer", expires_in: 3600, refresh_token: "test-refresh-token", user });
    }

    if (path === "/auth/v1/logout" && method === "POST") {
      activeAccount = null;
      return route.fulfill({ status: 204, body: "" });
    }

    if (path === "/auth/v1/user") {
      if (!activeAccount) return reply({ message: "Auth session missing!" }, 401);
      if (method === "PATCH") {
        const payload = request.postDataJSON();
        activeAccount.user_metadata = { ...(activeAccount.user_metadata ?? {}), ...(payload.data ?? {}) };
      }
      return reply({ id: activeAccount.id, aud: "authenticated", role: "authenticated", email: Object.keys(accounts).find((email) => accounts[email] === activeAccount), app_metadata: {}, user_metadata: activeAccount.user_metadata ?? {}, created_at: "2026-01-01T00:00:00Z" });
    }

    if (path === "/rest/v1/rpc/get_learning_parent_language_preference") {
      return reply(activeAccount?.parentLanguage ?? "en");
    }
    if (path === "/rest/v1/rpc/set_learning_parent_language_preference") {
      if (!activeAccount) return reply({ message: "Auth session missing!" }, 401);
      activeAccount.parentLanguage = request.postDataJSON().p_language === "th" ? "th" : "en";
      return reply(activeAccount.parentLanguage);
    }

    if (path.startsWith("/rest/v1/rpc/")) {
      if (activeAccount?.roles.includes("school-admin-rpc-error")) {
        return reply({ message: "Permission check unavailable" }, 500);
      }
      return reply(activeAccount?.roles.includes("school-admin") === true);
    }

    if (path.startsWith("/rest/v1/")) {
      if (!activeAccount) return reply({ message: "JWT expired" }, 401);
      const table = path.split("/").pop();
      const roles = activeAccount.roles;
      const email = Object.keys(accounts).find((item) => accounts[item] === activeAccount);
      const profile = {
        id: activeAccount.profileId,
        auth_user_id: activeAccount.id,
        tenant_id: "99999999-9999-4999-8999-999999999999",
        name: email.split("@")[0],
        email,
        created_at: "2026-01-01T00:00:00Z",
      };
      let rows = [];
      if (table === "users") rows = [profile];
      if (table === "user_roles") rows = [{ role_id: "role-staff" }];
      if (table === "roles") rows = [{ name: "STAFF" }];
      if (table === "tenants") rows = [{ id: profile.tenant_id, name: "Test School" }];
      if (table === "learning_class_memberships") {
        const requestedRole = url.searchParams.get("membership_type")?.replace("eq.", "");
        rows = roles.filter((role) => (role === "student" || role === "teacher") && (!requestedRole || requestedRole === role))
          .map((role) => ({ id: `membership-${role}`, tenant_id: profile.tenant_id, organization_id: "organization-test", user_id: profile.id, membership_type: role, status: "active", class_group_id: "test-class", joined_at: "2026-01-01T00:00:00Z", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }));
      }
      if (table === "learning_class_groups") rows = [{ id: "test-class", organization_id: "organization-test", academic_year_id: "test-year", curriculum_id: null, grade_level_id: "grade-7", code: "TEST-CLASS", name: "Test Class", status: "active", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }];
      if (table === "learning_parent_student_links" && roles.includes("parent")) {
        rows = [{ id: "parent-link", parent_user_id: profile.id, status: "active" }];
      }
      if (table === "organization_memberships" && (roles.includes("school-admin") || roles.includes("school-admin-candidate") || roles.includes("school-admin-rpc-error"))) {
        rows = [{ organization_id: "organization-test", user_id: profile.id, status: "active" }];
      }
      const wantsObject = request.headers()["accept"]?.includes("application/vnd.pgrst.object");
      if (wantsObject) return reply(rows[0] ?? { message: "No rows found" }, rows.length ? 200 : 406);
      return reply(rows);
    }

    return reply({});
  });
}

async function signIn(page, email, startPath = "/login") {
  await page.goto(startPath);
  await expect(page).toHaveURL(/login$/);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill("test-password-not-a-real-credential");
  await page.getByRole("button", { name: "Sign In" }).click();
}

test.describe("Learning authentication browser acceptance", () => {
  test.beforeEach(async ({ page }) => {
    await mockSupabase(page);
  });

  for (const role of ["student", "teacher", "parent", "school-admin"]) {
    test(`routes a single-role ${role} account to its authorized portal and shows its workspace navigation`, async ({ page }) => {
      const accountEmail = role === "school-admin" ? "admin@example.test" : `${role}@example.test`;
      await signIn(page, accountEmail);
      await expect(page).toHaveURL(new RegExp(`${portalForRole[role]}$`));
      await expect(page.getByText("Access denied")).toHaveCount(0);
      const navNames = {
        student: "Student portal navigation",
        teacher: "Teacher portal navigation",
        parent: "Parent portal navigation",
        "school-admin": "School Admin portal navigation",
      };
      await expect(page.getByRole("navigation", { name: navNames[role] })).toBeVisible();
      await expect(page.getByRole("button", { name: "Logout" })).toBeVisible();
      await expect(page.getByLabel("Switch portal")).toHaveCount(0);
      await expect(page.getByText("No additional portals are currently linked to this account.")).toBeVisible();
    });
  }

  test("preserves an authorized teacher deep link after sign-in", async ({ page }) => {
    await signIn(page, "teacher@example.test", "/teacher/classes/test-class");
    await expect(page).toHaveURL(/\/teacher\/classes\/test-class$/);
  });

  test("does not send a parent to a requested teacher-only deep link", async ({ page }) => {
    await signIn(page, "parent@example.test", "/teacher/classes/test-class");
    await expect(page).toHaveURL(/\/parent$/);
    await expect(page.getByRole("heading", { name: "Access denied" })).toHaveCount(0);
  });

  test("offers both eligible portals to a teacher-parent account", async ({ page }) => {
    await signIn(page, "teacher-parent@example.test");
    await expect(page.getByRole("heading", { name: "Choose your portal" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Teacher Portal/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Parent Portal/ })).toBeVisible();
    await page.getByRole("button", { name: /Parent Portal/ }).click();
    await expect(page).toHaveURL(/\/parent$/);
  });

  test("lets a teacher-parent switch between both workspaces without signing out", async ({ page }) => {
    await signIn(page, "teacher-parent@example.test");
    await page.getByRole("button", { name: /Teacher Portal/ }).click();
    await expect(page).toHaveURL(/\/teacher$/);
    await expect(page.getByLabel("Switch portal")).toHaveValue("/teacher");
    await page.getByLabel("Switch portal").selectOption("/parent");
    await expect(page).toHaveURL(/\/parent$/);
    await expect(page.getByRole("navigation", { name: "Parent portal navigation" })).toBeVisible();
    await page.getByLabel("Switch portal").selectOption("/teacher");
    await expect(page).toHaveURL(/\/teacher$/);
    await expect(page.getByRole("navigation", { name: "Teacher portal navigation" })).toBeVisible();
  });

  test("lets a School Admin who is also a parent switch workspaces without signing out", async ({ page }) => {
    await signIn(page, "admin-parent@example.test");
    await page.getByRole("button", { name: /School Admin Portal/ }).click();
    await expect(page).toHaveURL(/\/school-admin$/);
    await expect(page.getByLabel("Switch portal")).toHaveValue("/school-admin");
    await page.getByLabel("Switch portal").selectOption("/parent");
    await expect(page).toHaveURL(/\/parent$/);
    await expect(page.getByRole("navigation", { name: "Parent portal navigation" })).toBeVisible();
    await page.getByLabel("Switch portal").selectOption("/school-admin");
    await expect(page).toHaveURL(/\/school-admin$/);
    await expect(page.getByRole("navigation", { name: "School Admin portal navigation" })).toBeVisible();
  });

  test("offers School Admin and Parent to a multi-role administrator and routes the chosen portal", async ({ page }) => {
    await signIn(page, "admin-parent@example.test");
    await expect(page.getByRole("heading", { name: "Choose your portal" })).toBeVisible();
    await expect(page.getByRole("button", { name: /School Admin Portal/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Parent Portal/ })).toBeVisible();
    await page.getByRole("button", { name: /School Admin Portal/ }).click();
    await expect(page).toHaveURL(/\/school-admin$/);
    await expect(page.getByRole("button", { name: "Logout" })).toBeVisible();
  });

  test("denies a student who manually opens the teacher portal", async ({ page }) => {
    await signIn(page, "student@example.test");
    await expect(page).toHaveURL(/\/learning$/);
    await page.goto("/teacher");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("denies a teacher who manually opens the parent portal", async ({ page }) => {
    await signIn(page, "teacher@example.test");
    await expect(page).toHaveURL(/\/teacher$/);
    await page.goto("/parent");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("denies a teacher who manually opens the School Admin portal", async ({ page }) => {
    await signIn(page, "teacher@example.test");
    await expect(page).toHaveURL(/\/teacher$/);
    await page.goto("/school-admin");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("denies a parent who manually opens the teacher portal", async ({ page }) => {
    await signIn(page, "parent@example.test");
    await expect(page).toHaveURL(/\/parent$/);
    await page.goto("/teacher");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("rejects valid credentials when the account has no active Learning portal access", async ({ page }) => {
    await signIn(page, "unassigned@example.test");
    await expect(page.getByRole("alert")).toContainText("not linked to an E&P Learning");
    await expect(page).toHaveURL(/login$/);
  });

  test("does not grant School Admin from organization membership without the required permission", async ({ page }) => {
    await signIn(page, "admin-unprivileged@example.test");
    await expect(page.getByRole("alert")).toContainText("not linked to an E&P Learning");
    await expect(page).toHaveURL(/login$/);
  });

  test("fails closed when the School Admin permission check errors", async ({ page }) => {
    await signIn(page, "admin-rpc-error@example.test");
    await expect(page.getByRole("alert")).toContainText("Permission check unavailable");
    await expect(page).toHaveURL(/login$/);
  });

  test("shows a credential error for an unknown account", async ({ page }) => {
    await signIn(page, "unknown@example.test");
    await expect(page.getByRole("alert")).toContainText("Invalid login credentials");
    await expect(page).toHaveURL(/login$/);
  });

));
    await expect(languageSelector).toHaveValue("en");
    await languageSelector.selectOption("th");
    await expect(languageSelector).toHaveValue("th");
    await expect(languageSelector).toBeEnabled();

    await portalSelector.selectOption(firstPath);
    await expect(page).toHaveURL(new RegExp(`${firstPath}import { expect, test } from "@playwright/test";

const accounts = {
  "student@example.test": { id: "11111111-1111-4111-8111-111111111111", profileId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", roles: ["student"] },
  "teacher@example.test": { id: "22222222-2222-4222-8222-222222222222", profileId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", roles: ["teacher"] },
  "parent@example.test": { id: "33333333-3333-4333-8333-333333333333", profileId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", roles: ["parent"] },
  "admin@example.test": { id: "44444444-4444-4444-8444-444444444444", profileId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", roles: ["school-admin"] },
  "teacher-parent@example.test": { id: "55555555-5555-4555-8555-555555555555", profileId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", roles: ["teacher", "parent"] },
  "student-teacher@example.test": { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", profileId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", roles: ["student", "teacher"] },
  "admin-parent@example.test": { id: "66666666-6666-4666-8666-666666666666", profileId: "ffffffff-ffff-4fff-8fff-ffffffffffff", roles: ["school-admin", "parent"] },
  "unassigned@example.test": { id: "77777777-7777-4777-8777-777777777777", profileId: "abababab-abab-4bab-8bab-abababababab", roles: [] },
  "admin-unprivileged@example.test": { id: "88888888-8888-4888-8888-888888888888", profileId: "bcbcbcbc-bcbc-4cbc-8cbc-bcbcbcbcbcbc", roles: ["school-admin-candidate"] },
  "admin-rpc-error@example.test": { id: "99999999-9999-4999-8999-999999999999", profileId: "cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd", roles: ["school-admin-rpc-error"] },
};

const portalForRole = {
  student: "/learning",
  teacher: "/teacher",
  parent: "/parent",
  "school-admin": "/school-admin",
};

function jwt() {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp: Math.floor(Date.now() / 1000) + 3600, sub: "test" })}.signature`;
}

async function mockSupabase(page) {
  let activeAccount = null;
  await page.route("http://127.0.0.1:54321/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();

    const reply = (body, status = 200) => route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(body),
    });

    if (path === "/auth/v1/token" && method === "POST") {
      const payload = request.postDataJSON();
      activeAccount = accounts[String(payload.email).toLowerCase()] ?? null;
      if (!activeAccount) return reply({ message: "Invalid login credentials" }, 400);
      const user = { id: activeAccount.id, aud: "authenticated", role: "authenticated", email: payload.email, app_metadata: {}, user_metadata: activeAccount.user_metadata ?? {}, created_at: "2026-01-01T00:00:00Z" };
      return reply({ access_token: jwt(), token_type: "bearer", expires_in: 3600, refresh_token: "test-refresh-token", user });
    }

    if (path === "/auth/v1/logout" && method === "POST") {
      activeAccount = null;
      return route.fulfill({ status: 204, body: "" });
    }

    if (path === "/auth/v1/user") {
      if (!activeAccount) return reply({ message: "Auth session missing!" }, 401);
      if (method === "PATCH") {
        const payload = request.postDataJSON();
        activeAccount.user_metadata = { ...(activeAccount.user_metadata ?? {}), ...(payload.data ?? {}) };
      }
      return reply({ id: activeAccount.id, aud: "authenticated", role: "authenticated", email: Object.keys(accounts).find((email) => accounts[email] === activeAccount), app_metadata: {}, user_metadata: activeAccount.user_metadata ?? {}, created_at: "2026-01-01T00:00:00Z" });
    }

    if (path === "/rest/v1/rpc/get_learning_parent_language_preference") {
      return reply(activeAccount?.parentLanguage ?? "en");
    }
    if (path === "/rest/v1/rpc/set_learning_parent_language_preference") {
      if (!activeAccount) return reply({ message: "Auth session missing!" }, 401);
      activeAccount.parentLanguage = request.postDataJSON().p_language === "th" ? "th" : "en";
      return reply(activeAccount.parentLanguage);
    }

    if (path.startsWith("/rest/v1/rpc/")) {
      if (activeAccount?.roles.includes("school-admin-rpc-error")) {
        return reply({ message: "Permission check unavailable" }, 500);
      }
      return reply(activeAccount?.roles.includes("school-admin") === true);
    }

    if (path.startsWith("/rest/v1/")) {
      if (!activeAccount) return reply({ message: "JWT expired" }, 401);
      const table = path.split("/").pop();
      const roles = activeAccount.roles;
      const email = Object.keys(accounts).find((item) => accounts[item] === activeAccount);
      const profile = {
        id: activeAccount.profileId,
        auth_user_id: activeAccount.id,
        tenant_id: "99999999-9999-4999-8999-999999999999",
        name: email.split("@")[0],
        email,
        created_at: "2026-01-01T00:00:00Z",
      };
      let rows = [];
      if (table === "users") rows = [profile];
      if (table === "user_roles") rows = [{ role_id: "role-staff" }];
      if (table === "roles") rows = [{ name: "STAFF" }];
      if (table === "tenants") rows = [{ id: profile.tenant_id, name: "Test School" }];
      if (table === "learning_class_memberships") {
        const requestedRole = url.searchParams.get("membership_type")?.replace("eq.", "");
        rows = roles.filter((role) => (role === "student" || role === "teacher") && (!requestedRole || requestedRole === role))
          .map((role) => ({ id: `membership-${role}`, tenant_id: profile.tenant_id, organization_id: "organization-test", user_id: profile.id, membership_type: role, status: "active", class_group_id: "test-class", joined_at: "2026-01-01T00:00:00Z", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }));
      }
      if (table === "learning_class_groups") rows = [{ id: "test-class", organization_id: "organization-test", academic_year_id: "test-year", curriculum_id: null, grade_level_id: "grade-7", code: "TEST-CLASS", name: "Test Class", status: "active", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }];
      if (table === "learning_parent_student_links" && roles.includes("parent")) {
        rows = [{ id: "parent-link", parent_user_id: profile.id, status: "active" }];
      }
      if (table === "organization_memberships" && (roles.includes("school-admin") || roles.includes("school-admin-candidate") || roles.includes("school-admin-rpc-error"))) {
        rows = [{ organization_id: "organization-test", user_id: profile.id, status: "active" }];
      }
      const wantsObject = request.headers()["accept"]?.includes("application/vnd.pgrst.object");
      if (wantsObject) return reply(rows[0] ?? { message: "No rows found" }, rows.length ? 200 : 406);
      return reply(rows);
    }

    return reply({});
  });
}

async function signIn(page, email, startPath = "/login") {
  await page.goto(startPath);
  await expect(page).toHaveURL(/login$/);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill("test-password-not-a-real-credential");
  await page.getByRole("button", { name: "Sign In" }).click();
}

test.describe("Learning authentication browser acceptance", () => {
  test.beforeEach(async ({ page }) => {
    await mockSupabase(page);
  });

  for (const role of ["student", "teacher", "parent", "school-admin"]) {
    test(`routes a single-role ${role} account to its authorized portal and shows its workspace navigation`, async ({ page }) => {
      const accountEmail = role === "school-admin" ? "admin@example.test" : `${role}@example.test`;
      await signIn(page, accountEmail);
      await expect(page).toHaveURL(new RegExp(`${portalForRole[role]}$`));
      await expect(page.getByText("Access denied")).toHaveCount(0);
      const navNames = {
        student: "Student portal navigation",
        teacher: "Teacher portal navigation",
        parent: "Parent portal navigation",
        "school-admin": "School Admin portal navigation",
      };
      await expect(page.getByRole("navigation", { name: navNames[role] })).toBeVisible();
      await expect(page.getByRole("button", { name: "Logout" })).toBeVisible();
      await expect(page.getByLabel("Switch portal")).toHaveCount(0);
      await expect(page.getByText("No additional portals are currently linked to this account.")).toBeVisible();
    });
  }

  test("preserves an authorized teacher deep link after sign-in", async ({ page }) => {
    await signIn(page, "teacher@example.test", "/teacher/classes/test-class");
    await expect(page).toHaveURL(/\/teacher\/classes\/test-class$/);
  });

  test("does not send a parent to a requested teacher-only deep link", async ({ page }) => {
    await signIn(page, "parent@example.test", "/teacher/classes/test-class");
    await expect(page).toHaveURL(/\/parent$/);
    await expect(page.getByRole("heading", { name: "Access denied" })).toHaveCount(0);
  });

  test("offers both eligible portals to a teacher-parent account", async ({ page }) => {
    await signIn(page, "teacher-parent@example.test");
    await expect(page.getByRole("heading", { name: "Choose your portal" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Teacher Portal/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Parent Portal/ })).toBeVisible();
    await page.getByRole("button", { name: /Parent Portal/ }).click();
    await expect(page).toHaveURL(/\/parent$/);
  });

  test("lets a teacher-parent switch between both workspaces without signing out", async ({ page }) => {
    await signIn(page, "teacher-parent@example.test");
    await page.getByRole("button", { name: /Teacher Portal/ }).click();
    await expect(page).toHaveURL(/\/teacher$/);
    await expect(page.getByLabel("Switch portal")).toHaveValue("/teacher");
    await page.getByLabel("Switch portal").selectOption("/parent");
    await expect(page).toHaveURL(/\/parent$/);
    await expect(page.getByRole("navigation", { name: "Parent portal navigation" })).toBeVisible();
    await page.getByLabel("Switch portal").selectOption("/teacher");
    await expect(page).toHaveURL(/\/teacher$/);
    await expect(page.getByRole("navigation", { name: "Teacher portal navigation" })).toBeVisible();
  });

  test("lets a School Admin who is also a parent switch workspaces without signing out", async ({ page }) => {
    await signIn(page, "admin-parent@example.test");
    await page.getByRole("button", { name: /School Admin Portal/ }).click();
    await expect(page).toHaveURL(/\/school-admin$/);
    await expect(page.getByLabel("Switch portal")).toHaveValue("/school-admin");
    await page.getByLabel("Switch portal").selectOption("/parent");
    await expect(page).toHaveURL(/\/parent$/);
    await expect(page.getByRole("navigation", { name: "Parent portal navigation" })).toBeVisible();
    await page.getByLabel("Switch portal").selectOption("/school-admin");
    await expect(page).toHaveURL(/\/school-admin$/);
    await expect(page.getByRole("navigation", { name: "School Admin portal navigation" })).toBeVisible();
  });

  test("offers School Admin and Parent to a multi-role administrator and routes the chosen portal", async ({ page }) => {
    await signIn(page, "admin-parent@example.test");
    await expect(page.getByRole("heading", { name: "Choose your portal" })).toBeVisible();
    await expect(page.getByRole("button", { name: /School Admin Portal/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Parent Portal/ })).toBeVisible();
    await page.getByRole("button", { name: /School Admin Portal/ }).click();
    await expect(page).toHaveURL(/\/school-admin$/);
    await expect(page.getByRole("button", { name: "Logout" })).toBeVisible();
  });

  test("denies a student who manually opens the teacher portal", async ({ page }) => {
    await signIn(page, "student@example.test");
    await expect(page).toHaveURL(/\/learning$/);
    await page.goto("/teacher");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("denies a teacher who manually opens the parent portal", async ({ page }) => {
    await signIn(page, "teacher@example.test");
    await expect(page).toHaveURL(/\/teacher$/);
    await page.goto("/parent");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("denies a teacher who manually opens the School Admin portal", async ({ page }) => {
    await signIn(page, "teacher@example.test");
    await expect(page).toHaveURL(/\/teacher$/);
    await page.goto("/school-admin");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("denies a parent who manually opens the teacher portal", async ({ page }) => {
    await signIn(page, "parent@example.test");
    await expect(page).toHaveURL(/\/parent$/);
    await page.goto("/teacher");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("rejects valid credentials when the account has no active Learning portal access", async ({ page }) => {
    await signIn(page, "unassigned@example.test");
    await expect(page.getByRole("alert")).toContainText("not linked to an E&P Learning");
    await expect(page).toHaveURL(/login$/);
  });

  test("does not grant School Admin from organization membership without the required permission", async ({ page }) => {
    await signIn(page, "admin-unprivileged@example.test");
    await expect(page.getByRole("alert")).toContainText("not linked to an E&P Learning");
    await expect(page).toHaveURL(/login$/);
  });

  test("fails closed when the School Admin permission check errors", async ({ page }) => {
    await signIn(page, "admin-rpc-error@example.test");
    await expect(page.getByRole("alert")).toContainText("Permission check unavailable");
    await expect(page).toHaveURL(/login$/);
  });

  test("shows a credential error for an unknown account", async ({ page }) => {
    await signIn(page, "unknown@example.test");
    await expect(page.getByRole("alert")).toContainText("Invalid login credentials");
    await expect(page).toHaveURL(/login$/);
  });

));
    await expect(languageSelector).toHaveValue("th");
    await languageSelector.selectOption("en");
    await expect(languageSelector).toHaveValue("en");
    await expect(languageSelector).toBeEnabled();

    await portalSelector.selectOption(secondPath);
    await expect(languageSelector).toHaveValue("th");
    await page.reload();
    await expect(languageSelector).toHaveValue("th");
    await expect(languageSelector).toBeEnabled();

    await page.getByRole("button", { name: "Logout" }).click();
    await expect(page).toHaveURL(/login$/);
    await signIn(page, email);
    await page.getByRole("button", { name: new RegExp(secondLabel) }).click();
    await expect(languageSelector).toHaveValue("th");
    await portalSelector.selectOption(firstPath);
    await expect(languageSelector).toHaveValue("en");
  }

  test("keeps Student and Teacher language preferences separate through switching, refresh and logout", async ({ page }) => {
    await verifyIndependentLanguagePreferences(page, "student-teacher@example.test", "Student Portal", "/learning", "Teacher Portal", "/teacher");
  });

  test("keeps Teacher and Parent language preferences separate through switching, refresh and logout", async ({ page }) => {
    await verifyIndependentLanguagePreferences(page, "teacher-parent@example.test", "Teacher Portal", "/teacher", "Parent Portal", "/parent");
  });

  test("keeps School Admin and Parent language preferences separate through switching, refresh and logout", async ({ page }) => {
    await verifyIndependentLanguagePreferences(page, "admin-parent@example.test", "School Admin Portal", "/school-admin", "Parent Portal", "/parent");
  });

  test("allows a multi-role user to sign out from the portal chooser", async ({ page }) => {
    await signIn(page, "teacher-parent@example.test");
    await expect(page.getByRole("heading", { name: "Choose your portal" })).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Sign in to E&P Learning" })).toBeVisible();
  });
});
