import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { supabase } from "@/core/infrastructure/supabase/client";
import { useTranslation } from "@/core/i18n/useTranslation";
import { learningParentService } from "../services/learning-parent.service";

const copy = {
  en: {
    accepting: "Accepting your parent invitation...",
    invalid: "This invitation could not be opened. Please use the invitation email link and sign in with the invited email address.",
    accepted: "Invitation accepted. Set a password for future sign-ins, or continue to the parent portal.",
    mismatch: "The passwords do not match.",
    saving: "Saving password...",
    setPassword: "Set password",
    continueWithout: "Continue without setting a password",
    passwordSet: "Password set. You can now sign in with this email and password.",
    continue: "Continue to Parent Portal",
    returnSignIn: "Return to sign in",
    fallbackError: "The invitation could not be accepted. Please try again or contact your school.",
    passwordError: "The password could not be saved. Please try again.",
    newPassword: "New password",
    confirmPassword: "Confirm password",
  },
  th: {
    accepting: "กำลังยืนยันคำเชิญผู้ปกครอง...",
    invalid: "ไม่สามารถเปิดคำเชิญนี้ได้ โปรดใช้ลิงก์จากอีเมลคำเชิญและเข้าสู่ระบบด้วยอีเมลที่ได้รับคำเชิญ",
    accepted: "ยืนยันคำเชิญเรียบร้อยแล้ว คุณสามารถตั้งรหัสผ่านสำหรับการเข้าสู่ระบบครั้งต่อไป หรือไปยังพอร์ทัลผู้ปกครองได้ทันที",
    mismatch: "รหัสผ่านทั้งสองช่องไม่ตรงกัน",
    saving: "กำลังบันทึกรหัสผ่าน...",
    setPassword: "ตั้งรหัสผ่าน",
    continueWithout: "ดำเนินการต่อโดยไม่ตั้งรหัสผ่าน",
    passwordSet: "ตั้งรหัสผ่านเรียบร้อยแล้ว คุณสามารถเข้าสู่ระบบด้วยอีเมลและรหัสผ่านนี้ได้",
    continue: "ไปยังพอร์ทัลผู้ปกครอง",
    returnSignIn: "กลับไปเข้าสู่ระบบ",
    fallbackError: "ไม่สามารถยืนยันคำเชิญได้ โปรดลองอีกครั้งหรือติดต่อโรงเรียน",
    passwordError: "ไม่สามารถบันทึกรหัสผ่านได้ โปรดลองอีกครั้ง",
    newPassword: "รหัสผ่านใหม่",
    confirmPassword: "ยืนยันรหัสผ่าน",
  },
} as const;

export default function ParentInvitationPage() {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const { changeLanguage } = useTranslation();
  const [language, setPreferredLanguage] = useState<"en" | "th">("en");
  const t = copy[language];
  const [status, setStatus] = useState<string>(copy.en.accepting);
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
      let preferredLanguage: "en" | "th" = "en";
      try {
        const savedLanguage = await learningParentService.getLanguagePreference();
        preferredLanguage = savedLanguage === "th" ? "th" : "en";
        setPreferredLanguage(preferredLanguage);
        changeLanguage(preferredLanguage);
      } catch {
        // Keep English when no parent language preference is available yet.
      }
      setStatus(copy[preferredLanguage].accepting);
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;

        const session = data.session;
        const invitationId = session?.user?.user_metadata?.parent_invitation_id;

        if (!session || !invitationId) {
          if (active) {
            setError(copy[preferredLanguage].invalid);
            setStatus("");
          }
          return;
        }

        await learningParentService.acceptInvitation(String(invitationId));
        await refreshUser();
        if (active) {
          setStatus(copy[preferredLanguage].accepted);
          setAccepted(true);
        }
      } catch {
        if (active) {
          setError(copy[preferredLanguage].fallbackError);
          setStatus("");
        }
      }
    }

    void accept();

    return () => {
      active = false;
    };
  }, [refreshUser, changeLanguage]);

  async function savePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError("");
    if (password !== confirmPassword) {
      setPasswordError(t.mismatch);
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
      setPasswordError(t.passwordError);
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4 rounded-2xl border bg-white p-8">
      {status && <p role="status" className="text-center font-semibold text-slate-900">{status}</p>}
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}<p className="mt-3"><Link to="/login" className="font-semibold underline">{t.returnSignIn}</Link></p></div>}
      {accepted && !passwordSaved && <form onSubmit={(event) => void savePassword(event)} className="space-y-4">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.newPassword}</span>
          <input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5" />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.confirmPassword}</span>
          <input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5" />
        </label>
        {passwordError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{passwordError}</p>}
        <button type="submit" disabled={savingPassword} className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{savingPassword ? t.saving : t.setPassword}</button>
        <button type="button" onClick={() => navigate("/parent", { replace: true })} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700">{t.continueWithout}</button>
      </form>}
      {accepted && passwordSaved && <div className="space-y-4">
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{t.passwordSet}</p>
        <button type="button" onClick={() => navigate("/parent", { replace: true })} className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white">{t.continue}</button>
      </div>}
    </div>
  );
}
