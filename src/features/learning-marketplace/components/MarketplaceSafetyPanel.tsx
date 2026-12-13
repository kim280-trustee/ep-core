import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { learningMarketplaceService } from "../services/learning-marketplace.service";
import type {
  MarketplaceSafetyCategory,
  MarketplaceSafetyReport,
  MarketplaceSafetyStatus,
} from "../types/learning-marketplace.types";

const field = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900";
const label = "block text-sm font-medium text-slate-700";
const categories: { value: MarketplaceSafetyCategory; label: string }[] = [
  { value: "safeguarding_concern", label: "ข้อกังวลด้านความปลอดภัยและการคุ้มครองเด็กหรือนักเรียน" },
  { value: "inappropriate_contact", label: "การติดต่อหรือสื่อสารที่ไม่เหมาะสม" },
  { value: "inappropriate_content", label: "เนื้อหาที่ไม่เหมาะสม" },
  { value: "harassment_or_discrimination", label: "การคุกคามหรือการเลือกปฏิบัติ" },
  { value: "fraud_or_misrepresentation", label: "การฉ้อโกงหรือข้อมูลที่ทำให้เข้าใจผิด" },
  { value: "other", label: "ข้อกังวลด้านความปลอดภัยอื่น ๆ" },
];
const statusLabels: Record<MarketplaceSafetyStatus, string> = {
  open: "เปิด",
  under_review: "อยู่ระหว่างตรวจสอบ",
  resolved: "แก้ไขแล้ว",
  dismissed: "ยุติเรื่อง",
};

