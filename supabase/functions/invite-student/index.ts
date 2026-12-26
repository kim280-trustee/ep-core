import { withSupabase } from "npm:@supabase/server";

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method !== "POST") {
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    }

    let invitationId = "";
    try {
      const body = await req.json();
      const requestedInvitationId = String(body.invitationId ?? "").trim();
      let studentEmail = String(body.studentEmail ?? "").trim().toLowerCase();
      let studentName = String(body.studentName ?? "").trim();

      const appUrl = Deno.env.get("APP_URL");
      if (!appUrl) throw new Error("APP_URL is not configured for student invitations.");
      const parsedAppUrl = new URL(appUrl);
      if (parsedAppUrl.protocol !== "https:" && parsedAppUrl.hostname !== "localhost") {
        throw new Error("APP_URL must use HTTPS outside local development.");
      }
      const redirectTo = new URL("/student/invite", parsedAppUrl.origin).toString();

      if (requestedInvitationId) {
        const { data: invitation, error: invitationError } = await ctx.supabase
          .from("learning_student_invitations")
          .select("id, student_email, student_name, status, expires_at")
          .eq("id", requestedInvitationId)
          .maybeSingle();
        if (invitationError) throw invitationError;
        if (!invitation || invitation.status !== "pending") {
          throw new Error("This student invitation is no longer pending. Create a new invitation.");
        }
        if (new Date(invitation.expires_at).getTime() <= Date.now()) {
          throw new Error("This student invitation has expired. Create a new invitation.");
        }
        invitationId = invitation.id;
        studentEmail = String(invitation.student_email).trim().toLowerCase();
        studentName = String(invitation.student_name).trim();
      } else {
        const organizationId = String(body.organizationId ?? "").trim();
        const classGroupId = String(body.classGroupId ?? "").trim();
        if (!organizationId || !classGroupId || !studentName || !studentEmail) {
          return Response.json({ error: "School, class, student name, and email are required" }, { status: 400 });
        }
        if (studentName.length > 120 || !/^\S+@\S+\.\S+$/.test(studentEmail) || studentEmail.length > 254) {
          return Response.json({ error: "Enter a valid student name and email address" }, { status: 400 });
        }

        const { data, error } = await ctx.supabase.rpc("create_learning_student_invitation", {
          p_organization_id: organizationId,
          p_class_group_id: classGroupId,
          p_student_email: studentEmail,
          p_student_name: studentName,
        });
        if (error) throw error;
        invitationId = String(data ?? "");
        if (!invitationId) throw new Error("The school invitation could not be created.");
      }

      const { error: inviteError } = await ctx.supabaseAdmin.auth.admin.inviteUserByEmail(studentEmail, {
        data: {
          name: studentName,
          student_invitation_id: invitationId,
        },
        redirectTo,
      });

      let deliveryMethod: "invitation" | "magic_link" = "invitation";
      if (inviteError) {
        const isExistingAccount =
          inviteError.code === "email_exists" ||
          /already been registered|already registered|user already exists/i.test(inviteError.message);

        if (isExistingAccount) {
          // A previous invite attempt may have created the Auth user before
          // email delivery failed. Reuse that account; never create a second
          // Auth user or a second school invitation.
          const { data: usersPage, error: listUsersError } =
            await ctx.supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
          if (listUsersError) throw listUsersError;

          const existingUser = usersPage.users.find(
            (user) => user.email?.toLowerCase() === studentEmail,
          );
          if (!existingUser) {
            throw new Error("Supabase reported an existing account, but it could not be located safely.");
          }

          const existingMetadata =
            existingUser.user_metadata && typeof existingUser.user_metadata === "object"
              ? existingUser.user_metadata
              : {};
          const { error: metadataError } = await ctx.supabaseAdmin.auth.admin.updateUserById(
            existingUser.id,
            {
              user_metadata: {
                ...existingMetadata,
                name: studentName,
                student_invitation_id: invitationId,
              },
            },
          );
          if (metadataError) throw metadataError;

          // Existing Auth users cannot receive inviteUserByEmail again.
          // Send a sign-in magic link to the same account instead.
          const { error: magicLinkError } = await ctx.supabase.auth.signInWithOtp({
            email: studentEmail,
            options: {
              shouldCreateUser: false,
              emailRedirectTo: redirectTo,
            },
          });
          if (magicLinkError) throw magicLinkError;
          deliveryMethod = "magic_link";
        } else {
          console.error("invite-student email delivery failed", {
            code: inviteError.code ?? null,
            status: inviteError.status ?? null,
            message: inviteError.message,
          });
          // Preserve the pending record so email delivery can be retried without
          // creating a duplicate invitation or losing the admission audit trail.
          return Response.json({
            error: `The invitation was recorded, but Supabase could not send the email: ${inviteError.message}`,
            invitationId,
            sent: false,
            retryable: true,
          }, { status: 502 });
        }
      }

      const { error: deliveryUpdateError } = await ctx.supabaseAdmin
        .from("learning_student_invitations")
        .update({ email_sent_at: new Date().toISOString() })
        .eq("id", invitationId);
      if (deliveryUpdateError) {
        // The email is already sent; do not report a false delivery failure.
        console.error("invite-student delivery marker update failed", {
          code: deliveryUpdateError.code ?? null,
          message: deliveryUpdateError.message,
        });
      }

      return Response.json({ invitationId, sent: true, deliveryMethod });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Student invitation failed";
      console.error("invite-student request failed", { message });
      return Response.json({
        error: message,
        ...(invitationId ? { invitationId, sent: false, retryable: true } : {}),
      }, { status: 400 });
    }
  }),
};
