import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { learningMarketplaceService } from "../services/learning-marketplace.service";
import type { BookingRequest, DeliveryMode, EligibleStudent, Offering, TeacherOffering } from "../types/learning-marketplace.types";
import OfferingAvailability from "../components/OfferingAvailability";
import TeacherAvailabilityPanel from "../components/TeacherAvailabilityPanel";
import TeacherProfilePanel from "../components/TeacherProfilePanel";
import TeacherProfileSummary from "../components/TeacherProfileSummary";
import MarketplaceSafetyPanel from "../components/MarketplaceSafetyPanel";

const field = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm";
const label = "block text-sm font-medium text-slate-700";
export default function LearningMarketplacePage() {
  const { user } = useAuth();
  const { language } = useTranslation();
  const th = language === "th";
  const tx = (en: string, thai: string) => th ? thai : en;
  const qc = useQueryClient();
  const [editId, setEditId] = useState<string | null>(null);
  const [orgId, setOrgId] = useState("");
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("English");
  const [description, setDescription] = useState("");
  const [mode, setMode] = useState<DeliveryMode>("online");
  const [lessonType, setLessonType] = useState<"individual" | "group">("individual");
  const [duration, setDuration] = useState("60");
  const [price, setPrice] = useState("500");
  const [currency, setCurrency] = useState("THB");
  const [packageLessons, setPackageLessons] = useState("1");
  const [grades, setGrades] = useState("M1, M2, M3");
  const [status, setStatus] = useState<"draft" | "published" | "archived">("draft");
  const [publishConfirmed, setPublishConfirmed] = useState(false);  const offerings = useQuery({ queryKey: ["marketplace","offerings"], queryFn: () => learningMarketplaceService.listOfferings(), enabled: Boolean(user?.id) });
  const orgs = useQuery({ queryKey: ["marketplace","orgs",user?.id], queryFn: () => learningMarketplaceService.listTeacherOrganizations(), enabled: Boolean(user?.id) });
  const mine = useQuery({ queryKey: ["marketplace","mine",user?.id], queryFn: () => learningMarketplaceService.listTeacherOfferings(), enabled: Boolean(user?.id) });
  const students = useQuery({ queryKey: ["marketplace","students",user?.id], queryFn: () => learningMarketplaceService.listEligibleStudents(), enabled: Boolean(user?.id) });
  const requests = useQuery({ queryKey: ["marketplace","requests",user?.id], queryFn: () => learningMarketplaceService.listBookingRequests(), enabled: Boolean(user?.id) });
  const refresh = async () => { await Promise.all([qc.invalidateQueries({queryKey:["marketplace","offerings"]}),qc.invalidateQueries({queryKey:["marketplace","mine",user?.id]}),qc.invalidateQueries({queryKey:["marketplace","requests",user?.id]})]); };
  const save = useMutation({
    mutationFn: () => {
      if (!orgId) {
        throw new TypeError(tx("Choose a school before saving the offer.", "โปรดเลือกโรงเรียนก่อนบันทึกข้อเสนอ"));
      }
      if (status === "published" && !publishConfirmed) {
        throw new TypeError(tx("Confirm that this offer is ready to be published.", "โปรดยืนยันว่าข้อเสนอนี้พร้อมเผยแพร่"));
      }
      return learningMarketplaceService.saveOffering({
        offeringId: editId,
        organizationId: orgId,
        title: title.trim(),
        subject: subject.trim(),
        description: description.trim(),
        deliveryMode: mode,
        lessonType,
        durationMinutes: Number(duration),
        priceAmount: Number(price),
        currencyCode: currency,
        packageLessons: Number(packageLessons),
        gradeLevels: grades.split(",").map(x => x.trim()).filter(Boolean),
        status
      });
    },
    onSuccess: async () => { await refresh(); reset(); }
  });
  const book = useMutation({ mutationFn: learningMarketplaceService.createBookingRequest, onSuccess: refresh });
  const respond = useMutation({ mutationFn: learningMarketplaceService.respondToRequest, onSuccess: refresh });
  const cancel = useMutation({ mutationFn: learningMarketplaceService.cancelBookingRequest, onSuccess: refresh });

  function reset() {
    setEditId(null);
    setTitle("");
    setSubject("English");
    setDescription("");
    setMode("online");
    setLessonType("individual");
    setDuration("60");
    setPrice("500");
    setCurrency("THB");
    setPackageLessons("1");
    setGrades("M1, M2, M3");
    setStatus("draft");
    setPublishConfirmed(false);
    setOrgId(orgs.data?.[0]?.organization_id ?? "");
  }

  function edit(o: TeacherOffering) {
    setEditId(o.id);
    setOrgId(o.organization_id);
    setTitle(o.title);
    setSubject(o.subject);
    setDescription(o.description);
    setMode(o.delivery_mode);
    setLessonType(o.lesson_type);
    setDuration(String(o.duration_minutes));
    setPrice(String(o.price_amount));
    setCurrency(o.currency_code);
    setPackageLessons(String(o.package_lessons));
    setGrades(o.grade_levels.join(", "));
    setStatus(o.status);
    setPublishConfirmed(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }  if (!user) return <p className="rounded-2xl border bg-white p-6">{tx("Sign in to explore extra classes.", "เข้าสู่ระบบเพื่อค้นหาชั้นเรียนเสริม")}</p>;
  const own = mine.data ?? [];
  return <main className="mx-auto max-w-7xl space-y-6">
    <header className="rounded-3xl bg-slate-950 p-7 text-white"><p className="text-sm font-semibold text-indigo-200">E&P Learning · {tx("Extra Classes", "ชั้นเรียนเสริม")}</p><h1 className="mt-2 text-3xl font-bold">{tx("Find the right teacher", "ค้นหาครูที่เหมาะสม")}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">{tx("Browse tutoring offers from active teachers, request lessons for yourself or a linked learner, and track responses. Payment is not collected in this first release.", "เลือกข้อเสนอการสอนพิเศษจากครูที่ยังปฏิบัติงาน ส่งคำขอเรียนให้ตนเองหรือนักเรียนที่เชื่อมโยง และติดตามการตอบกลับ รุ่นแรกนี้ยังไม่มีการรับชำระเงิน") }</p></header>
    <div className="flex justify-end">
      <Link to="/notifications" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
        {tx("Notification inbox", "กล่องข้อความแจ้งเตือน")}
      </Link>
    </div>
    <TeacherAvailabilityPanel />
    <TeacherProfilePanel />
    {save.isError && <Error message={save.error.message} />}{book.isError && <Error message={book.error.message} />}{respond.isError && <Error message={respond.error.message} />}{cancel.isError && <Error message={cancel.error.message} />}
    {orgs.data && orgs.data.length > 0 && <section className="rounded-2xl border bg-white p-5">
      <h2 className="text-xl font-bold">{editId ? tx("Edit tutoring offer", "แก้ไขข้อเสนอการสอนพิเศษ") : tx("Offer extra classes", "เสนอชั้นเรียนเสริม")}</h2><p className="mt-1 text-sm text-slate-500">{tx("Only active teachers assigned to the selected school can manage listings.", "เฉพาะครูที่ยังปฏิบัติงานและได้รับมอบหมายให้สอนในโรงเรียนที่เลือกเท่านั้นที่จัดการรายการได้")}</p>
      <form className="mt-4 grid gap-4 md:grid-cols-2" onSubmit={e=>{e.preventDefault();save.mutate();}}>
        <label className={label}>{tx("School", "โรงเรียน")}<select className={field} value={orgId} onChange={e=>setOrgId(e.target.value)} required><option value="" disabled>{tx("Select a school", "เลือกโรงเรียน")}</option>{orgs.data.map(o=><option key={o.organization_id} value={o.organization_id}>{o.organization_name}</option>)}</select></label>
        <label className={label}>{tx("Offer title", "ชื่อข้อเสนอ")}<input className={field} value={title} onChange={e=>setTitle(e.target.value)} minLength={5} maxLength={120} required/></label>
        <label className={label}>{tx("Subject", "วิชา")}<input className={field} value={subject} onChange={e=>setSubject(e.target.value)} minLength={2} maxLength={80} required/></label>
        <label className={label}>{tx("Grade / levels", "ระดับชั้น")}<input className={field} value={grades} onChange={e=>setGrades(e.target.value)} placeholder={tx("M1, Grade 10", "M1, ม.4")}/></label>
        <label className={label}>{tx("Delivery", "รูปแบบการเรียน")}<select className={field} value={mode} onChange={e=>setMode(e.target.value as DeliveryMode)}><option value="online">{tx("Online", "ออนไลน์")}</option><option value="in_person">{tx("In person", "เรียนที่สถานที่จริง")}</option><option value="hybrid">{tx("Online or in person", "ออนไลน์หรือเรียนที่สถานที่จริง")}</option></select></label>
        <label className={label}>{tx("Class type", "ประเภทชั้นเรียน")}<select className={field} value={lessonType} onChange={e=>setLessonType(e.target.value as "individual"|"group")}><option value="individual">{tx("Individual tutoring", "เรียนตัวต่อตัว")}</option><option value="group">{tx("Group tutoring", "เรียนเป็นกลุ่ม")}</option></select></label>
        <label className={label}>{tx("Duration", "ระยะเวลา")}<select className={field} value={duration} onChange={e=>setDuration(e.target.value)}>{[30,45,60,90,120,180,240].map(x=><option key={x} value={x}>{x} {tx("minutes", "นาที")}</option>)}</select></label>
        <div className="grid grid-cols-[1fr_100px] gap-3"><label className={label}>{tx("Package price", "ราคาแพ็กเกจ")}<input className={field} type="number" min="0" step="0.01" value={price} onChange={e=>setPrice(e.target.value)} required/></label><label className={label}>{tx("Currency", "สกุลเงิน")}<select className={field} value={currency} onChange={e=>setCurrency(e.target.value)}><option>THB</option><option>KES</option><option>USD</option></select></label></div>
        <label className={label}>{tx("Lessons per package", "จำนวนบทเรียนต่อแพ็กเกจ")}<input className={field} type="number" min="1" max="100" value={packageLessons} onChange={e=>setPackageLessons(e.target.value)} required/></label>
        <label className={label}>{tx("Status", "สถานะ")}<select className={field} value={status} onChange={e=>{setStatus(e.target.value as "draft"|"published"|"archived");setPublishConfirmed(false);}}><option value="draft">{tx("Draft", "ฉบับร่าง")}</option><option value="published">{tx("Published", "เผยแพร่แล้ว")}</option><option value="archived">{tx("Archived", "เก็บถาวร")}</option></select></label>
        {status === "published" && <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 md:col-span-2"><input type="checkbox" className="mt-1" checked={publishConfirmed} onChange={e=>setPublishConfirmed(e.target.checked)} required/><span>{tx("I confirm this offer is complete, accurate, and ready to be visible to learners.", "ฉันยืนยันว่าข้อเสนอนี้มีข้อมูลครบถ้วน ถูกต้อง และพร้อมให้นักเรียนมองเห็น")}</span></label>}
        <label className={label + " md:col-span-2"}>{tx("Description", "รายละเอียด")}<textarea className={field} rows={4} value={description} onChange={e=>setDescription(e.target.value)} minLength={20} maxLength={3000} required/></label>
        <div className="flex gap-2 md:col-span-2"><button disabled={save.isPending||!orgId} className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{save.isPending?tx("Saving…","กำลังบันทึก…"):editId?tx("Save changes","บันทึกการเปลี่ยนแปลง"):tx("Save offer","บันทึกข้อเสนอ")}</button>{editId && <button type="button" onClick={reset} className="rounded-xl border px-4 py-2.5 text-sm">{tx("Cancel", "ยกเลิก")}</button>}</div>
      </form>
      {mine.isError && <Error message={tx("Your listings could not be loaded.", "ไม่สามารถโหลดรายการข้อเสนอของคุณได้")} />}
      {own.length>0 && <div className="mt-5 border-t pt-4"><h3 className="font-semibold">{tx("Your offers", "ข้อเสนอของคุณ")}</h3><div className="mt-3 grid gap-3 md:grid-cols-2">{own.map(o=><article key={o.id} className="rounded-xl border p-3"><p className="font-semibold">{o.title}</p><p className="text-xs text-slate-500">{o.organization_name} · {o.status}</p><button type="button" onClick={()=>edit(o)} className="mt-2 rounded-lg border px-3 py-1.5 text-xs font-semibold">{tx("Edit", "แก้ไข")}</button></article>)}</div></div>}
    </section>}
    <section><h2 className="text-2xl font-bold">{tx("Available tutoring", "รายการสอนพิเศษที่เปิดให้จอง")}</h2><p className="mb-4 mt-1 text-sm text-slate-500">{tx("Published offers from currently active teachers.", "ข้อเสนอที่เผยแพร่โดยครูที่ยังปฏิบัติงาน") }</p>{offerings.isPending?<p className="rounded-xl border bg-white p-5">{tx("Loading offers…", "กำลังโหลดข้อเสนอ…")}</p>:offerings.isError?<Error message={tx("Tutoring offers could not be loaded.", "ไม่สามารถโหลดข้อเสนอการสอนพิเศษได้")} />:(offerings.data??[]).length===0?<p className="rounded-xl border border-dashed bg-white p-7 text-sm text-slate-500">{tx("No published offers yet.", "ยังไม่มีข้อเสนอที่เผยแพร่") }</p>:<div className="grid gap-4 lg:grid-cols-2">{(offerings.data??[]).map(o=><OfferingCard key={o.id} offering={o} students={students.data??[]} onBook={input=>book.mutate(input)} pending={book.isPending}/>)}</div>}</section>
    <section className="rounded-2xl border bg-white p-5"><h2 className="text-xl font-bold">{tx("Booking requests", "คำขอจองเรียน")}</h2><p className="mt-1 text-sm text-slate-500">{tx("Requesters see their own requests; teachers see requests for their listings.", "ผู้ส่งคำขอจะเห็นคำขอของตนเอง ส่วนครูจะเห็นคำขอสำหรับรายการของตน") }</p>{requests.isPending?<p className="mt-3 text-sm">{tx("Loading…", "กำลังโหลด…")}</p>:requests.isError?<Error message={tx("Booking requests could not be loaded.", "ไม่สามารถโหลดคำขอจองเรียนได้")} />:(requests.data??[]).length===0?<p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">{tx("No requests yet.", "ยังไม่มีคำขอ") }</p>:<div className="mt-4 grid gap-3 lg:grid-cols-2">{(requests.data??[]).map(r=><RequestCard key={r.id} request={r} userId={user.id} onRespond={(status,note)=>respond.mutate({requestId:r.id,status,responseNote:note})} onCancel={reason=>cancel.mutate({requestId:r.id,reason})} pending={respond.isPending||cancel.isPending}/>)}</div>}</section>
    <MarketplaceSafetyPanel />
    <p className="text-xs leading-5 text-slate-500">{tx("A lesson becomes confirmed only when the teacher confirms a specific date/time that fits their active weekly availability and does not overlap another confirmed lesson. This release does not collect payments or provide independent teacher identity verification, refunds, payouts, reviews, or dispute handling. Do not include sensitive student details in messages.", "การเรียนจะได้รับการยืนยันเมื่อครูยืนยันวันและเวลาที่ตรงกับตารางว่างประจำสัปดาห์ และไม่ทับซ้อนกับบทเรียนอื่นที่ยืนยันแล้ว รุ่นนี้ยังไม่รองรับการชำระเงิน การยืนยันตัวตนครูโดยหน่วยงานอิสระ การคืนเงิน การจ่ายเงิน รีวิว หรือการจัดการข้อพิพาท โปรดอย่าส่งข้อมูลส่วนบุคคลที่ละเอียดอ่อนของนักเรียนในข้อความ") }</p>
  </main>;
}
function OfferingCard({offering,students,onBook,pending}:{offering:Offering;students:EligibleStudent[];onBook:(x:{offeringId:string;studentUserId:string;message:string;preferredDate:string|null;preferredTime:string|null})=>void;pending:boolean}) {
  const { language } = useTranslation(); const tx = (en: string, thai: string) => language === "th" ? thai : en;
  const [studentId,setStudentId]=useState("");const [message,setMessage]=useState("");const [date,setDate]=useState("");const [time,setTime]=useState("");
  const eligible=students.filter(s=>s.organization_id===offering.organization_id);
  return <article className="rounded-2xl border bg-white p-5"><p className="text-xs font-semibold uppercase text-indigo-700">{offering.subject} · {offering.organization_name}</p><h3 className="mt-2 text-xl font-bold">{offering.title}</h3><p className="mt-1 text-sm text-slate-500">{tx("Teacher:", "ครู:")} {offering.teacher_name}</p><TeacherProfileSummary organizationId={offering.organization_id} teacherUserId={offering.teacher_user_id} /><OfferingAvailability organizationId={offering.organization_id} teacherUserId={offering.teacher_user_id} /><p className="mt-3 whitespace-pre-line text-sm leading-6">{offering.description}</p><p className="mt-3 text-sm font-semibold">{Number(offering.price_amount).toLocaleString()} {offering.currency_code} · {offering.package_lessons} {tx("lesson(s)", "บทเรียน")}</p><p className="mt-1 text-xs text-slate-500">{tx(offering.delivery_mode === "in_person" ? "In person" : offering.delivery_mode === "hybrid" ? "Online or in person" : "Online", offering.delivery_mode === "in_person" ? "เรียนที่สถานที่จริง" : offering.delivery_mode === "hybrid" ? "ออนไลน์หรือเรียนที่สถานที่จริง" : "ออนไลน์")} · {tx(offering.lesson_type === "individual" ? "Individual tutoring" : "Group tutoring", offering.lesson_type === "individual" ? "เรียนตัวต่อตัว" : "เรียนเป็นกลุ่ม")} · {offering.duration_minutes} {tx("minutes", "นาที")} · {(offering.grade_levels??[]).join(", ")}</p>
  <form className="mt-4 space-y-3 border-t pt-4" onSubmit={e=>{e.preventDefault();onBook({offeringId:offering.id,studentUserId:studentId,message:message.trim(),preferredDate:date||null,preferredTime:time||null});}}>
    <label className={label}>{tx("Learner", "นักเรียน")}<select className={field} value={studentId} onChange={e=>setStudentId(e.target.value)} required><option value="">{tx("Select learner", "เลือกนักเรียน")}</option>{eligible.map(s=><option key={s.student_user_id} value={s.student_user_id}>{s.student_name}</option>)}</select></label>
    <div className="grid gap-3 sm:grid-cols-2"><label className={label}>{tx("Preferred date", "วันที่ต้องการ")}<input className={field} type="date" value={date} onChange={e=>setDate(e.target.value)} required/></label><label className={label}>{tx("Preferred time", "เวลาที่ต้องการ")}<input className={field} type="time" value={time} onChange={e=>setTime(e.target.value)} required/></label></div>
    <label className={label}>{tx("Message (optional)", "ข้อความ (ไม่บังคับ)")}<textarea className={field} rows={2} value={message} onChange={e=>setMessage(e.target.value)} maxLength={2000}/></label>
    <button disabled={!studentId||!eligible.length||pending} className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{eligible.length?tx("Request a lesson","ส่งคำขอเรียน"):tx("No linked learner in this school","ไม่มีนักเรียนที่เชื่อมโยงในโรงเรียนนี้")}</button>
  </form></article>;
}
function RequestCard({request,userId,onRespond,onCancel,pending}:{request:BookingRequest;userId:string;onRespond:(status:"accepted"|"declined",note:string)=>void;onCancel:(reason:string)=>void;pending:boolean}) {
  const { language } = useTranslation(); const tx = (en: string, thai: string) => language === "th" ? thai : en;
  const [note,setNote]=useState("");const canRespond=request.teacher_user_id===userId&&request.status==="requested";const canCancel=(request.requester_user_id===userId&&(request.status==="requested"||request.status==="accepted"))||(request.teacher_user_id===userId&&request.status==="accepted");
  return <article className="rounded-xl border p-4"><div className="flex justify-between gap-3"><p className="font-semibold">{request.offering_title}</p><span className="rounded-full bg-slate-100 px-2 py-1 text-xs">{request.status === "accepted" ? tx("Confirmed", "ยืนยันแล้ว") : request.status === "declined" ? tx("Declined", "ปฏิเสธแล้ว") : request.status === "cancelled" ? tx("Cancelled", "ยกเลิกแล้ว") : tx("Requested", "ส่งคำขอแล้ว")}</span></div><p className="mt-2 text-sm">{tx("Learner:", "นักเรียน:")} {request.student_name} · {tx("Requested by:", "ผู้ส่งคำขอ:")} {request.requester_name}</p>{request.preferred_date&&<p className="mt-1 text-sm text-slate-500">{tx("Preferred:", "เวลาที่ต้องการ:")} {request.preferred_date} {request.preferred_time??""}</p>}{request.message&&<p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm">{request.message}</p>}{request.response_note&&<p className="mt-2 text-sm">{tx("Response:", "การตอบกลับ:")} {request.response_note}</p>}{(canRespond||canCancel)&&<div className="mt-3 space-y-2"><label className={label}>{canRespond?tx("Response note","บันทึกการตอบกลับ"):tx("Cancellation note (optional)","บันทึกการยกเลิก (ไม่บังคับ)")}<textarea className={field} rows={2} value={note} onChange={e=>setNote(e.target.value)} maxLength={1000}/></label><div className="flex flex-wrap gap-2">{canRespond&&<><button type="button" disabled={pending} onClick={()=>onRespond("accepted",note)} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">{tx("Confirm lesson", "ยืนยันบทเรียน")}</button><button type="button" disabled={pending} onClick={()=>onRespond("declined",note)} className="rounded-lg border px-3 py-2 text-xs font-semibold">{tx("Decline", "ปฏิเสธ")}</button></>}{canCancel&&<button type="button" disabled={pending} onClick={()=>{if(window.confirm(tx("Cancel this lesson request or confirmed lesson?", "ต้องการยกเลิกคำขอเรียนหรือบทเรียนที่ยืนยันแล้วหรือไม่?")))onCancel(note);}} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">{request.status==="requested"?tx("Cancel request","ยกเลิกคำขอ"):tx("Cancel lesson","ยกเลิกบทเรียน")}</button>}</div></div>}</article>;
}
function Error({message}:{message:string}) { return <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{message}</p>; }
