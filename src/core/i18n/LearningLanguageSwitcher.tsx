import { useTranslation } from "./useTranslation";

export function LearningLanguageSwitcher() {
  const { language, changeLanguage, t } = useTranslation();

  return (
    <div className="flex items-center justify-end gap-2 border-b border-slate-200 bg-white px-4 py-2 text-sm">
      <label htmlFor="learning-language" className="font-medium text-slate-600">
        {t("learning.language")}
      </label>
      <select
        id="learning-language"
        value={language}
        onChange={(event) => changeLanguage(event.target.value as "en" | "th")}
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-sky-500"
      >
        <option value="en">{t("learning.english")}</option>
        <option value="th">{t("learning.thai")}</option>
      </select>
    </div>
  );
}
