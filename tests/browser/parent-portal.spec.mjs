import { expect, test } from "@playwright/test";

const parent = {
  authId: "33333333-3333-4333-8333-333333333333",
  profileId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  email: "parent@example.test",
};
const student = {
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  name: "Pilot Student",
  email: "pilot-student@example.test",
};
const unrelatedStudent = {
  id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  name: "Unlinked Student",
  email: "unlinked@example.test",
};
const organizationId = "99999999-9999-4999-8999-999999999999";
let announcementRead = false;

function jwt() {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp: Math.floor(Date.now() / 1000) + 3600, sub: parent.authId })}.signature`;
}

async function mockParentSupabase(page) {
  let active = false;
  announcementRead = false;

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
    const authUser = {
      id: parent.authId,
      aud: "authenticated",
      role: "authenticated",
      email: parent.email,
      app_metadata: {},
      user_metadata: {},
      created_at: "2026-01-01T00:00:00Z",
    };

    if (path === "/auth/v1/token" && method === "POST") {
      const payload = request.postDataJSON();
      if (url.searchParams.get("grant_type") === "refresh_token") {
        if (!active) return reply({ message: "Invalid refresh token" }, 400);
        return reply({ access_token: jwt(), token_type: "bearer", expires_in: 3600, refresh_token: "parent-test-refresh", user: authUser });
      }
      active = String(payload.email).toLowerCase() === parent.email;
      if (!active) return reply({ message: "Invalid login credentials" }, 400);
      return reply({ access_token: jwt(), token_type: "bearer", expires_in: 3600, refresh_token: "parent-test-refresh", user: authUser });
    }

    if (path === "/auth/v1/logout" && method === "POST") {
      active = false;
      return route.fulfill({ status: 204, body: "" });
    }
    if (path === "/auth/v1/user") {
      return active ? reply(authUser) : reply({ message: "Auth session missing!" }, 401);
    }

    if (path.startsWith("/rest/v1/rpc/")) {
      if (!active) return reply({ message: "JWT expired" }, 401);
      const rpc = path.split("/").pop();
      if (rpc === "list_learning_parent_school_announcements") {
        return reply([{
          id: "announcement-1",
          organization_id: organizationId,
          organization_name: "Pilot School",
          class_group_id: null,
          class_group_name: null,
          title: "Pilot school update",
          body: "The school will hold its English learning showcase next week.",
          published_at: "2026-12-18T03:00:00.000Z",
          created_at: "2026-12-18T03:00:00.000Z",
          read_at: announcementRead ? "2026-12-18T04:00:00.000Z" : null,
        }]);
      }
      if (rpc === "mark_learning_parent_school_announcement_read") {
        announcementRead = true;
        return reply(true);
      }
      if (rpc === "get_learning_parent_vocabulary_summary") {
        return reply([{
          vocabulary_count: 4,
          practiced_count: 2,
          known_count: 1,
          due_count: 1,
          review_attempts: 3,
          correct_answers: 2,
          answered_count: 3,
        }]);
      }
      if (rpc === "get_learning_parent_attendance_summary") {
        return reply([{
          sessions_count: 2,
          present_count: 1,
          absent_count: 0,
          late_count: 1,
          excused_count: 0,
          latest_attendance_date: "2026-12-17",
        }]);
      }
      if (rpc === "get_learning_parent_badge_awards") return reply([]);
      if (rpc === "get_learning_class_leaderboard_setting") return reply(false);
      return reply([]);
    }

    if (path.startsWith("/rest/v1/")) {
      if (!active) return reply({ message: "JWT expired" }, 401);
      const table = path.split("/").pop();
      let rows = [];

      if (table === "users") {
        const requestedId = url.searchParams.get("id")?.replace("eq.", "");
        const requestedAuthId = url.searchParams.get("auth_user_id")?.replace("eq.", "");
        if (requestedId === student.id) {
          rows = [{ ...student, tenant_id: organizationId, auth_user_id: null }];
        } else if (requestedId === unrelatedStudent.id) {
          rows = [{ ...unrelatedStudent, tenant_id: organizationId, auth_user_id: null }];
        } else if (requestedAuthId === parent.authId) {
          rows = [{ id: parent.profileId, auth_user_id: parent.authId, tenant_id: organizationId, name: "Pilot Parent", email: parent.email }];
        }
      }

      if (table === "learning_parent_student_links") {
        const activeLinks = [
          {
            id: "parent-link-1",
            organization_id: organizationId,
            parent_user_id: parent.profileId,
            student_user_id: student.id,
            relationship: "parent",
            status: "active",
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:00:00Z",
          },
          {
            id: "parent-link-2",
            organization_id: organizationId,
            parent_user_id: parent.profileId,
            student_user_id: unrelatedStudent.id,
            relationship: "parent",
            status: "active",
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:00:00Z",
          },
        ];
        rows = url.searchParams.get("limit") === "1" ? activeLinks.slice(0, 1) : activeLinks;
      }

      if (table === "user_roles") rows = [{ role_id: "role-parent" }];
      if (table === "roles") rows = [{ id: "role-parent", name: "PARENT" }];
      if (table === "organizations") rows = [{ id: organizationId, tenant_id: organizationId, name: "Pilot School", status: "active" }];
      if (table === "learning_class_memberships") {
        const requestedUser = url.searchParams.get("user_id") ?? "";
        const requestedOrganization = url.searchParams.get("organization_id") ?? "";
        if (requestedUser.startsWith("in.") && requestedOrganization.startsWith("in.") && requestedUser.includes(student.id) && requestedUser.includes(unrelatedStudent.id)) {
          rows = [{
            organization_id: organizationId,
            user_id: student.id,
            membership_type: "student",
            status: "active",
          }];
        }
      }

      const wantsObject = request.headers()["accept"]?.includes("application/vnd.pgrst.object");
      if (wantsObject) return rows.length ? reply(rows[0]) : reply({ message: "No rows found" }, 406);
      return reply(rows);
    }

    return reply({});
  });
}

async function signInParent(page) {
  await page.goto("/login");
  await expect(page).toHaveURL(/login$/);
  await page.getByLabel("Email address").fill(parent.email);
  await page.getByLabel("Password").fill("test-password-not-a-real-credential");
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(/\/parent$/);
}

test.describe("Parent Portal end-to-end acceptance", () => {
  test.beforeEach(async ({ page }) => {
    await mockParentSupabase(page);
  });

  test("loads progress only for a linked child with active school enrollment", async ({ page }) => {
    const runtimeErrors = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));

    await signInParent(page);
    await expect(page.getByRole("navigation", { name: "Parent portal navigation" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Children's Progress" })).toBeVisible();
    await expect(page.getByRole("heading", { name: student.name })).toBeVisible();
    await expect(page.getByText(unrelatedStudent.name)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Dictionary progress" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Attendance (last 30 submitted sessions)" })).toBeVisible();
    await expect(page.getByText("Practice accuracy")).toBeVisible();
    expect(runtimeErrors).toEqual([]);
  });

  test("shows parent announcements and persists the read receipt", async ({ page }) => {
    await signInParent(page);
    await page.goto("/parent/announcements");
    await expect(page.getByRole("heading", { name: "School announcements" })).toBeVisible();
    await expect(page.getByText("Pilot school update")).toBeVisible();
    await expect(page.getByText(/unread/i).first()).toBeVisible();

    await page.getByRole("button", { name: /mark as read/i }).click();
    await expect(page.getByText(/read/i).first()).toBeVisible();
  });

  test("switches to Thai and preserves the selected language after refresh", async ({ page }) => {
    await signInParent(page);
    const languageSelector = page.locator("header select").first();
    await expect(languageSelector).toHaveValue("en");
    await languageSelector.selectOption("th");
    await expect.poll(() => page.locator("html").getAttribute("lang")).toBe("th");
    await expect(page.getByText("ความก้าวหน้าของบุตรหลาน")).toBeVisible();

    await page.reload();
    await expect.poll(() => page.locator("html").getAttribute("lang")).toBe("th");
    await expect(page.locator("header select").first()).toHaveValue("th");
    await expect(page.getByText("ความก้าวหน้าของบุตรหลาน")).toBeVisible();
  });
});
