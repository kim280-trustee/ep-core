import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellRing, Check, Clock3 } from "lucide-react";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { learningSchoolAnnouncementsService } from "@/features/learning-school-announcements";

const copy = {
  en: {
    signIn: "Sign in to view parent announcements.",
    parentPortal: "E&P Learning Parent Portal",
    title: "School announcements",
    intro: "Read important updates shared by your school and class. Unread announcements remain available here.",
    unread: "unread",
    readingStatus: "Announcements shared with your linked student accounts.",
    loadError: "Announcements could not be loaded. Please refresh and try again.",
    emptyTitle: "No announcements yet",
    emptyDescription: "School announcements for your linked students will appear here when they are published.",
    schoolWide: "School-wide",
    read: "Read",
    unreadStatus: "Unread",
    published: "Published",
    saving: "Saving...",
    markRead: "Mark as read",
  },
  th: {
    signIn: "เข้าสู่ระบบเพื่อดูประกาศสำหรับผู้ปกครอง",
    parentPortal: "พอร์ทัลผู้ปกครอง E&P Learning",
    title: "ประกาศจากโรงเรียน",
    intro: "อ่านข่าวสารและประกาศสำคัญจากโรงเรียนและชั้นเรียน ประกาศที่ยังไม่ได้อ่านจะยังคงแสดงอยู่ที่นี่",
    unread: "ยังไม่ได้อ่าน",
    readingStatus: "ประกาศที่ส่งถึงบัญชีนักเรียนที่เชื่อมโยงกับคุณ",
    loadError: "ไม่สามารถโหลดประกาศได้ โปรดรีเฟรชหน้าแล้วลองอีกครั้ง",
    emptyTitle: "ยังไม่มีประกาศ",
    emptyDescription: "ประกาศจากโรงเรียนสำหรับนักเรียนที่เชื่อมโยงกับบัญชีของคุณจะแสดงที่นี่เมื่อมีการเผยแพร่",
    schoolWide: "ประกาศทั่วทั้งโรงเรียน",
    read: "อ่านแล้ว",
    unreadStatus: "ยังไม่ได้อ่าน",
    published: "เผยแพร่เมื่อ",
    saving: "กำลังบันทึก...",
    markRead: "ทำเครื่องหมายว่าอ่านแล้ว",
  },
} as const;

export default function ParentAnnouncementsPage() {
  const { user } = useAuth();
  const { language } = useTranslation();
  const t = copy[language === "th" ? "th" : "en"];
  const queryClient = useQueryClient();
  const queryKey = ["learning", "parent", "school-announcements", user?.id] as const;
  const announcementsQuery = useQuery({
    queryKey,
    queryFn: () => learningSchoolAnnouncementsService.listForParent(50),
    enabled: Boolean(user?.id),
  });
  const markReadMutation = useMutation({
    mutationFn: (announcementId: string) => learningSchoolAnnouncementsService.markParentRead(announcementId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey }),
  });

  if (!user) return <main className="mx-auto max-w-5xl p-6">{t.signIn}</main>;

  const announcements = announcementsQuery.data ?? [];
  const unreadCount = announcements.filter((item) => !item.read_at).length;

  return <main className="mx-auto max-w-5xl space-y-6">
    <header>
      <p className="text-sm font-semibold text-indigo-700">{t.parentPortal}</p>
      <h1 className="mt-1 text-2xl font-bold text-slate-950 sm:text-3xl">{t.title}</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{t.intro}</p>
    </header>
    <section className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="rounded-xl bg-indigo-50 p-3 text-indigo-700"><BellRing size={20}/></div>
      <div><p className="font-semibold text-slate-950">{unreadCount} {t.unread}</p><p className="text-sm text-slate-500">{t.readingStatus}</p></div>
    </section>
    {announcementsQuery.isPending ? <div className="h-40 animate-pulse rounded-2xl bg-slate-200" role="status" aria-label={language === "th" ? "กำลังโหลดประกาศ" : "Loading announcements"}/>
    : announcementsQuery.isError ? <section role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">{t.loadError}</section>
    : announcements.length === 0 ? <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8"><Bell size={22} className="text-slate-400"/><h2 className="mt-3 font-semibold text-slate-950">{t.emptyTitle}</h2><p className="mt-1 text-sm leading-6 text-slate-600">{t.emptyDescription}</p></section>
    : <section className="space-y-3">{announcements.map((item) => <article key={item.id} className={"rounded-2xl border bg-white p-5 shadow-sm " + (item.read_at ? "border-slate-200" : "border-indigo-200 ring-1 ring-indigo-100")}>
      <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">{item.organization_name}{item.class_group_name ? " · " + item.class_group_name : " · " + t.schoolWide}</p><h2 className="mt-2 text-lg font-semibold text-slate-950">{language === "th" && item.title_th?.trim() ? item.title_th : item.title}</h2></div><span className={item.read_at ? "inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600" : "inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-800"}>{item.read_at ? <Check size={13}/> : <Clock3 size={13} />}{item.read_at ? t.read : t.unreadStatus}</span></div>
      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{language === "th" && item.body_th?.trim() ? item.body_th : item.body}</p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3"><p className="text-xs text-slate-500">{t.published} {new Intl.DateTimeFormat(language === "th" ? "th-TH" : "en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.published_at))}</p>{!item.read_at && <button type="button" disabled={markReadMutation.isPending} onClick={() => markReadMutation.mutate(item.id)} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Check size={15}/>{markReadMutation.isPending ? t.saving : t.markRead}</button>}</div>
    </article>)}</section>}
  </main>;
}
