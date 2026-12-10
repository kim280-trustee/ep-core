import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { supabase } from "@/core/infrastructure/supabase/client";
import { learningParentService } from "../services/learning-parent.service";

export default function ParentInvitationPage() {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [status, setStatus] = useState("Accepting your parent invitation...");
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
            setError("This invitation could not be opened. Please use the invitation email link and sign in with the invited email address.");
            setStatus("");
          }
          return;
        }

        await learningParentService.acceptInvitation(String(invitationId));
        await refreshUser();
        if (active) {
          setStatus("Invitation accepted. Set a password for future sign-ins, or continue to the parent portal.");
          setAccepted(true);
        }
      } catch (cause) {
        if (active) {
          setError(errorMessage(cause));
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
      setPasswordError("The passwords do not match.");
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
      setPasswordError(errorMessage(cause));
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4 rounded-2xl border bg-white p-8">
      {status && <p className="text-center font-semibold text-slate-900">{status}</p>}
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}<p className="mt-3"><Link to="/login" className="font-semibold underline">Return to sign in</Link></p></div>}
      {accepted && !passwordSaved && <form onSubmit={(event) => void savePassword(event)} className="space-y-4">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">New password</span>
          <input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5" />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">Confirm password</span>
          <input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5" />
        </label>
        {passwordError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{passwordError}</p>}
        <button type="submit" disabled={savingPassword} className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{savingPassword ? "Saving password..." : "Set password"}</button>
        <button type="button" onClick={() => navigate("/parent", { replace: true })} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700">Continue without setting a password</button>
      </form>}
      {accepted && passwordSaved && <div className="space-y-4">
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Password set. You can now sign in with this email and password.</p>
        <button type="button" onClick={() => navigate("/parent", { replace: true })} className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white">Continue to Parent Portal</button>
      </div>}
    </div>
  );
}

function errorMessage(cause: unknown) {
  if (cause instanceof Error) return cause.message;
  if (cause && typeof cause === "object" && "message" in cause && typeof cause.message === "string") {
    return cause.message;
  }
  return "The invitation could not be accepted.";
}
