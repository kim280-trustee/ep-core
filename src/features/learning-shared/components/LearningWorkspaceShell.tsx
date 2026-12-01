import { useState, type ReactNode } from "react";
import { LogOut, Menu, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { authService, useAuth, type LoginDestination } from "@/core/auth";
import { LearningLanguageSelector } from "./LearningLanguageSelector";

export type LearningWorkspaceRole = "student" | "teacher" | "parent" | "school-admin";

interface Props {
  role: LearningWorkspaceRole;
  navigation: ReactNode;
  children: ReactNode;
}

const PORTALS: Array<{ path: LoginDestination; label: string }> = [
  { path: "/learning", label: "Student Portal" },
  { path: "/teacher", label: "Teacher Portal" },
  { path: "/parent", label: "Parent Portal" },
  { path: "/school-admin", label: "School Admin Portal" },
];

const ROLE_LABELS: Record<LearningWorkspaceRole, string> = {
  student: "Student Portal",
  teacher: "Teacher Portal",
  parent: "Parent Portal",
  "school-admin": "School Admin Portal",
};

const ROLE_PATHS: Record<LearningWorkspaceRole, LoginDestination> = {
  student: "/learning",
  teacher: "/teacher",
  parent: "/parent",
  "school-admin": "/school-admin",
};

export function LearningWorkspaceShell({ role, navigation, children }: Props) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const destinationsQuery = useQuery({
    queryKey: ["learning", "portal-destinations", user?.authUserId],
    queryFn: () => authService.getLoginDestinations(user!.authUserId),
    enabled: Boolean(user?.authUserId),
    staleTime: 60_000,
    retry: 1,
  });

  const availablePortals = (destinationsQuery.data ?? []).filter((path) =>
    PORTALS.some((portal) => portal.path === path),
  );

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError("");
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : "We could not sign you out. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  };

  const switchPortal = (path: string) => {
    if (!availablePortals.includes(path as LoginDestination)) return;
    setMobileOpen(false);
    navigate(path, { replace: true });
  };

  const portalSelector = availablePortals.length > 1 ? (
    <label className="ep-learning-portal-switch">
      <span>Switch portal</span>
      <select
        aria-label="Switch portal"
        value={ROLE_PATHS[role]}
        onChange={(event) => switchPortal(event.target.value)}
      >
        {PORTALS.filter((portal) => availablePortals.includes(portal.path)).map((portal) => (
          <option key={portal.path} value={portal.path}>{portal.label}</option>
        ))}
      </select>
    </label>
  ) : null;

  const sidebar = (
    <div className="ep-learning-sidebar-inner">
      <div className="ep-learning-brand">
        <div className="ep-learning-brand-mark" aria-hidden="true">E&amp;P</div>
        <div className="min-w-0">
          <p className="ep-learning-brand-name">E&amp;P Learning</p>
          <p className="ep-learning-brand-role">{ROLE_LABELS[role]}</p>
        </div>
      </div>
      {portalSelector ? (
        <div className="px-4 pt-4">{portalSelector}</div>
      ) : destinationsQuery.isError ? (
        <div className="mx-4 mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3" role="alert" aria-live="polite">
          <p className="text-xs font-semibold text-amber-900">Portal access could not be checked.</p>
          <p className="mt-1 text-xs text-amber-800">Your current workspace remains protected. Retry to check your other available portals.</p>
          <button
            type="button"
            onClick={() => void destinationsQuery.refetch()}
            disabled={destinationsQuery.isFetching}
            className="mt-2 text-xs font-semibold text-amber-950 underline underline-offset-2 disabled:opacity-50"
          >
            {destinationsQuery.isFetching ? "Checking..." : "Retry portal check"}
          </button>
        </div>
      ) : destinationsQuery.isPending ? (
        <p className="px-5 pt-4 text-xs text-slate-500" role="status">Checking available portals...</p>
      ) : (
        <p className="px-5 pt-4 text-xs text-slate-500">No additional portals are currently linked to this account.</p>
      )}
      <div
        className="ep-learning-sidebar-navigation"
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("a")) setMobileOpen(false);
        }}
      >
        {navigation}
      </div>
      <div className="ep-learning-sidebar-account">
        <p className="truncate text-sm font-semibold text-slate-900">{user?.name || "Learning user"}</p>
        <p className="mt-1 truncate text-xs text-slate-500">{user?.email || ""}</p>
        <button
          type="button"
          onClick={() => void handleLogout()}
          disabled={loggingOut}
          className="ep-learning-logout"
        >
          <LogOut size={18} />
          {loggingOut ? "Signing out..." : "Logout"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="ep-learning-workspace min-h-screen text-slate-900" data-learning-workspace={role}>
      <div className="mx-auto flex min-h-screen max-w-[1800px]">
        <aside className="ep-learning-sidebar hidden w-72 shrink-0 lg:block" aria-label={ROLE_LABELS[role]}>
          {sidebar}
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="ep-learning-topbar sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen((open) => !open)}
                aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
                aria-expanded={mobileOpen}
                aria-controls="ep-learning-mobile-navigation"
                className="ep-learning-menu-button lg:hidden"
              >
                {mobileOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
              <div className="min-w-0 lg:hidden">
                <p className="truncate text-sm font-bold text-slate-950">E&amp;P Learning</p>
                <p className="truncate text-xs text-slate-500">{ROLE_LABELS[role]}</p>
              </div>
              <div className="hidden min-w-0 lg:block">
                <p className="text-sm font-semibold text-slate-800">{ROLE_LABELS[role]}</p>
                <p className="text-xs text-slate-500">E&amp;P Learning workspace</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <LearningLanguageSelector scope={role === "parent" ? "parent" : "account"} compact />
            </div>
          </header>

          <div
            className="fixed inset-0 z-40 lg:hidden"
            id="ep-learning-mobile-navigation"
            hidden={!mobileOpen}
            aria-hidden={!mobileOpen}
          >
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileOpen(false)}
                className="absolute inset-0 bg-slate-950/40"
              />
              <aside className="ep-learning-mobile-drawer relative z-10 h-dvh w-80 max-w-[88vw] overflow-y-auto shadow-2xl">
                {sidebar}
              </aside>
          </div>

          {logoutError && (
            <p role="alert" aria-live="assertive" className="border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {logoutError}
            </p>
          )}
          <main className="min-w-0 flex-1">
            <div className="ep-learning-content w-full px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
              {children}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
