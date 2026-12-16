import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { getLanguage } from "@/core/i18n/i18n";
import { useTranslation } from "@/core/i18n/useTranslation";
import { supabase } from "@/core/infrastructure/supabase/client";
import { learningParentService } from "../services/learning-parent.service";

const invitationCopy = {
  en: {
    accepting: "Accepting your parent invitation...",
    invalid: "This invitation could not be opened. Please use the invitation email link and sign in with the invited email address.",
    accepted: "Invitation accepted. Set a password for future sign-ins, or continue to the parent portal.",
    passwordMismatch: "The passwords do not match.",
    returnToSignIn: "Return to sign in",
    newPassword: "New password",
    confirmPassword: "Confirm password",
    savingPassword: "Saving password...",
    setPassword: "Set password",
    continueWithoutPassword: "Continue without setting a password",
    passwordSet: "Password set. You can now sign in with this email and password.",
    continueToPortal: "Continue to Parent Portal",
    acceptFailed: "The invitation could not be accepted.",
  },
  th: {
    accepting: "กำลังยืนยันคำเชิญผู้ปกครอง...",
    invalid: "ไม่สามารถเปิดคำเชิญนี้ได้ โปรดใช้ลิงก์จากอีเมลคำเชิญและเข้าสู่ระบบด้วยอีเมลที่ได้รับเชิญ",
    accepted: "ยอมรับคำเชิญแล้ว ตั้งรหัสผ่านสำหรับการเข้าสู่ระบบครั้งต่อไป หรือไปยังพอร์ทัลผู้ปกครอง",
    passwordMismatch: "รหัสผ่านทั้งสองช่องไม่ตรงกัน",
    returnToSignIn: "กลับไปเข้าสู่ระบบ",
    newPassword: "รหัสผ่านใหม่",
    confirmPassword: "ยืนยันรหัสผ่าน",
    savingPassword: "กำลังบันทึกรหัสผ่าน...",
    setPassword: "ตั้งรหัสผ่าน",
    continueWithoutPassword: "ดำเนินการต่อโดยไม่ตั้งรหัสผ่าน",
    passwordSet: "ตั้งรหัสผ่านแล้ว คุณสามารถเข้าสู่ระบบด้วยอีเมลและรหัสผ่านนี้ได้",
    continueToPortal: "ไปยังพอร์ทัลผู้ปกครอง",
    acceptFailed: "ไม่สามารถยอมรับคำเชิญได้",
  },
} as const;

export default function ParentInvitationPage() {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const { language } = useTranslation();
  const copy = invitationCopy[language === "th" ? "th" : "en"];
  const [status, setStatus] = useState<string>(copy.accepting);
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
        await refreshUser();
        if (active) {
          setStatus(currentCopy.accepted);
          setAccepted(true);
        }
      } catch (cause) {
        if (active) {
          setError(errorMessage(cause, currentCopy.acceptFailed));
          setStatus("");
        }
      }
    }

    void accept();

    return () => {
      active = false;
    };
  }, [refreshUser]);

  async function savePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError("");
    if (password !== confirmPassword) {
      setPasswordError(copy.passwordMismatch);
      return;
    }

    setSavingPassword(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setPasswordSaved(true);
      setPassword("");
      setConfirmPassword("");
    } catch (cause) {
      setPasswordError(errorMessage(cause, copy.acceptFailed));
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4 rounded-2xl border bg-white p-8">
      {status && <p className="text-center font-semibold text-slate-900">{status}</p>}
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}<p className="mt-3"><Link to="/login" className="font-semibold underline">{copy.returnToSignIn}</Link></p></div>}
      {accepted && !passwordSaved && <form onSubmit={(event) => void savePassword(event)} className="space-y-4">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{copy.newPassword}</span>
          <input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5" />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{copy.confirmPassword}</span>
          <input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5" />
        </label>
        {passwordError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{passwordError}</p>}
        <button type="submit" disabled={savingPassword} className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{savingPassword ? copy.savingPassword : copy.setPassword}</button>
        <button type="button" onClick={() => navigate("/parent", { replace: true })} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700">{copy.continueWithoutPassword}</button>
      </form>}
      {accepted && passwordSaved && <div className="space-y-4">
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{copy.passwordSet}</p>
        <button type="button" onClick={() => navigate("/parent", { replace: true })} className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white">{copy.continueToPortal}</button>
      </div>}
    </div>
  );
}

function errorMessage(cause: unknown, fallback: string) {
  if (cause instanceof Error && cause.message) return cause.message;
  if (cause && typeof cause === "object" && "message" in cause && typeof cause.message === "string") {
    return cause.message;
  }
  return fallback;
}
