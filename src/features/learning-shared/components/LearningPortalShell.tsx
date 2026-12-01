import type { ReactNode } from "react";
import { useState } from "react";
import { LogOut } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { LearningPortalSwitcher } from "./LearningPortalSwitcher";

export interface LearningPortalNavigationItem {
  to: string;
  label: string;
  icon?: LucideIcon;
  end?: boolean;
  badge?: string;
}

export interface LearningPortalNavigationGroup {
  label?: string;
  items: LearningPortalNavigationItem[];
}

interface Props {
  portalTitle: string;
  navigationLabel: string;
  navigationGroups: LearningPortalNavigationGroup[];
  headerExtras?: ReactNode;
  children: ReactNode;
}

export function LearningPortalShell({
  portalTitle,
  navigationLabel,
  navigationGroups,
  headerExtras,
  children,
}: Props) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      navigate("/login", { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  const linkClass = (active: boolean) => [
    "inline-flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
    active ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950",
  ].join(" ");

  const renderNavigation = (mobile = false) => (
    <nav
      aria-label={mobile ? navigationLabel + " mobile navigation" : navigationLabel}
      className={mobile ? "flex gap-2 overflow-x-auto pb-1" : "space-y-5"}
    >
      {navigationGroups.map((group, index) => (
        <div key={group.label ?? "primary-" + index} className={mobile ? "contents" : ""}>
          {group.label && !mobile && (
            <p className="px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{group.label}</p>
          )}
          <div className={mobile ? "contents" : group.label ? "mt-2 space-y-1" : "space-y-1"}>
            {group.items.map(({ to, label, icon: Icon, end, badge }) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => linkClass(isActive)}>
                {Icon && <Icon size={mobile ? 16 : 18} />}
                <span className={mobile ? "whitespace-nowrap" : "min-w-0 flex-1"}>{label}</span>
                {badge && <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-800">{badge}</span>}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto flex min-h-screen max-w-[1600px]">
        <aside className="hidden w-72 shrink-0 border-r border-slate-200 bg-white p-4 lg:flex lg:flex-col">
          <div className="px-3 py-3">
            <p className="text-lg font-bold text-slate-950">E&P Learning</p>
            <p className="mt-1 text-xs text-slate-500">{portalTitle}</p>
          </div>
          <div className="mt-6 flex-1">{renderNavigation()}</div>
          <div className="border-t border-slate-200 pt-4">
            <p className="truncate px-3 text-sm font-semibold text-slate-800">{user?.name || portalTitle}</p>
            <p className="truncate px-3 text-xs text-slate-500">{user?.email || ""}</p>
            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
              className="mt-3 inline-flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <LogOut size={18} />
              {loggingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <header className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold text-slate-950">E&P Learning</p>
                <p className="truncate text-xs text-slate-500">{portalTitle} · {user?.name || user?.email || ""}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {headerExtras}
                <LearningPortalSwitcher />
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  disabled={loggingOut}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 lg:hidden"
                >
                  {loggingOut ? "Signing out..." : "Sign out"}
                </button>
              </div>
            </div>
            <div className="mt-3 lg:hidden">{renderNavigation(true)}</div>
          </header>
          <div className="p-4 sm:p-6 lg:p-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
