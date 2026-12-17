import { useEffect, useRef, useState } from "react";
import { Languages } from "lucide-react";
import { useAuth } from "@/core/auth";
import { supabase } from "@/core/database";
import { learningParentService } from "@/features/learning-parent";
import { useTranslation } from "@/core/i18n/useTranslation";
import type { Language, LanguageScope } from "@/core/i18n/i18n";
interface Props { scope?: LanguageScope; compact?: boolean; }
const ACCOUNT_PREFERENCE_FIELDS: Record<Exclude<LanguageScope,"parent">,string> = {
  student:"learning_language_student", teacher:"learning_language_teacher", "school-admin":"learning_language_school_admin",
};
export function LearningLanguageSelector({scope:requestedScope,compact=false}:Props) {
  const {user}=useAuth();
  const {language,changeLanguage,t,scope:contextScope}=useTranslation();
  const scope=requestedScope??contextScope;
  const [saving,setSaving]=useState(false);
  const userChangedLanguage=useRef(false);
  useEffect(()=>{
    let active=true;
    const loadPreference=async()=>{
      try {
        let preferred:Language="en";
        if(scope==="parent") preferred=(await learningParentService.getLanguagePreference())==="th"?"th":"en";
        else {
          const {data,error}=await supabase.auth.getUser(); if(error)throw error;
          const metadata=data.user?.user_metadata??{};
          const saved=metadata[ACCOUNT_PREFERENCE_FIELDS[scope]]??(scope==="student"?metadata.learning_language:undefined);
          preferred=saved==="th"?"th":"en";
        }
        if(active&&!userChangedLanguage.current)changeLanguage(preferred);
      } catch { /* Keep the locally selected language if preference loading fails. */ }
    };
    if(user?.id)void loadPreference();
    return()=>{active=false;};
  },[changeLanguage,scope,user?.id]);
  const handleChange=async(next:Language)=>{
    if(saving||next===language)return;
    userChangedLanguage.current=true; changeLanguage(next); setSaving(true);
    try {
      if(scope==="parent")await learningParentService.setLanguagePreference(next);
      else {const {error}=await supabase.auth.updateUser({data:{[ACCOUNT_PREFERENCE_FIELDS[scope]]:next}});if(error)throw error;}
    } catch { /* Keep the selection active if server persistence fails. */ }
    finally {setSaving(false);}
  };
  return <label className={compact?"inline-flex items-center gap-2":"inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"}>
    <Languages size={16} className="shrink-0 text-slate-500"/>
    {!compact&&<span className="text-xs font-medium text-slate-600">{t("learning.language")}</span>}
    <select aria-label={t("learning.language")} value={language} disabled={saving} onChange={e=>void handleChange(e.target.value as Language)} className="min-w-0 bg-transparent text-sm font-semibold text-slate-700 outline-none disabled:opacity-50">
      <option value="en">{t("learning.english")}</option><option value="th">{t("learning.thai")}</option>
    </select>
  </label>;
}
