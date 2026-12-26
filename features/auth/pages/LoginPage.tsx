import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { authService, useAuth } from "@/core/auth";
import type { LoginDestination } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";

interface LoginLocationState {
  from?: string;
}

const PORTAL_DETAILS: Record<LoginDestination, { title: string; description: string }> = {
  "/teacher": { title: "auth.login.teacherTitle", description: "auth.login.teacherDescription" },
  "/learning": { title: "auth.login.studentTitle", description: "auth.login.studentDescription" },
  "/parent": { title: "auth.login.parentTitle", description: "auth.login.parentDescription" },
  "/school-admin": { title: "auth.login.adminTitle", description: "auth.login.adminDescription" },
};

function isPathWithin(path: string | undefined, root: string): path is string {
  return path === root || Boolean(path?.startsWith(`${root}/`));
}

function getDestinationPath(destination: LoginDestination, requestedPath?: string) {
  return isPathWithin(requestedPath, destination) ? requestedPath : destination;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { refreshUser } = useAuth();

  // Supabase can complete a one-time email sign-in while the browser returns
  // to the generic login URL (for example, when an email template or redirect
  // allow-list overrides the requested path). An invitation-tagged session
  // must resume onboarding, not leave a profile-less student at the login form.
  useEffect(() => {
    let active = true;

    void authService.getSession().then((session) => {
      if (
        active &&
        session?.user.user_metadata?.student_invitation_id
      ) {
        navigate("/student/invite", { replace: true });
      }
    }).catch(() => {
      // Keep the normal login page available if session restoration fails.
    });

    return () => {
      active = false;
    };
  }, [navigate]);
  const { t, language, changeLanguage } = useTranslation();
  const locationState = location.state as LoginLocationState | null;
  const requestedPath = locationState?.from;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [availablePortals, setAvailablePortals] = useState<LoginDestination[]>([]);

  async function handleLogin(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;

    const normalizedEmail = email.trim();
    if (!normalizedEmail || !password) {
      setError(t("auth.login.credentialsRequired"));
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");
    let sessionEstablished = false;

    try {
      const { error: signInError } = await authService.signIn(normalizedEmail, password);
      if (signInError) throw signInError;

      const session = await authService.getSession();
      if (!session?.user) {
        throw new Error("auth.login.sessionFailed");
      }
      sessionEstablished = true;

      const destinations = await authService.getLoginDestinations(session.user.id);
      if (destinations.length === 0) {
        await authService.signOut();
        sessionEstablished = false;
        await refreshUser();
        throw new Error(
          "auth.login.noLearningAccess",
        );
      }

      const refreshedUser = await refreshUser();
      if (!refreshedUser || refreshedUser.authUserId !== session.user.id) {
        throw new Error(
          "auth.login.profileFailed",
        );
      }

      if (destinations.length > 1) {
        setAvailablePortals(destinations);
      } else {
        navigate(getDestinationPath(destinations[0], requestedPath), { replace: true });
      }
    } catch (err) {
      if (sessionEstablished) {
        try {
          await authService.signOut();
          await refreshUser();
        } catch {
          // Keep the original authentication/authorization error visible.
        }
      }
      const message = err instanceof Error ? err.message : "";
      setError(message.startsWith("auth.login.") ? t(message) : t("auth.login.failed"));
    } finally {
      setLoading(false);
    }
  }

  async function handleStudentInvitationSignInLink() {
    const invitedEmail = email.trim();
    if (!invitedEmail) {
      setError(t("auth.login.invitationEmailRequired"));
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");
    try {
      const { error: linkError } = await authService.requestInvitationSignInLink(
        invitedEmail,
        `${window.location.origin}/student/invite`,
      );
      if (linkError) throw linkError;
      setNotice(t("auth.login.invitationLinkSent").replace("{email}", invitedEmail));
    } catch {
      setError(t("auth.login.invitationLinkFailed"));
    } finally {
      setLoading(false);
    }
  }

  async function handleInvitationSignInLink() {
    const invitedEmail = email.trim();
    if (!invitedEmail) {
      setError(t("auth.login.invitationEmailRequired"));
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");
    try {
      const { error: linkError } = await authService.requestInvitationSignInLink(
        invitedEmail,
        `${window.location.origin}/parent/invite`,
      );
      if (linkError) throw linkError;
      setNotice(t("auth.login.invitationLinkSent").replace("{email}", invitedEmail));
    } catch {
      setError(t("auth.login.invitationLinkFailed"));
    } finally {
      setLoading(false);
    }
  }

  function handlePortalSelection(destination: LoginDestination) {
    if (!availablePortals.includes(destination)) return;
    navigate(getDestinationPath(destination, requestedPath), { replace: true });
  }

  async function handlePortalSignOut() {
    setLoading(true);
    setError("");
    setNotice("");
    try {
      await authService.signOut();
      await refreshUser();
      setAvailablePortals([]);
      setPassword("");
    } catch {
      setError(t("auth.login.signOutFailed"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
      <label className="absolute right-4 top-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"><span>{t("auth.login.language")}</span><select aria-label={t("auth.login.language")} value={language} onChange={(event) => changeLanguage(event.target.value as "en" | "th")} className="bg-transparent font-semibold outline-none"><option value="en">English</option><option value="th">ไทย</option></select></label>
      {availablePortals.length > 1 ? (
        <section
          aria-labelledby="portal-selection-title"
          className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
        >
          <div>
            <p className="text-sm font-bold tracking-wide text-slate-500">{t("auth.login.brand")}</p>
            <h1 id="portal-selection-title" className="mt-2 text-2xl font-bold text-slate-950">
              {t("auth.login.choosePortal")}
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {t("auth.login.choosePortalDescription")}
            </p>
            <p className="mt-2 text-sm font-medium text-slate-700">{email.trim()}</p>
          </div>

          <div className="space-y-3">
            {availablePortals.map((destination) => (
              <button
                key={destination}
                type="button"
                onClick={() => handlePortalSelection(destination)}
                className="w-full rounded-xl border border-slate-200 p-4 text-left transition hover:border-slate-500 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300"
              >
                <span className="block text-base font-semibold text-slate-900">
                  {t(PORTAL_DETAILS[destination].title)}
                </span>
                <span className="mt-1 block text-sm leading-5 text-slate-600">
                  {t(PORTAL_DETAILS[destination].description)}
                </span>
              </button>
            ))}
          </div>

          {error && (
            <div role="alert" aria-live="assertive" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handlePortalSignOut}
            disabled={loading}
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? t("auth.login.signingOut") : t("auth.login.signOut")}
          </button>
        </section>
      ) : (
        <form
          onSubmit={handleLogin}
          aria-busy={loading}
          className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
        >
          <div>
            <p className="text-sm font-bold tracking-wide text-slate-500">E&P TECHNOLOGIES</p>
            <h1 className="mt-2 text-2xl font-bold text-slate-950">{t("auth.login.title")}</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {t("auth.login.description")}
            </p>
          </div>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t("auth.login.email")}</span>
            <input
              type="email"
              name="email"
              placeholder={t("auth.login.emailPlaceholder")}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              required
              disabled={loading}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t("auth.login.password")}</span>
            <input
              type="password"
              name="password"
              placeholder={t("auth.login.passwordPlaceholder")}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              required
              disabled={loading}
            />
          </label>

          {error && (
            <div role="alert" aria-live="assertive" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}
          {notice && (
            <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              {notice}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? t("auth.login.submitting") : t("auth.login.submit")}
          </button>

          <button
            type="button"
            onClick={() => void handleInvitationSignInLink()}
            disabled={loading || !email.trim()}
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t("auth.login.parentInvitationLink")}
          </button>

          <button
            type="button"
            onClick={() => void handleStudentInvitationSignInLink()}
            disabled={loading || !email.trim()}
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {language === "th" ? "ได้รับเชิญเป็นนักเรียน? ส่งลิงก์เข้าสู่ระบบให้ฉัน" : "Student invited? Email me a sign-in link"}
          </button>

          <p className="text-center text-sm leading-5 text-slate-500">
            {t("auth.login.accountHelp")}
          </p>
        </form>
      )}
    </div>
  );
}
