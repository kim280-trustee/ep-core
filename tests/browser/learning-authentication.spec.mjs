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

async function mockSupabase(page, options = {}) {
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
      if (url.searchParams.get("grant_type") === "refresh_token") {
        if (!activeAccount) return reply({ message: "Invalid refresh token" }, 400);
        const email = Object.keys(accounts).find((accountEmail) => accounts[accountEmail] === activeAccount);
        const user = { id: activeAccount.id, aud: "authenticated", role: "authenticated", email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
        return reply({ access_token: jwt(), token_type: "bearer", expires_in: 3600, refresh_token: "test-refresh-token", user });
      }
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
      const rpcName = path.split("/").pop();
      if (rpcName === "get_learning_class_leaderboard_setting") return reply(false);
      if ([
        "get_learning_class_teams",
        "get_learning_class_team_members",
        "get_learning_team_challenges",
        "get_learning_team_challenge_standings",
        "get_learning_school_competitions",
        "get_learning_school_competition_standings",
        "get_learning_class_leaderboard",
      ].includes(rpcName)) return reply([]);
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
      if (table === "organizations") rows = [{ id: "organization-test", tenant_id: profile.tenant_id }];
      if (table === "learning_class_memberships") {
        const requestedRole = url.searchParams.get("membership_type")?.replace("eq.", "");
        rows = roles.filter((role) => (role === "student" || role === "teacher") && (!requestedRole || requestedRole === role))
          .map((role) => ({ id: `membership-${role}`, tenant_id: profile.tenant_id, organization_id: "organization-test", user_id: profile.id, membership_type: role, status: "active", class_group_id: "test-class", joined_at: "2026-01-01T00:00:00Z", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }));
      }
      if (table === "learning_class_groups") rows = [{ id: "test-class", organization_id: "organization-test", academic_year_id: "test-year", curriculum_id: null, grade_level_id: "grade-7", code: "TEST-CLASS", name: "Test Class", status: "active", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }];
      if (options.contentLibraryFixtures) {
        const timestamp = "2026-01-01T00:00:00Z";
        if (table === "learning_content_items") rows = [
          { id: "content-m1", organization_id: "organization-test", code: "M1-GRADE-FILTER", title: "M1 grade-filter fixture", content_type: "lesson", language_code: "en", status: "draft", created_by: profile.id, updated_by: null, reviewed_by: null, reviewed_at: null, metadata: {}, created_at: timestamp, updated_at: timestamp },
          { id: "content-p1", organization_id: "organization-test", code: "P1-GRADE-FILTER", title: "P1 grade-filter fixture", content_type: "lesson", language_code: "en", status: "draft", created_by: profile.id, updated_by: null, reviewed_by: null, reviewed_at: null, metadata: {}, created_at: timestamp, updated_at: timestamp },
        ];
        if (table === "learning_content_objectives") rows = [
          { content_item_id: "content-m1", objective_id: "objective-m1", sequence_no: 1, created_at: timestamp },
          { content_item_id: "content-p1", objective_id: "objective-p1", sequence_no: 1, created_at: timestamp },
        ];
        if (table === "learning_curricula") rows = [
          { id: "curriculum-secondary", code: "TH-2008-SECONDARY", name: "Thai Secondary", version: "2008", description: null, status: "active", created_at: timestamp, updated_at: timestamp },
          { id: "curriculum-primary", code: "TH-2008-PRIMARY", name: "Thai Primary", version: "2008", description: null, status: "active", created_at: timestamp, updated_at: timestamp },
        ];
        if (table === "learning_grade_levels") rows = [
          { id: "grade-m1", curriculum_id: "curriculum-secondary", code: "M1", name: "M1", sequence_no: 7, description: null, status: "active", created_at: timestamp, updated_at: timestamp },
          { id: "grade-p1", curriculum_id: "curriculum-primary", code: "P1", name: "P1", sequence_no: 1, description: null, status: "active", created_at: timestamp, updated_at: timestamp },
        ];
        if (table === "learning_objective_alignments") {
          const alignments = [
            { id: "alignment-m1", objective_id: "objective-m1", curriculum_id: "curriculum-secondary", grade_level_id: "grade-m1", sequence_no: 1, required: true, notes: null, created_at: timestamp, updated_at: timestamp },
            { id: "alignment-p1", objective_id: "objective-p1", curriculum_id: "curriculum-primary", grade_level_id: "grade-p1", sequence_no: 1, required: true, notes: null, created_at: timestamp, updated_at: timestamp },
          ];
          const curriculumFilter = url.searchParams.get("curriculum_id")?.replace("eq.", "");
          const gradeFilter = url.searchParams.get("grade_level_id")?.replace("eq.", "");
          rows = alignments.filter((item) => (!curriculumFilter || item.curriculum_id === curriculumFilter) && (!gradeFilter || item.grade_level_id === gradeFilter));
        }
      }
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
      await expect(page).toHaveURL(`http://127.0.0.1:4173${portalForRole[role]}`);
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
    await expect(page).toHaveURL("http://127.0.0.1:4173/teacher");
    await expect(page.getByLabel("Switch portal")).toHaveValue("/teacher");
    await page.getByLabel("Switch portal").selectOption("/parent");
    await expect(page).toHaveURL(/\/parent$/);
    await expect(page.getByRole("navigation", { name: "Parent portal navigation" })).toBeVisible();
    await page.getByLabel("Switch portal").selectOption("/teacher");
    await expect(page).toHaveURL("http://127.0.0.1:4173/teacher");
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
    await expect(page).toHaveURL("http://127.0.0.1:4173/teacher");
    await page.goto("/parent");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("denies a teacher who manually opens the School Admin portal", async ({ page }) => {
    await signIn(page, "teacher@example.test");
    await expect(page).toHaveURL("http://127.0.0.1:4173/teacher");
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
    await expect(page.getByRole("alert")).toContainText("Sign-in failed. Please check your details and try again.");
    await expect(page).toHaveURL(/login$/);
  });

  test("shows a credential error for an unknown account", async ({ page }) => {
    await signIn(page, "unknown@example.test");
    await expect(page.getByRole("alert")).toContainText("Sign-in failed. Please check your details and try again.");
    await expect(page).toHaveURL(/login$/);
  });

  async function waitForLanguagePreferenceLoad(page, action) {
    const preferenceLoad = page.waitForResponse((response) =>
      response.url().includes("/auth/v1/user") &&
      response.request().method() === "GET" &&
      response.ok(),
    );
    await action();
    await preferenceLoad;
  }

  async function verifyIndependentLanguagePreferences(page, email, firstLabel, firstPath, secondLabel, secondPath) {
    const languageSelector = page.locator("select").filter({ has: page.locator('option[value="th"]') });
    const portalSelector = page.locator("select").filter({ has: page.locator('option[value="' + secondPath + '"]') });

    await signIn(page, email);
    await waitForLanguagePreferenceLoad(page, () =>
      page.getByRole("button", { name: new RegExp(firstLabel) }).click(),
    );
    await expect(page).toHaveURL(new RegExp(firstPath + "$"));
    await expect(languageSelector).toHaveValue("en");
    await expect(languageSelector).toBeEnabled();
    await languageSelector.selectOption("th");
    await expect(languageSelector).toHaveValue("th");

    await waitForLanguagePreferenceLoad(page, () => portalSelector.selectOption(secondPath));
    await expect(page).toHaveURL(new RegExp(secondPath + "$"));
    await expect(languageSelector).toHaveValue("en");
    await expect(languageSelector).toBeEnabled();
    await languageSelector.selectOption("th");
    await expect(languageSelector).toHaveValue("th");

    await waitForLanguagePreferenceLoad(page, () => portalSelector.selectOption(firstPath));
    await expect(page).toHaveURL(new RegExp(firstPath + "$"));
    await expect(languageSelector).toHaveValue("th");
    await languageSelector.selectOption("en");
    await expect(languageSelector).toHaveValue("en");

    await waitForLanguagePreferenceLoad(page, () => portalSelector.selectOption(secondPath));
    await expect(languageSelector).toHaveValue("th");
    await waitForLanguagePreferenceLoad(page, () => page.reload());
    await expect(languageSelector).toHaveValue("th");
    await expect(languageSelector).toBeEnabled();

    await page.getByRole("button", { name: /Logout|ออกจากระบบ/ }).click();
    await expect(page).toHaveURL(/login$/);
    await signIn(page, email);
    await waitForLanguagePreferenceLoad(page, () =>
      page.getByRole("button", { name: new RegExp(secondLabel) }).click(),
    );
    await expect(languageSelector).toHaveValue("th");
    await waitForLanguagePreferenceLoad(page, () => portalSelector.selectOption(firstPath));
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


test.describe("Teacher Portal page acceptance", () => {
  test("filters Teacher Content Library by grade while All curricula is selected", async ({ page }) => {
    await mockSupabase(page, { contentLibraryFixtures: true });
    await signIn(page, "teacher@example.test");
    await page.goto("/teacher/content");
    const gradeSelector = page.locator("select").filter({ has: page.locator('option[value="grade-m1"]') });
    await expect(gradeSelector).toBeEnabled();
    await expect(page.getByText("M1 grade-filter fixture")).toBeVisible();
    await expect(page.getByText("P1 grade-filter fixture")).toBeVisible();

    await gradeSelector.selectOption("grade-m1");
    await expect(page.getByText("M1 grade-filter fixture")).toBeVisible();
    await expect(page.getByText("P1 grade-filter fixture")).toHaveCount(0);
  });


  test("opens every Teacher Portal route and preserves Thai language selection", async ({ page }) => {
    test.setTimeout(120_000);
    const runtimeErrors = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    await mockSupabase(page);
    await signIn(page, "teacher@example.test");
    await expect(page).toHaveURL("http://127.0.0.1:4173/teacher");
    await expect(page.getByRole("navigation", { name: "Teacher portal navigation" })).toBeVisible();

    const languageSelector = page.locator("header select").first();
    await expect(languageSelector).toHaveValue("en");
    await languageSelector.selectOption("th");
    await expect.poll(() => page.locator("html").getAttribute("lang")).toBe("th");

    const routes = [
      "/teacher",
      "/teacher/workload",
      "/teacher/leave",
      "/teacher/classes/test-class",
      "/teacher/classes/test-class/attendance",
      "/teacher/classes/test-class/students/test-student",
      "/teacher/assignments/new",
      "/teacher/authoring",
      "/teacher/lesson-plans",
      "/teacher/ai-assistant",
      "/teacher/interventions",
      "/teacher/content",
      "/teacher/vocabulary",
      "/teacher/vocabulary/assignments/new",
      "/teacher/content/new",
      "/teacher/content/import",
      "/teacher/content/test-content",
      "/teacher/question-bank",
      "/teacher/assessments",
      "/teacher/assessments/test-assessment/review",
      "/teacher/classes/test-class/assignments/history",
      "/teacher/classes/test-class/parents",
      "/teacher/classes/test-class/gradebook",
      "/teacher/classes/test-class/gradebook/settings",
      "/teacher/classes/test-class/gradebook/reports",
      "/teacher/classes/test-class/analytics",
      "/teacher/classes/test-class/diagnostics",
      "/teacher/classes/test-class/gamification",
      "/teacher/classes/test-class/live-games",
      "/teacher/classes/test-class/gradebook/test-student",
      "/teacher/assignments/test-assignment/responses",
    ];

    for (const path of routes) {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(`http://127.0.0.1:4173${path}`);
      await expect(page.locator("nav").first(), `Teacher navigation should remain available at ${path}`).toBeVisible();
      await expect(page.locator("main").first()).toBeVisible();
      await expect(page.getByText("Page Not Found")).toHaveCount(0);
      const visibleText = await page.locator("body").innerText();
      expect(visibleText).not.toMatch(/\b(?:teacher[A-Z]\w*|teacherUi|contentResponses|assessmentBuilder|questionBank|contentDetail)\.[A-Za-z_]/);
    }

    await page.reload();
    await expect(page).toHaveURL("http://127.0.0.1:4173/teacher/assignments/test-assignment/responses");
    await expect.poll(() => page.locator("html").getAttribute("lang")).toBe("th");
    await expect(page.locator("header select").first()).toHaveValue("th");
    expect(runtimeErrors).toEqual([]);
  });
});
