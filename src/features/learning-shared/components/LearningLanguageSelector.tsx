import { useEffect, useState } from "react";
import { Languages } from "lucide-react";
import { useAuth } from "@/core/auth";
import { supabase } from "@/core/database";
import { learningParentService } from "@/features/learning-parent";
import { useTranslation } from "@/core/i18n/useTranslation";
import type { Language } from "@/core/i18n/i18n";

interface Props {
  scope?: "account" | "parent";
  compact?: boolean;
}

export function LearningLanguageSelector({ scope = "account", compact = false }: Props) {
  const { user } = useAuth();
  const { language, changeLanguage, t } = useTranslation();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const loadPreference = async () => {
      try {
        let preferred: Language = "en";
        if (scope === "parent") {
          const saved = await learningParentService.getLanguagePreference();
          preferred = saved === "th" ? "th" : "en";
        } else {
          const { data, error } = await supabase.auth.getUser();
          if (error) throw error;
          preferred = data.user?.user_metadata?.learning_language === "th" ? "th" : "en";
        }
        if (active) changeLanguage(preferred);
      } catch {
        // Preserve the current language if preference loading fails.
      }
    };
    if (user?.id) void loadPreference();
    return () => { active = false; };
  }, [changeLanguage, scope, user?.id]);

  const handleChange = async (next: Language) => {
    if (saving || next === language) return;
    setSaving(true);
    try {
      if (scope === "parent") {
        await learningParentService.setLanguagePreference(next);
      } else {
        const { error } = await supabase.auth.updateUser({ data: { learning_language: next } });
        if (error) throw error;
      }
      changeLanguage(next);
    } catch {
      // Do not change the interface when saving the preference fails.
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="group"
      aria-label={t("learning.language")}
      className={
        compact && scope === "parent"
          ? "inline-flex max-w-full flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-2"
          : compact
            ? "inline-flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5"
            : "inline-flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
      }
    >
      <Languages size={16} aria-hidden="true" className="shrink-0 text-slate-500" />
      <span className="shrink-0 text-xs font-medium text-slate-600">{t("learning.language")}</span>
      <div className={"inline-flex shrink-0 items-center " + (scope === "parent" ? "gap-3" : "gap-2")}>
        <button
          type="button"
          aria-pressed={language === "en"}
          disabled={saving}
          onClick={() => void handleChange("en")}
          className={
            "min-w-[5rem] rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 " +
            (language === "en"
              ? "border-slate-800 bg-slate-800 text-white"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50")
          }
        >
          English
        </button>
        <button
          type="button"
          aria-pressed={language === "th"}
          disabled={saving}
          onClick={() => void handleChange("th")}
          className={
            "min-w-[4.5rem] rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 " +
            (language === "th"
              ? "border-slate-800 bg-slate-800 text-white"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50")
          }
        >
          ไทย
        </button>
      </div>
    </div>
  );
}
