import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/core/auth";
import {
  getAvailableLearningPortals,
  getLearningPortalAccess,
  learningPortalDestinations,
  learningPortalLabels,
} from "@/core/auth/learning-portal-access";

export function LearningPortalSwitcher() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const accessQuery = useQuery({
    queryKey: ["learning", "available-portals", user?.id],
    queryFn: () => getLearningPortalAccess(user!.id),
    enabled: Boolean(user?.id),
    staleTime: 30_000,
    retry: 1,
  });

  if (!user || !accessQuery.data) return null;

  const portals = getAvailableLearningPortals(accessQuery.data);
  if (portals.length < 2) return null;

  const currentPortal = portals.find((portal) =>
    location.pathname === learningPortalDestinations[portal] ||
    location.pathname.startsWith(learningPortalDestinations[portal] + "/"),
  ) ?? (location.pathname === "/student/invite" && portals.includes("school-admin") ? "school-admin" : portals[0]);

  return (
    <label className="flex items-center gap-2">
      <span className="sr-only">Switch Learning portal</span>
      <select
        aria-label="Switch Learning portal"
        value={currentPortal}
        onChange={(event) => {
          const nextPortal = event.target.value as keyof typeof learningPortalDestinations;
          if (portals.includes(nextPortal)) navigate(learningPortalDestinations[nextPortal]);
        }}
        className="max-w-40 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
      >
        {portals.map((portal) => (
          <option key={portal} value={portal}>{learningPortalLabels[portal]}</option>
        ))}
      </select>
    </label>
  );
}
