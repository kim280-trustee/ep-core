import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { learningEnrollmentService } from "@/features/learning-enrollment";
import { useAuth } from "@/core/auth";
import { getLanguage } from "@/core/i18n/i18n";
import { supabase } from "@/core/infrastructure/supabase/client";

const invitationCopy = {
  en: {
    accepting: "Accepting your student invitation…",
    invalid: "This invitation could not be opened. Use the invitation email link and sign in with the invited email address.",
    accepted: "Invitation accepted. Your class enrollment is complete. Redirecting to the student workspace…",
    failed: "The invitation could not be accepted.",
    openWorkspace: "Open student workspace",
  },
  th: {
    accepting: "กำลังยืนยันคำเชิญนักเรียน…",
    invalid: "ไม่สามารถเปิดคำเชิญนี้ได้ โปรดใช้ลิงก์จากอีเมลคำเชิญและเข้าสู่ระบบด้วยอีเมลที่ได้รับเชิญ",
    accepted: "ยอมรับคำเชิญแล้ว การลงทะเบียนเข้าชั้นเรียนเสร็จสมบูรณ์ กำลังไปยังพื้นที่ทำงานของนักเรียน…",
    failed: "ไม่สามารถยอมรับคำเชิญได้",
    openWorkspace: "ไปยังพื้นที่ทำงานของนักเรียน",
  },
} as const;

export default function StudentInvitationPage() {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [status, setStatus] = useState<string>(invitationCopy[getLanguage()].accepting);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let redirectTimer: number | undefined;

    async function accept() {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        const session = data.session;
        const invitationId = session?.user?.user_metadata?.student_invitation_id;

        if (!session || !invitationId) {
          if (active) {
            setError(invitationCopy[getLanguage()].invalid);
            setStatus("");
          }
          return;
        }

        const acceptedProfileId = await learningEnrollmentService.acceptStudentInvitation(String(invitationId));
        if (!acceptedProfileId) throw new Error(invitationCopy[getLanguage()].failed);

        // The RPC creates the E&P profile and active class membership. Refresh
        // the global identity before entering the protected student workspace.
        const authenticatedUser = await refreshUser();
        if (!authenticatedUser) {
          throw new Error("Your invitation was accepted, but your student profile could not be loaded. Please sign in again.");
        }

        if (active) {
          setStatus(invitationCopy[getLanguage()].accepted);
          redirectTimer = window.setTimeout(() => {
            if (active) navigate("/student", { replace: true });
          }, 500);
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : invitationCopy[getLanguage()].failed);
          setStatus("");
        }
      }
    }

    void accept();
    return () => {
      active = false;
      if (redirectTimer !== undefined) window.clearTimeout(redirectTimer);
    };
  }, [navigate]);

  return (
    <main className="mx-auto max-w-xl space-y-4 rounded-2xl border border-slate-200 bg-white p-8 text-center">
      {status && <p className="font-semibold text-slate-900">{status}</p>}
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}<p className="mt-3"><Link to="/student" className="underline">{invitationCopy[getLanguage()].openWorkspace}</Link></p></div>}
    </main>
  );
}
