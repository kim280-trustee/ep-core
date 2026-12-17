import { expect, test } from "@playwright/test";

const student = {
  id: "11111111-1111-4111-8111-111111111111",
  profileId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  tenantId: "99999999-9999-4999-8999-999999999999",
  email: "student@example.test",
  userMetadata: {},
};

function createJwt() {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
    exp: Math.floor(Date.now() / 1000) + 3600,
    sub: student.id,
  })}.test-signature`;
}

/**
 * All Supabase traffic is intercepted and answered with isolated test fixtures.
 * No live Supabase project, production account, or database is contacted.
 */
async function mockStudentBackend(page) {
  let authenticated = false;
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
      if (String(payload.email).toLowerCase() !== student.email) {
        return reply({ message: "Invalid login credentials" }, 400);
      }
      authenticated = true;
      return reply({
        access_token: createJwt(),
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "isolated-student-test-refresh-token",
        user: {
          id: student.id,
          aud: "authenticated",
          role: "authenticated",
          email: student.email,
          app_metadata: {},
          user_metadata: student.userMetadata,
          created_at: "2026-01-01T00:00:00Z",
        },
      });
    }

    if (path === "/auth/v1/logout" && method === "POST") {
      authenticated = false;
      return route.fulfill({ status: 204, body: "" });
    }

    if (path === "/auth/v1/user" && method === "PUT") {
      if (!authenticated) return reply({ message: "Auth session missing!" }, 401);
      const payload = request.postDataJSON();
      student.userMetadata = { ...student.userMetadata, ...(payload.data ?? {}) };
      return reply({
        id: student.id,
        aud: "authenticated",
        role: "authenticated",
        email: student.email,
        app_metadata: {},
        user_metadata: student.userMetadata,
        created_at: "2026-01-01T00:00:00Z",
      });
    }

    if (path === "/auth/v1/user") {
      if (!authenticated) return reply({ message: "Auth session missing!" }, 401);
      return reply({
        id: student.id,
        aud: "authenticated",
        role: "authenticated",
        email: student.email,
        app_metadata: {},
        user_metadata: student.userMetadata,
        created_at: "2026-01-01T00:00:00Z",
      });
    }

    if (path.startsWith("/rest/v1/rpc/")) {
      if (!authenticated) return reply({ message: "JWT expired" }, 401);
      if (path.endsWith("/get_learning_student_daily_xp_goal")) return reply(20);
      return reply([]);
    }

    if (path.startsWith("/rest/v1/")) {
      if (!authenticated) return reply({ message: "JWT expired" }, 401);
      const table = path.split("/").pop();
      let rows = [];

      if (table === "users") {
        rows = [{
          id: student.profileId,
          auth_user_id: student.id,
          tenant_id: student.tenantId,
          name: "Student Test",
          email: student.email,
          created_at: "2026-01-01T00:00:00Z",
        }];
      }
      if (table === "user_roles") rows = [{ role_id: "role-staff" }];
      if (table === "roles") rows = [{ name: "STAFF" }];
      if (table === "tenants") rows = [{ id: student.tenantId, name: "Isolated Test School" }];
      if (table === "learning_class_memberships") {
        const requestedRole = url.searchParams.get("membership_type")?.replace("eq.", "");
        if (!requestedRole || requestedRole === "student") {
          rows = [{
            id: "student-test-membership",
            tenant_id: student.tenantId,
            organization_id: "organization-test",
            user_id: student.profileId,
            membership_type: "student",
            status: "active",
            class_group_id: "student-test-class",
            joined_at: "2026-01-01T00:00:00Z",
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:00:00Z",
          }];
        }
      }
      if (table === "learning_class_groups") {
        rows = [{
          id: "student-test-class",
          organization_id: "organization-test",
          academic_year_id: "test-year",
          curriculum_id: null,
          grade_level_id: "grade-7",
          code: "TEST-M1",
          name: "M1 Test Class",
          status: "active",
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T00:00:00Z",
        }];
      }

      const wantsObject = request.headers()["accept"]?.includes("application/vnd.pgrst.object");
      if (wantsObject) {
        return rows.length
          ? reply(rows[0])
          : reply({ message: "No rows found" }, 406);
      }
      return reply(rows);
    }

    return reply({});
  });
}

async function signInAsStudent(page) {
  await page.goto("/login");
  await expect(page).toHaveURL(/login$/);
  await page.getByLabel("Email address").fill(student.email);
  await page.getByLabel("Password").fill("isolated-test-password");
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(/\/learning$/);
  await expect(page.getByRole("main")).toBeVisible();
}

test.describe("Student Portal automated journey", () => {
  test.beforeEach(async ({ page }) => {
    student.userMetadata = {};
    await mockStudentBackend(page);
  });

  test("signs in and opens the student dashboard with only student navigation", async ({ page }) => {
    await signInAsStudent(page);
    await expect(page.getByRole("navigation")).toBeVisible();
    await expect(page.getByRole("navigation").getByRole("link", { name: /assignments/i })).toBeVisible();
    await expect(page.getByRole("navigation").getByRole("link", { name: /progress/i })).toBeVisible();
    await expect(page.getByRole("navigation").getByRole("link", { name: /rewards/i })).toBeVisible();
    await expect(page.getByRole("navigation").getByRole("link", { name: /vocabulary/i })).toBeVisible();
    await expect(page.getByRole("navigation").getByRole("link", { name: /teacher|parent|school admin/i })).toHaveCount(0);
    await expect(page.getByText("Student Test").first()).toBeVisible();
  });

  test("opens assignments, progress, rewards and vocabulary pages", async ({ page }) => {
    await signInAsStudent(page);

    const navigation = page.getByRole("navigation");
    const journeys = [
      { label: /daily|today/i, path: /\/learning\/today$/, heading: false },
      { label: /coach/i, path: /\/learning\/coach$/, heading: false },
      { label: /assignments/i, path: /\/learning\/assignments$/, heading: true },
      { label: /progress/i, path: /\/learning\/progress$/, heading: true },
      { label: /recommendations/i, path: /\/learning\/recommendations$/, heading: false },
      { label: /rewards/i, path: /\/learning\/rewards$/, heading: true },
      { label: /vocabulary/i, path: /\/learning\/vocabulary$/, heading: true },
    ];
    for (const journey of journeys) {
      await navigation.getByRole("link", { name: journey.label }).click();
      await expect(page).toHaveURL(journey.path);
      await expect(page.getByRole("main")).toBeVisible();
      if (journey.heading) await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      if (journey.path.source.includes("vocabulary")) {
        await expect(page.getByText('{t("vocabularyUi.dueForReview")}')).toHaveCount(0);
      }
    }
  });

  test("retains the selected English interface language after refresh", async ({ page }) => {
    await signInAsStudent(page);
    const selector = page.locator("header select").first();
    await expect(selector).toHaveValue("en");

    await selector.selectOption("th");
    await expect.poll(() => page.locator("html").getAttribute("lang")).toBe("th");
    await expect(selector).toHaveValue("th");

    await selector.selectOption("en");
    await expect.poll(() => page.locator("html").getAttribute("lang")).toBe("en");
    await expect(selector).toHaveValue("en");

    await page.reload();
    await expect(page).toHaveURL(/\/learning$/);
    await expect.poll(() => page.locator("html").getAttribute("lang")).toBe("en");
    await expect(page.locator("header select").first()).toHaveValue("en");
  });

  test("does not disclose an assignment that is not assigned to this student", async ({ page }) => {
    await signInAsStudent(page);
    await page.goto("/learning/assignments/another-students-private-assignment");
    await expect(page.getByText(/assignment is not available|could not be loaded|unavailable/i)).toBeVisible();
    await expect(page.getByRole("heading", { name: /another students private assignment/i })).toHaveCount(0);
  });

  test("uses Thai translation on the assignment detail back link", async ({ page }) => {
    await signInAsStudent(page);
    await page.locator("header select").first().selectOption("th");
    await expect.poll(() => page.locator("html").getAttribute("lang")).toBe("th");
    await page.goto("/learning/assignments/another-students-private-assignment");
    await expect(page.getByRole("link", { name: "กลับไปยังงานที่ได้รับมอบหมาย" })).toBeVisible();
  });

  test("denies access to teacher-only assessment marking routes", async ({ page }) => {
    await signInAsStudent(page);
    await page.goto("/teacher/assessments");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("keeps student navigation usable at a mobile viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAsStudent(page);

    const openNavigation = page.getByRole("button", { name: /open navigation/i });
    await expect(openNavigation).toBeVisible();
    await openNavigation.click();

    const mobileNavigation = page.getByRole("navigation");
    await expect(mobileNavigation.getByRole("link", { name: /assignments/i })).toBeVisible();
    await mobileNavigation.getByRole("link", { name: /assignments/i }).click();
    await expect(page).toHaveURL(/\/learning\/assignments$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const dimensions = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
    }));
    expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  });
});


test("opens the remaining student workspace destinations without runtime errors", async ({ page }) => {
  student.userMetadata = {};
  await mockStudentBackend(page);
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await signInAsStudent(page);

  const navigation = page.getByRole("navigation");
  const destinations = [
    { label: /school calendar/i, path: /\/calendar$/ },
    { label: /notifications/i, path: /\/notifications$/ },
    { label: /extra classes/i, path: /\/marketplace$/ },
  ];

  for (const destination of destinations) {
    await navigation.getByRole("link", { name: destination.label }).click();
    await expect(page).toHaveURL(destination.path);
    await expect(page.getByRole("main")).toBeVisible();
  }

  await page.goto("/learning/live-games");
  await expect(page).toHaveURL(/\/learning\/live-games$/);
  await expect(page.getByRole("main")).toBeVisible();
  expect(pageErrors).toEqual([]);
});
