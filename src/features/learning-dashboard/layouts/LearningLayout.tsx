import { Outlet } from "react-router-dom";
import { ProtectedRoute } from "@/core/auth";
import { LearningNavigation } from "../components/LearningNavigation";
import { LearningLanguageProvider, useTranslation } from "@/core/i18n/useTranslation";
import { LearningLanguageSelector } from "@/features/learning-shared/components/LearningLanguageSelector";

function LearningLayoutContent() {
  const { t } = useTranslation();
  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-slate-50">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-lg font-bold text-slate-900">E&P Learning</p>
                  <p className="text-xs text-slate-500">{t("learning.navigation.studentWorkspace")}</p>
                </div>
                <LearningLanguageSelector scope="student" compact />
              </div>
              <LearningNavigation />
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </ProtectedRoute>
  );}

export default function LearningLayout() {
  return <LearningLanguageProvider scope="student"><LearningLayoutContent /></LearningLanguageProvider>;
}