export default function MarketplaceSafetyPanel() {
  const { user } = useAuth();
  const { language } = useTranslation();
  const tx = (en: string, thai: string) => language === "th" ? thai : en;
  const queryClient = useQueryClient();
  const [bookingId, setBookingId] = useState("");
  const [category, setCategory] = useState<MarketplaceSafetyCategory>("safeguarding_concern");
  const [description, setDescription] = useState("");
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const bookings = useQuery({
    queryKey: ["marketplace", "requests", user?.id],
    queryFn: () => learningMarketplaceService.listBookingRequests(),
    enabled: Boolean(user?.id),
  });
  const reports = useQuery({
    queryKey: ["marketplace", "safety-reports", user?.id],
    queryFn: () => learningMarketplaceService.listSafetyReports(),
    enabled: Boolean(user?.id),
  });
  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["marketplace", "safety-reports"] }),
      queryClient.invalidateQueries({ queryKey: ["marketplace", "requests"] }),
    ]);
  };
  const createReport = useMutation({
    mutationFn: () => learningMarketplaceService.createSafetyReport({
      bookingRequestId: bookingId,
      category,
      description: description.trim(),
    }),
    onSuccess: async () => {
      setDescription("");
      setBookingId("");
      setNotice({ kind: "success", text: tx("Your safety report was submitted to the school review process.", "ส่งรายงานความปลอดภัยเข้าสู่กระบวนการตรวจสอบของโรงเรียนแล้ว") });
      await refresh();
    },
    onError: (error: Error) => setNotice({ kind: "error", text: error.message || tx("The safety report could not be submitted.", "ไม่สามารถส่งรายงานความปลอดภัยได้") }),
  });
  const reviewReport = useMutation({
    mutationFn: (input: { reportId: string; status: Exclude<MarketplaceSafetyStatus, "open">; reviewNote: string }) =>
      learningMarketplaceService.reviewSafetyReport(input),
    onSuccess: refresh,
  });

  if (!user) return null;

  return (
    <section className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/50 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-amber-100 p-3 text-amber-800"><ShieldCheck size={22} /></span>
        <div>
          <h2 className="text-xl font-bold text-slate-950">{tx("Safety and safeguarding", "ความปลอดภัยและการคุ้มครองนักเรียน")}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            {tx("{tx("Report a concern connected to an extra-class booking. Reports are visible to the reporter and authorized school owners/managers, not to the reported teacher.", "รายงานข้อกังวลที่เกี่ยวข้องกับการจองชั้นเรียนเสริม รายงานจะแสดงแก่ผู้รายงานและเจ้าของหรือผู้จัดการโรงเรียนที่ได้รับอนุญาตเท่านั้น ไม่แสดงแก่ครูที่ถูกรายงาน")} {tx("If someone is in immediate danger, contact local emergency services or a trusted safeguarding lead.", "หากมีผู้ตกอยู่ในอันตรายทันที โปรดติดต่อหน่วยงานฉุกเฉินในพื้นที่หรือผู้รับผิดชอบด้านการคุ้มครองนักเรียนที่ไว้วางใจได้")}", "รายงานข้อกังวลที่เกี่ยวข้องกับการจองชั้นเรียนเสริม รายงานจะแสดงแก่ผู้รายงานและเจ้าของหรือผู้จัดการโรงเรียนที่ได้รับอนุญาตเท่านั้น ไม่แสดงแก่ครูที่ถูกรายงาน หากมีผู้ตกอยู่ในอันตรายทันที โปรดติดต่อหน่วยงานฉุกเฉินในพื้นที่หรือผู้รับผิดชอบด้านการคุ้มครองนักเรียนที่ไว้วางใจได้")}
          </p>
        </div>
      </div>

      <form className="grid gap-4 rounded-xl border border-amber-100 bg-white p-4 md:grid-cols-2" onSubmit={(event) => {
        event.preventDefault();
        setNotice(null);
        createReport.mutate();
      }}>
        <label className={label}>{tx("Related booking", "การจองที่เกี่ยวข้อง")}
          <select className={field} value={bookingId} onChange={(event) => setBookingId(event.target.value)} required>
            <option value="">{tx("Select a booking request", "เลือกคำขอจองเรียน")}</option>
            {(bookings.data ?? []).map((booking) => (
              <option key={booking.id} value={booking.id}>
                {booking.offering_title} · {language === "th" ? ({ requested: "ส่งคำขอแล้ว", accepted: "ยืนยันแล้ว", declined: "ปฏิเสธแล้ว", cancelled: "ยกเลิกแล้ว" }[booking.status] ?? booking.status) : ({ requested: "Requested", accepted: "Confirmed", declined: "Declined", cancelled: "Cancelled" }[booking.status] ?? booking.status)} · {new Date(booking.created_at).toLocaleDateString(language === "th" ? "th-TH" : "en-US")}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>{tx("Concern category", "ประเภทข้อกังวล")}
          <select className={field} value={category} onChange={(event) => setCategory(event.target.value as MarketplaceSafetyCategory)}>
            {categories.map((item) => <option key={item.value} value={item.value}>{language === "th" ? item.label : ({ safeguarding_concern: "Child or learner safeguarding concern", inappropriate_contact: "Inappropriate contact or communication", inappropriate_content: "Inappropriate content", harassment_or_discrimination: "Harassment or discrimination", fraud_or_misrepresentation: "Fraud or misleading information", other: "Other safety concern" }[item.value])}</option>)}
          </select>
        </label>
        <label className={label + " md:col-span-2"}>{tx("Describe what happened", "อธิบายเหตุการณ์ที่เกิดขึ้น")}
          <textarea className={field} value={description} onChange={(event) => setDescription(event.target.value)} minLength={20} maxLength={3000} rows={4} required placeholder={tx("Describe the concern factually. Avoid including unnecessary student personal information.", "อธิบายข้อกังวลตามข้อเท็จจริง หลีกเลี่ยงการระบุข้อมูลส่วนบุคคลของนักเรียนที่ไม่จำเป็น")} />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-2">
          <p className="text-xs text-slate-500">{tx("20–3000 characters. Only people involved in the booking can submit a report for it.", "20–3000 ตัวอักษร เฉพาะผู้ที่เกี่ยวข้องกับการจองเท่านั้นที่ส่งรายงานได้")}</p>
          <button type="submit" disabled={!bookingId || description.trim().length < 20 || description.trim().length > 3000 || createReport.isPending || bookings.isPending}
            className="rounded-xl bg-amber-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            {createReport.isPending ? tx("Submitting…", "กำลังส่ง…") : tx("Submit safety report", "ส่งรายงานความปลอดภัย")}
          </button>
        </div>
      </form>

      {notice && <p role={notice.kind === "error" ? "alert" : "status"} className={"rounded-xl border p-3 text-sm " + (notice.kind === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-900")}>{notice.text}</p>}
      {reports.isError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{tx("Safety reports could not be loaded. Check whether the safeguarding migration has been applied.", "ไม่สามารถโหลดรายงานความปลอดภัยได้ โปรดตรวจสอบว่าได้ติดตั้งการปรับปรุงฐานข้อมูลด้านการคุ้มครองแล้ว")}</p>}
      {reviewReport.isError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{tx("The report review could not be saved.", "ไม่สามารถบันทึกผลการตรวจสอบรายงานได้")}</p>}

      <div className="space-y-3">
        <div>
          <h3 className="font-semibold text-slate-950">{tx("Your reports and school review queue", "รายงานของคุณและรายการรอตรวจสอบของโรงเรียน")}</h3>
          <p className="mt-1 text-xs text-slate-500">{tx("Authorized school owners/managers see reports for their school. Reporters can track their own report status.", "เจ้าของหรือผู้จัดการโรงเรียนที่ได้รับอนุญาตจะเห็นรายงานของโรงเรียนตนเอง ผู้รายงานสามารถติดตามสถานะรายงานของตนได้")}</p>
        </div>
        {reports.isPending ? <div className="h-20 animate-pulse rounded-xl bg-white" /> : (reports.data ?? []).length === 0 ? (
          <p className="rounded-xl border border-dashed border-amber-200 bg-white p-4 text-sm text-slate-500">{tx("No safety reports are available to this account.", "ไม่มีรายงานความปลอดภัยสำหรับบัญชีนี้")}</p>
        ) : (reports.data ?? []).map((report) => (
          <SafetyReportCard key={report.id} report={report} onReview={(input) => reviewReport.mutate(input)} reviewPending={reviewReport.isPending} />
        ))}
      </div>
    </section>
  );
}

function SafetyReportCard({
  report,
  onReview,
  reviewPending,
}: {
  report: MarketplaceSafetyReport;
  onReview: (input: { reportId: string; status: Exclude<MarketplaceSafetyStatus, "open">; reviewNote: string }) => void;
  reviewPending: boolean;
}) {
  const { language } = useTranslation();
  const tx = (en: string, thai: string) => language === "th" ? thai : en;
  const [status, setStatus] = useState<Exclude<MarketplaceSafetyStatus, "open">>(
    report.status === "open" ? "under_review" : report.status,
  );
  const [reviewNote, setReviewNote] = useState("");
  const categoryLabel = language === "th" ? (categories.find((item) => item.value === report.category)?.label ?? report.category) : ({ safeguarding_concern: "Child or learner safeguarding concern", inappropriate_contact: "Inappropriate contact or communication", inappropriate_content: "Inappropriate content", harassment_or_discrimination: "Harassment or discrimination", fraud_or_misrepresentation: "Fraud or misleading information", other: "Other safety concern" }[report.category] ?? report.category);

  return (
    <article className="rounded-xl border border-amber-100 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{report.organization_name} · {report.offering_title}</p>
          <h4 className="mt-1 font-semibold text-slate-950">{categoryLabel}</h4>
        </div>
        <span className={"rounded-full px-3 py-1 text-xs font-semibold " + (report.status === "open" ? "bg-amber-100 text-amber-900" : report.status === "resolved" ? "bg-emerald-100 text-emerald-900" : report.status === "dismissed" ? "bg-slate-100 text-slate-700" : "bg-blue-100 text-blue-900")}>
          {language === "th" ? statusLabels[report.status] : ({ open: "Open", under_review: "Under review", resolved: "Resolved", dismissed: "Dismissed" }[report.status])}
        </span>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{report.description}</p>
      <p className="mt-2 text-xs text-slate-500">{tx("Submitted", "ส่งเมื่อ")} {new Date(report.created_at).toLocaleString(language === "th" ? "th-TH" : "en-US")}</p>
      {report.review_note && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{tx("School review:", "ผลการตรวจสอบของโรงเรียน:")} {report.review_note}</p>}
      {report.can_review && report.status !== "resolved" && report.status !== "dismissed" && (
        <form className="mt-4 space-y-3 border-t pt-4" onSubmit={(event) => {
          event.preventDefault();
          onReview({ reportId: report.id, status, reviewNote: reviewNote.trim() });
        }}>
          <label className={label}>{tx("Review status", "สถานะการตรวจสอบ")}
            <select className={field} value={status} onChange={(event) => setStatus(event.target.value as Exclude<MarketplaceSafetyStatus, "open">)}>
              <option value="under_review">{tx("Under review", "อยู่ระหว่างตรวจสอบ")}</option>
              <option value="resolved">{tx("Resolved", "แก้ไขแล้ว")}</option>
              <option value="dismissed">{tx("Dismissed", "ยุติเรื่อง")}</option>
            </select>
          </label>
          <label className={label}>{tx("Internal review note", "บันทึกการตรวจสอบภายใน")}
            <textarea className={field} rows={2} value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} maxLength={2000} placeholder={tx("Document action taken. This note is not shown to the reporter.", "บันทึกการดำเนินการ หมายเหตุนี้จะไม่แสดงแก่ผู้รายงาน")} />
          </label>
          <button type="submit" disabled={reviewPending} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            <AlertTriangle size={16} /> {reviewPending ? tx("Saving…", "กำลังบันทึก…") : tx("Save review", "บันทึกผลการตรวจสอบ")}
          </button>
        </form>
      )}
    </article>
  );
}
