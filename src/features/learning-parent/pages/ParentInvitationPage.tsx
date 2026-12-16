import { useEffect, useState } from "react";
import { useTranslation } from "@/core/i18n/useTranslation";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/core/infrastructure/supabase/client";
import { learningParentService } from "../services/learning-parent.service";

;

export default function ParentInvitationPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [status, setStatus] = useState<string>("parentInvitation.accepting");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let redirectTimer: number | undefined;

    async function accept() {
      
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;

        const session = data.session;
        const invitationId = session?.user?.user_metadata?.parent_invitation_id;

        if (!session || !invitationId) {
          if (active) {
            setError(t("parentInvitation.invalid"));
            setStatus("");
          }
          return;
        }

        await learningParentService.acceptInvitation(String(invitationId));
        if (active) {
          setStatus("parentInvitation.accepted");
          redirectTimer = window.setTimeout(() => {
            if (active) navigate("/parent", { replace: true });
          }, 500);
        }
      } catch (cause) {
        if (active) {
          setError(t("parentInvitation.failed"));
          setStatus("");
        }
      }
    }

    void accept();

    return () => {
      active = false;
      if (redirectTimer !== undefined) window.clearTimeout(redirectTimer);
    };
  }, [navigate, t]);

  return (
    <div className="mx-auto max-w-xl rounded-2xl border bg-white p-8 text-center">
      {status && <p className="font-semibold text-slate-900">{t(status)}</p>}
      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
    </div>
  );
}
