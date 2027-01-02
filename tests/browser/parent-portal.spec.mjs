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
const gradedAssignmentId = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
let announcementRead = false;
let notificationRead = false;
let schoolAnnouncementPreference = true;
let bookingRequests = [];
let parentLanguagePreference = "en";

function jwt() {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp: Math.floor(Date.now() / 1000) + 3600, sub: parent.authId })}.signature`;
}

async function mockParentSupabase(page) {
  let active = false;
  announcementRead = false;
  notificationRead = false;
  schoolAnnouncementPreference = true;
  bookingRequests = [];
  parentLanguagePreference = "en";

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

    if (path === "/auth/v1/otp" && method === "POST") {
      const payload = request.postDataJSON();
      if (payload.create_user !== false) {
        return reply({ message: "Invitation sign-in must not create accounts" }, 400);
      }
      return reply({});
    }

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
      if (rpc === "get_learning_parent_language_preference") {
        return reply(parentLanguagePreference);
      }
      if (rpc === "set_learning_parent_language_preference") {
        const input = request.postDataJSON();
        parentLanguagePreference = input.p_language === "th" ? "th" : "en";
        return reply(parentLanguagePreference);
      }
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
          // Synthetic correction scenario: one additional submitted register
          // increases the present total from one to two.
          sessions_count: 3,
          present_count: 2,
          absent_count: 0,
          late_count: 1,
          excused_count: 0,
          latest_attendance_date: "2026-12-17",
        }]);
      }
      if (rpc === "get_learning_parent_badge_awards") return reply([]);
      if (rpc === "get_learning_class_leaderboard_setting") return reply(false);
      if (rpc === "list_learning_notifications") {
        return reply([{
          id: "notification-1",
          organization_id: organizationId,
          notification_type: "learning.parent_assessment_result_available",
          title: "Child progress update",
          body: "A new assessment result is available.",
          resource_type: "assessment_result",
          resource_id: "assessment-1",
          read_at: notificationRead ? "2026-12-18T04:00:00.000Z" : null,
          created_at: "2026-12-18T03:00:00.000Z",
        }]);
      }
      if (rpc === "count_unread_learning_notifications") return reply(notificationRead ? 0 : 1);
      if (rpc === "mark_learning_notification_read" || rpc === "mark_all_learning_notifications_read") {
        notificationRead = true;
        return reply(rpc === "mark_all_learning_notifications_read" ? 1 : true);
      }
      if (rpc === "get_learning_notification_preferences") {
        return reply([{ notification_type: "school.announcement_published", in_app_enabled: schoolAnnouncementPreference }]);
      }
      if (rpc === "set_learning_notification_preference") {
        schoolAnnouncementPreference = Boolean(request.postDataJSON().p_in_app_enabled);
        return reply(true);
      }
      if (rpc === "list_learning_school_calendar_events") {
        return reply([{
          id: "calendar-event-1",
          organization_id: organizationId,
          organization_name: "Pilot School",
          academic_year_id: null,
          academic_year_name: null,
          term_id: null,
          term_name: null,
          class_group_id: null,
          class_name: null,
          event_type: "school_event",
          title: "Parent portal calendar test",
          description: "Published school event visible to linked parents.",
          start_date: "2026-12-22",
          end_date: "2026-12-22",
          is_all_day: true,
          start_time: null,
          end_time: null,
          status: "published",
          created_at: "2026-12-18T03:00:00.000Z",
          published_at: "2026-12-18T04:00:00.000Z",
        }]);
      }
      if (rpc === "list_learning_marketplace_offerings") {
        return reply([{
          id: "offering-1",
          organization_id: organizationId,
          organization_name: "Pilot School",
          teacher_user_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          teacher_name: "Pilot Teacher",
          title: "Parent Portal Test Tutoring",
          subject: "English",
          description: "A safe, age-appropriate English tutoring offer for the pilot learner.",
          delivery_mode: "online",
          lesson_type: "individual",
          duration_minutes: 30,
          price_amount: 300,
          currency_code: "THB",
          package_lessons: 1,
          grade_levels: ["M1"],
          created_at: "2026-12-18T03:00:00.000Z",
        }]);
      }
      if (rpc === "list_learning_marketplace_eligible_students") {
        return reply([{
          organization_id: organizationId,
          organization_name: "Pilot School",
          student_user_id: student.id,
          student_name: student.name,
        }]);
      }
      if (rpc === "list_learning_marketplace_booking_requests") return reply(bookingRequests);
      if (rpc === "create_learning_marketplace_booking_request") {
        const input = request.postDataJSON();
        bookingRequests = [{
          id: "booking-request-1",
          offering_id: input.p_offering_id,
          organization_id: organizationId,
          teacher_user_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          teacher_name: "Pilot Teacher",
          offering_title: "Parent Portal Test Tutoring",
          requester_user_id: parent.authId,
          requester_name: "Pilot Parent",
          student_user_id: input.p_student_user_id,
          student_name: student.name,
          message: input.p_message,
          preferred_date: input.p_preferred_date,
          preferred_time: input.p_preferred_time,
          status: "requested",
          response_note: null,
          created_at: "2026-12-19T04:00:00.000Z",
        }];
        return reply("booking-request-1");
      }
      if (rpc === "list_learning_marketplace_teacher_organizations") return reply([]);
      if (rpc === "list_learning_marketplace_teacher_offerings") return reply([]);
      if (rpc === "list_learning_marketplace_teacher_availability") return reply([]);
      if (rpc === "list_learning_marketplace_public_availability") return reply([]);
      if (rpc === "list_learning_marketplace_teacher_profiles") return reply([]);
      if (rpc === "list_learning_marketplace_public_teacher_profiles") return reply([]);
      if (rpc === "list_learning_marketplace_profiles_for_review") return reply([]);
      if (rpc === "list_learning_marketplace_safety_reports") return reply([]);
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
      if (table === "learning_assignment_targets") {
        rows = [{ id: "target-1", assignment_id: gradedAssignmentId, student_user_id: student.id, class_group_id: null, status: "active", due_at: null }];
      }
      if (table === "learning_assignments") {
        rows = [{ id: gradedAssignmentId, title: "Speaking practice", due_at: null, available_from: null, status: "published" }];
      }
      if (table === "learning_assignment_progress") {
        rows = [{ assignment_id: gradedAssignmentId, status: "completed", completed_at: "2026-12-28T08:33:00.000Z", updated_at: "2026-12-28T08:33:00.000Z" }];
      }
      if (table === "learning_gradebook_entries") {
        rows = [{ assignment_id: gradedAssignmentId, score: 8, max_score: 10, percentage: 80, comment: "Good introduction. Keep practising!", recorded_at: "2026-12-28T08:33:00.000Z", status: "graded" }];
      }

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
    const attendanceHeading = page.getByRole("heading", { name: "Attendance (last 30 submitted sessions)" });
    const attendanceSection = attendanceHeading.locator("xpath=ancestor::section[1]");
    await expect(attendanceHeading).toBeVisible();
    await expect(attendanceSection.getByText("Submitted sessions", { exact: true })).toBeVisible();
    await expect(attendanceSection.getByText("Present", { exact: true })).toBeVisible();
    await expect(attendanceSection.getByText("Absent", { exact: true })).toBeVisible();
    await expect(attendanceSection.getByText("Late", { exact: true })).toBeVisible();
    await expect(attendanceSection.getByText("Excused", { exact: true })).toBeVisible();
    await expect(attendanceSection.getByText("3", { exact: true })).toBeVisible();
    await expect(attendanceSection.getByText("Present", { exact: true }).locator("xpath=../..").getByText("2", { exact: true })).toBeVisible();
    await expect(page.getByText("Practice accuracy")).toBeVisible();
    expect(runtimeErrors).toEqual([]);
  });

  test("shows graded assignment scores and feedback without presenting them as finalized term grades", async ({ page }) => {
    await signInParent(page);
    await expect(page.getByRole("heading", { name: student.name })).toBeVisible();
    await expect(page.getByText("No finalized grades")).toBeVisible();
    await expect(page.getByText("Speaking practice", { exact: true })).toBeVisible();
    await expect(page.getByText("Score: 8/10 · 80.0%")).toBeVisible();
    await expect(page.getByText("Teacher feedback: Good introduction. Keep practising!")).toBeVisible();
  });

  test("shows parent announcements and persists the read receipt", async ({ page }) => {
    await signInParent(page);
    await page.goto("/parent/announcements");
    await expect(page.getByRole("heading", { name: "School announcements" })).toBeVisible();
    await expect(page.getByText("Pilot school update")).toBeVisible();
    await expect(page.getByText(/unread/i).first()).toBeVisible();

    await page.getByRole("button", { name: /mark as read/i }).click();
    await expect(page.getByText(/read/i).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /mark as read/i })).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("Pilot school update")).toBeVisible();
    await expect(page.getByRole("button", { name: /mark as read/i })).toHaveCount(0);
    await expect(page.getByText(/0 unread/i)).toBeVisible();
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
  test("marks notifications as read and keeps the state after refresh", async ({ page }) => {
    await signInParent(page);
    await page.goto("/notifications");
    await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
    await expect(page.getByText("Child progress update")).toBeVisible();
    await expect(page.getByRole("button", { name: /mark all.*read/i })).toBeEnabled();

    await page.getByRole("button", { name: /mark all.*read/i }).click();
    await expect(page.getByRole("button", { name: /mark all.*read/i })).toBeDisabled();
    await page.reload();

    await expect(page.getByText("Child progress update")).toBeVisible();
    await expect(page.getByRole("button", { name: /mark all.*read/i })).toBeDisabled();
    await expect(page.getByRole("button", { name: /mark as read/i })).toHaveCount(0);
  });

  test("saves parent notification preferences across refresh", async ({ page }) => {
    await signInParent(page);
    await page.goto("/notifications");
    const preference = page.getByRole("checkbox", { name: /school announcements/i });
    await expect(preference).toBeChecked();
    await preference.click();
    await expect(page.getByRole("status")).toContainText(/saved/i);
    await page.reload();
    await expect(page.getByRole("checkbox", { name: /school announcements/i })).not.toBeChecked();
  });

  test("shows published school calendar events to a linked parent", async ({ page }) => {
    await signInParent(page);
    await page.goto("/calendar");
    await expect(page.getByRole("heading", { name: "Calendar events" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Parent portal calendar test" })).toBeVisible();
    await expect(page.getByText(/Published school event visible to linked parents/)).toBeVisible();
    await expect(page.getByText(/Create calendar event/)).toHaveCount(0);
  });

  test("allows a parent to submit a tutoring request for a linked learner", async ({ page }) => {
    await signInParent(page);
    await page.goto("/marketplace");
    await expect(page.getByRole("heading", { name: "Find the right teacher" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Parent Portal Test Tutoring" })).toBeVisible();

    const card = page.locator("article").filter({ has: page.getByRole("heading", { name: "Parent Portal Test Tutoring" }) });
    await card.getByLabel("Learner").selectOption(student.id);
    await card.getByLabel("Preferred date").fill("2026-12-22");
    await card.getByLabel("Preferred time").fill("16:00");
    await card.getByRole("button", { name: /request a lesson/i }).click();

    await expect(page.getByText("Booking requests")).toBeVisible();
    await expect(page.getByText("Requested", { exact: true })).toBeVisible();
    await expect(page.getByText(/Learner: Pilot Student/)).toBeVisible();
  });

  test("lets an existing invited parent request a sign-in link without creating a new account", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill(parent.email);
    await page.getByRole("button", { name: "Parent invited? Email me a sign-in link" }).click();
    await expect(page.getByRole("status")).toContainText(parent.email);
  });

  test("keeps the invitation callback accessible before parent portal access is granted", async ({ page }) => {
    await page.goto("/parent/invite");
    await expect(page.getByRole("alert")).toContainText("This invitation could not be opened");
    await expect(page.getByText("Access denied")).toHaveCount(0);
  });

  test("handles a missing parent invitation without changing account data", async ({ page }) => {
    await signInParent(page);
    await page.goto("/parent/invite");
    await expect(page.locator("[class*='border-red-200']")).toBeVisible();
    expect(await page.locator("body").innerText()).not.toContain("Invitation accepted");
  });

});
