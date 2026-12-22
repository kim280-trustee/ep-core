import { useEffect, useState } from "react";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/core/infrastructure/supabase/client";
import { learningParentService } from "../services/learning-parent.service";

export default function ParentInvitationPage() {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const { t } = useTranslation();
  const [status, setStatus] = useState("parentInvitation.accepting");
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    let active = true;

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
        const refreshedUser = await refreshUser();
        if (!refreshedUser || refreshedUser.authUserId !== session.user.id) {
          throw new Error("Parent profile could not be refreshed after invitation acceptance");
        }

        if (active) {
          setStatus("parentInvitation.acceptedSetPassword");
          setAccepted(true);
        }
      } catch {
        if (active) {
          setError(t("parentInvitation.failed"));
          setStatus("");
        }
      }
    }

    void accept();
    return () => {
      active = false;
    };
  }, [refreshUser, t]);

  async function savePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError("");

    if (password.length < 8) {
      setPasswordError(t("parentInvitation.passwordTooShort"));
      return;
    }
    if (password !== confirmPassword) {
      setPasswordError(t("parentInvitation.passwordMismatch"));
      return;
    }

    setSavingPassword(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setPasswordSaved(true);
      setPassword("");
      setConfirmPassword("");
    } catch {
      setPasswordError(t("parentInvitation.passwordFailed"));
    } finally {
      setSavingPassword(false);
    }
  }

  function continueToParent() {
    navigate("/parent", { replace: true });
  }

  return (
    <main className="mx-auto max-w-xl space-y-4 rounded-2xl border border-slate-200 bg-white p-8">
      <h1 className="text-xl font-semibold text-slate-900">{t("parentInvitation.title")}</h1>
      {status && <p role="status" className="font-medium text-slate-700">{t(status)}</p>}
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}

      {accepted && !passwordSaved && (
        <form onSubmit={(event) => void savePassword(event)} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t("parentInvitation.newPassword")}</span>
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t("parentInvitation.confirmPassword")}</span>
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5"
            />
          </label>
          {passwordError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{passwordError}</p>}
          <button type="submit" disabled={savingPassword} className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
            {savingPassword ? t("parentInvitation.savingPassword") : t("parentInvitation.setPassword")}
          </button>
          <button type="button" onClick={continueToParent} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700">
            {t("parentInvitation.continueWithoutPassword")}
          </button>
        </form>
      )}

      {accepted && passwordSaved && (
        <div className="space-y-4">
          <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{t("parentInvitation.passwordSaved")}</p>
          <button type="button" onClick={continueToParent} className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white">
            {t("parentInvitation.continueToPortal")}
          </button>
        </div>
      )}
    </main>
  );
}
