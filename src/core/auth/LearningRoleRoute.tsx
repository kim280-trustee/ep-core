import { useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";

import { hasLearningAccess, type LearningAudience } from "./learning-portal-access";
import { useAuth } from "./useAuth";

type AccessState = "checking" | "allowed" | "denied" | "error";

interface Props {
  children: ReactNode;
  role: LearningAudience;
}

const roleLabels: Record<LearningAudience, string> = {
  student: "an active student membership",
  teacher: "an active teacher membership",
  parent: "an active parent link",
  "school-admin": "the school administration permission",
};

export function LearningRoleRoute({ children, role }: Props) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const [result, setResult] = useState<{ key: string; access: Exclude<AccessState, "checking"> } | null>(null);
  const [retry, setRetry] = useState(0);
  const requestKey = user ? `${user.id}:${role}:${retry}` : null;
  const access = requestKey && result?.key === requestKey ? result.access : "checking";

  useEffect(() => {
    if (loading || !user) return;

    let active = true;
    const key = `${user.id}:${role}:${retry}`;
    void hasLearningAccess(user.id, role)
      .then((allowed) => {
        if (active) setResult({ key, access: allowed ? "allowed" : "denied" });
      })
      .catch(() => {
        if (active) setResult({ key, access: "error" });
      });

    return () => {
      active = false;
    };
  }, [loading, user, role, retry]);

  if (loading || (user && access === "checking")) {
    return (
      <div className="flex min-h-screen items-center justify-center" role="status" aria-live="polite">
        Checking your access...
      </div>
    );
  }

  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }

  if (access === "denied") {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <section className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-semibold text-slate-900">Access denied</h1>
          <p className="mt-2 text-sm text-slate-600">
            This page requires {roleLabels[role]}. Your account does not currently have that access.
          </p>
          <Link className="mt-5 inline-flex font-medium text-blue-700 hover:underline" to="/login">
            Return to sign in
          </Link>
        </section>
      </main>
    );
  }

  if (access === "error") {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <section className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-semibold text-slate-900">Access could not be verified</h1>
          <p className="mt-2 text-sm text-slate-600">
            We could not verify your Learning permissions. No protected page content has been displayed.
          </p>
          <button
            className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
            onClick={() => setRetry((value) => value + 1)}
            type="button"
          >
            Try again
          </button>
        </section>
      </main>
    );
  }

  return <>{children}</>;
}
