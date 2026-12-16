import { useEffect, useState } from "react";
import { getLanguage } from "@/core/i18n/i18n";
import { useTranslation } from "@/core/i18n/useTranslation";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/core/infrastructure/supabase/client";
import { learningParentService } from "../services/learning-parent.service";

const invitationCopy = {
  en: {
    accepting: "Accepting your parent invitation...",
    invalid: "This invitation could not be opened. Please use the invitation email link and sign in with the invited email address.",
    accepted: "Invitation accepted. Redirecting to the parent portal...",
    failed: "The invitation could not be accepted.",
  },
  th: {
    accepting: "กำลังยืนยันคำเชิญผู้ปกครอง...",
    invalid: "ไม่สามารถเปิดคำเชิญนี้ได้ โปรดใช้ลิงก์จากอีเมลคำเชิญและเข้าสู่ระบบด้วยอีเมลที่ได้รับเชิญ",
    accepted: "ยอมรับคำเชิญแล้ว กำลังไปยังพอร์ทัลผู้ปกครอง...",
    failed: "ไม่สามารถยอมรับคำเชิญได้",
  },
} as const;

export default function ParentInvitationPage() {
  const navigate = useNavigate();
  const { language } = useTranslation();
  const copy = invitationCopy[language === "th" ? "th" : "en"];
  const [status, setStatus] = useState<string>(copy.accepting);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let redirectTimer: number | undefined;

    async function accept() {
      const currentCopy = invitationCopy[getLanguage()];
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;

        const session = data.session;
        const invitationId = session?.user?.user_metadata?.parent_invitation_id;

        if (!session || !invitationId) {
          if (active) {
            setError(currentCopy.invalid);
            setStatus("");
          }
          return;
        }

        await learningParentService.acceptInvitation(String(invitationId));
        if (active) {
          setStatus(currentCopy.accepted);
          redirectTimer = window.setTimeout(() => {
            if (active) navigate("/parent", { replace: true });
          }, 500);
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : currentCopy.failed);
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
    <div className="mx-auto max-w-xl rounded-2xl border bg-white p-8 text-center">
      {status && <p className="font-semibold text-slate-900">{status}</p>}
      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
    </div>
  );
}
