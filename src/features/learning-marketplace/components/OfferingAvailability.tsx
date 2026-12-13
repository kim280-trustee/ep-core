import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { learningMarketplaceService } from "../services/learning-marketplace.service";

const weekdays = { en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], th: ["วันอาทิตย์", "วันจันทร์", "วันอังคาร", "วันพุธ", "วันพฤหัสบดี", "วันศุกร์", "วันเสาร์"] };

export default function OfferingAvailability({ organizationId, teacherUserId }: { organizationId: string; teacherUserId: string }) {
  const { user } = useAuth();
  const { language } = useTranslation();
  const tx = (en: string, thai: string) => language === "th" ? thai : en;
  const days = weekdays[language === "th" ? "th" : "en"];
  const query = useQuery({
    queryKey: ["marketplace", "public-availability"],
    queryFn: () => learningMarketplaceService.listPublicAvailability(),
    enabled: Boolean(user?.id),
    staleTime: 60_000,
  });
  if (query.isPending) return <p className="mt-3 text-xs text-slate-500">{tx("Loading weekly availability…", "กำลังโหลดเวลาว่างประจำสัปดาห์…")}</p>;
  if (query.isError) return <p className="mt-3 text-xs text-amber-700">{tx("Weekly availability is temporarily unavailable.", "ไม่สามารถแสดงเวลาว่างประจำสัปดาห์ได้ชั่วคราว")}</p>;
  const slots = (query.data ?? []).filter(slot => slot.organization_id === organizationId && slot.teacher_user_id === teacherUserId);
  return (
    <div className="mt-3 rounded-xl bg-indigo-50 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-indigo-900">{tx("Usual weekly availability", "เวลาว่างประจำสัปดาห์โดยทั่วไป")}</p>
      {slots.length === 0 ? <p className="mt-1 text-xs text-indigo-800">{tx("The teacher has not listed weekly availability yet. A request still needs confirmation.", "ครูยังไม่ได้ระบุเวลาว่างประจำสัปดาห์ คำขอเรียนยังต้องได้รับการยืนยัน")}</p> : (
        <ul className="mt-1 space-y-1">
          {slots.map(slot => <li key={slot.weekday + "-" + slot.start_time + "-" + slot.end_time + "-" + slot.timezone_name} className="text-xs text-indigo-900">
            {days[slot.weekday] ?? tx("Day", "วัน")} · {slot.start_time}–{slot.end_time} ({slot.timezone_name})
          </li>)}
        </ul>
      )}
    </div>
  );
}
