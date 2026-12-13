import { BookOpen, FileText, FileQuestion, LayoutDashboard, LogOut, PlusCircle } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";

const items = [
  { to: "/teacher", label: "learning.teacherNav.dashboard", icon: LayoutDashboard },
  { to: "/teacher/assignments/new", label: "learning.teacherNav.createAssignment", icon: PlusCircle },
  { to: "/teacher/content", label: "learning.teacherNav.contentLibrary", icon: FileText },
  { to: "/teacher/authoring", label: "learning.teacherNav.authoring", icon: BookOpen },
  { to: "/teacher/question-bank", label: "learning.teacherNav.questionBank", icon: FileQuestion },
];

export function TeacherNavigation() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { t } = useTranslation();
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

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {user?.email && (
          <span className="px-2 text-xs text-slate-500" title={user.email}>
            {user.email}
          </span>
        )}
        <button
          type="button"
          onClick={() => void handleLogout()}
          disabled={loggingOut}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <LogOut size={16} />
          {loggingOut ? t("learning.teacherNav.signingOut") : t("learning.teacherNav.logout")}
        </button>
      </div>
      <nav className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2" aria-label={t("learning.teacherNav.aria")}>
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/teacher"}
            className={({ isActive }) =>
              "inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition " +
              (isActive ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100")
            }
          >
            <Icon size={17} />
            {t(label)}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
