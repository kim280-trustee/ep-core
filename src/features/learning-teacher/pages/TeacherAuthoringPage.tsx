import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ArrowLeft, BookOpen, CheckCircle2, ClipboardCheck, FileQuestion, Plus, Send, AlertCircle } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { learningContentService } from "@/features/learning-content";
import { learningAssessmentService } from "@/features/learning-assessment";
import { learningAssignmentsService } from "@/features/learning-assignments";
import { learningTeacherService } from "../services/learning-teacher.service";

export default function TeacherAuthoringPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const statusLabel = (status: string) => status === "published" ? t("teacherAuthoring.published") : status === "review" ? t("teacherAuthoring.inReview") : t("teacherAuthoring.draft");
  const itemTypeLabel = (type: string) => type === "assessment" ? t("teacherAuthoring.assessmentItem") : t("teacherAuthoring.contentItem");
  const qc = useQueryClient();
  const [classGroupId,setClassGroupId]=useState("");
  const [classSubjectId,setClassSubjectId]=useState("");
  const [contentTitle,setContentTitle]=useState("");
  const [contentCode,setContentCode]=useState("");
  const [contentText,setContentText]=useState("");
  const [contentType,setContentType]=useState<"lesson"|"worksheet"|"reading">("lesson");
  const [questionCode,setQuestionCode]=useState("");
  const [questionPrompt,setQuestionPrompt]=useState("");
  const [questionType,setQuestionType]=useState<"single_choice"|"true_false">("single_choice");
  const [questionConfig,setQuestionConfig]=useState("");
  const [objectiveId,setObjectiveId]=useState("");
  const [assessmentCode,setAssessmentCode]=useState("");
  const [assessmentTitle,setAssessmentTitle]=useState("");
  const [assessmentType,setAssessmentType]=useState<"quiz"|"test"|"practice">("quiz");
  const [selectedQuestionId,setSelectedQuestionId]=useState("");
  const [assignmentId,setAssignmentId]=useState("");
  const [selectedContentId,setSelectedContentId]=useState("");
  const [selectedAssessmentId,setSelectedAssessmentId]=useState("");
  const [searchParams]=useSearchParams();
  const [message,setMessage]=useState<string|null>(null);
  const [messageKind,setMessageKind]=useState<"success"|"error"|"info">("info");

  const classes=useQuery({queryKey:["learning","teacher-classes",user?.id],queryFn:()=>learningTeacherService.listTeacherClasses(user!.id),enabled:Boolean(user?.id)});
  const allTeacherAssignments=useQuery({queryKey:["learning","authoring","all-assignments",classes.data?.map(item=>item.classGroup.id)],queryFn:async()=>Promise.all((classes.data??[]).map(async item=>({classGroupId:item.classGroup.id,assignments:await learningAssignmentsService.listAssignmentHistoryForClass(item.classGroup.id)}))),enabled:Boolean(classes.data?.length)});
  const requestedAssignmentId=searchParams.get("assignmentId")??"";
  const requestedAssignmentGroup=allTeacherAssignments.data?.find(group=>group.assignments.some(assignment=>assignment.id===requestedAssignmentId));
  const activeClassGroupId = classGroupId && classes.data?.some((item) => item.classGroup.id === classGroupId)
    ? classGroupId
    : requestedAssignmentGroup?.classGroupId && classes.data?.some((item) => item.classGroup.id === requestedAssignmentGroup.classGroupId)
      ? requestedAssignmentGroup.classGroupId
      : classes.data?.[0]?.classGroup.id ?? "";
  const selected=classes.data?.find(x=>x.classGroup.id===activeClassGroupId);
  const activeSubjectId = selected?.subjects.some(subject=>subject.subjectId===classSubjectId) ? classSubjectId : selected?.subjects[0]?.subjectId ?? "";
  const curriculumId=selected?.classGroup.curriculumId ?? "";
  const gradeLevelId=selected?.classGroup.gradeLevelId ?? "";
  // Prefer the class group organization; fall back to the active teacher membership.
  const organizationId=selected?.classGroup.organizationId?.trim()||selected?.membership.organizationId?.trim()||"";
  const content=useQuery({queryKey:["learning","authoring","content",organizationId],queryFn:()=>learningContentService.listContent(organizationId),enabled:Boolean(organizationId)});
  const questions=useQuery({queryKey:["learning","authoring","questions",organizationId],queryFn:()=>learningAssessmentService.listQuestions(organizationId),enabled:Boolean(organizationId)});
  const assessments=useQuery({queryKey:["learning","authoring","assessments",organizationId],queryFn:()=>learningAssessmentService.listAssessments(organizationId),enabled:Boolean(organizationId)});
  const teacherAssignments=useQuery({queryKey:["learning","authoring","assignments",activeClassGroupId],queryFn:()=>learningAssignmentsService.listAssignmentHistoryForClass(activeClassGroupId),enabled:Boolean(activeClassGroupId)});
  const draftAssignments=teacherAssignments.data?.filter(a=>a.status==="draft")??[];
  const publishedAssignments=teacherAssignments.data?.filter(a=>a.status==="published")??[];
  // Only draft assignments are editable. Ignore stale URL/state IDs for published assignments.
  const activeAssignmentId = draftAssignments.some((assignment) => assignment.id === assignmentId)
    ? assignmentId
    : draftAssignments.some((assignment) => assignment.id === requestedAssignmentId)
      ? requestedAssignmentId
      : draftAssignments[0]?.id ?? "";
  const assignmentItems=useQuery({queryKey:["learning","authoring","assignment-items",activeAssignmentId],queryFn:()=>learningAssignmentsService.listItems(activeAssignmentId),enabled:Boolean(activeAssignmentId)});
  const selectedAssignment=teacherAssignments.data?.find(a=>a.id===activeAssignmentId);
  const selectedIsDraft=selectedAssignment?.status==="draft";
  const selectedIsPublished=selectedAssignment?.status==="published";
  const skills=useQuery({queryKey:["learning","authoring","skills",activeSubjectId],queryFn:()=>learningContentService.listSkills(activeSubjectId),enabled:Boolean(user&&activeSubjectId)});
  const topics=useQuery({queryKey:["learning","authoring","topics",activeSubjectId,skills.data?.map(skill=>skill.id)],queryFn:async()=>Promise.all((skills.data??[]).map(skill=>learningContentService.listTopics(skill.id))).then(groups=>groups.flat()),enabled:Boolean(user&&activeSubjectId&&skills.isSuccess)});
  const objectives=useQuery({queryKey:["learning","authoring","objectives",activeSubjectId,topics.data?.map(topic=>topic.id)],queryFn:async()=>Promise.all((topics.data??[]).map(topic=>learningContentService.listObjectives(topic.id))).then(groups=>groups.flat()),enabled:Boolean(user&&activeSubjectId&&topics.isSuccess)});
  const alignments=useQuery({queryKey:["learning","authoring","objective-alignments",curriculumId,gradeLevelId],queryFn:()=>learningContentService.listAlignments(undefined,curriculumId,gradeLevelId),enabled:Boolean(user&&curriculumId&&gradeLevelId)});
  const skillIds=new Set((skills.data??[]).map(skill=>skill.id));
  const topicIds=new Set((topics.data??[]).filter(topic=>skillIds.has(topic.skillId)).map(topic=>topic.id));
  const alignedObjectiveIds=new Set((alignments.data??[]).map(alignment=>alignment.objectiveId));
  const scopedObjectives=(objectives.data??[]).filter(objective=>topicIds.has(objective.topicId)&&objective.status==="active"&&alignedObjectiveIds.has(objective.id));
  const selectedObjectiveIsValid=scopedObjectives.some(objective=>objective.id===objectiveId);

  const showMessage=(text:string,kind:"success"|"error"|"info"="info")=>{setMessage(text);setMessageKind(kind);};

  const createContent=useMutation({mutationFn:async()=>{if(!user||!organizationId)throw new Error(t("teacherAuthoringValidation.selectClass"));if(!contentTitle.trim()||!contentCode.trim()||!contentText.trim()||!objectiveId)throw new Error(t("teacherAuthoringValidation.contentRequired"));if(!curriculumId||!gradeLevelId||!activeSubjectId||!selectedObjectiveIsValid)throw new Error(t("teacherAuthoringValidation.objectiveAlignment"));const normalizedCode=contentCode.trim().toUpperCase();if((content.data??[]).some(item=>item.code.toUpperCase()===normalizedCode))throw new Error(t("teacherAuthoringValidation.duplicateContentCode"));let createdContentId:string|null=null;try{const item=await learningContentService.createContent({organizationId,code:normalizedCode,title:contentTitle.trim(),contentType,languageCode:"en",createdBy:user.id});createdContentId=item.id;await learningContentService.createVersion({contentItemId:item.id,versionNo:1,body:{sections:[{type:"text",title:"Content",body:contentText.trim()}]},changeSummary:"Initial authoring version",createdBy:user.id});await learningContentService.addObjective({contentItemId:item.id,objectiveId,sequenceNo:1});return item;}catch(error){if(createdContentId){try{await learningContentService.deleteContent(createdContentId)}catch{/* Preserve the original authoring error if cleanup fails. */}}throw new Error(error instanceof Error ? error.message : String(error), { cause: error });}},onSuccess:()=>{setMessage(t("teacherAuthoringValidation.contentDraftSaved"));void qc.invalidateQueries({queryKey:["learning","authoring","content"]});setContentTitle("");setContentCode("");setContentText("");},onError:(e:Error)=>setMessage(e.message)});
  const publishContent=useMutation({mutationFn:async(id:string)=>{const item=content.data?.find(candidate=>candidate.id===id);if(!item)throw new Error(t("teacherAuthoringValidation.contentNotFound"));const nextStatus=item.status==="draft"?"review":item.status==="review"?"published":null;if(!nextStatus)throw new Error(t("teacherAuthoringValidation.contentStatusInvalid"));return learningContentService.updateContentStatus(id,nextStatus,user!.id);},onSuccess:(item)=>{setMessage(item.status==="review"?t("teacherAuthoringValidation.contentSentForReview"):t("teacherAuthoring.contentPublished"));void qc.invalidateQueries({queryKey:["learning","authoring","content"]});},onError:(e:Error)=>setMessage(e.message)});
  const createQuestion=useMutation({mutationFn:async()=>{
    if(!user||!organizationId)throw new Error(t("teacherAuthoringValidation.selectClass"));
    if(!questionCode.trim()||!questionPrompt.trim()||!objectiveId)throw new Error(t("teacherAuthoringValidation.questionRequired"));
    if(!curriculumId||!gradeLevelId||!activeSubjectId||!selectedObjectiveIsValid)throw new Error(t("teacherAuthoringValidation.objectiveAlignment"));
    const normalizedCode=questionCode.trim().toUpperCase();
    if((questions.data??[]).some((question)=>question.code.trim().toUpperCase()===normalizedCode))throw new Error(t("teacherAuthoringValidation.duplicateQuestionCode"));
    let configuration:Record<string,unknown>={};
    if(questionConfig.trim()){
      try{configuration=JSON.parse(questionConfig) as Record<string,unknown>;}
      catch{throw new Error(t("teacherAuthoringValidation.questionConfigInvalid"));}
      if(!configuration||typeof configuration!=="object"||Array.isArray(configuration))throw new Error(t("teacherAuthoringValidation.questionConfigInvalid"));
    }
    if(questionType==="true_false"&&!Array.isArray(configuration.options))configuration.options=[{key:"true",label:"True"},{key:"false",label:"False"}];
    const correctOption=typeof configuration.correct_option_id==="string"?configuration.correct_option_id.trim():"";
    if(!correctOption)throw new Error(t("teacherAuthoringValidation.correctOptionRequired"));
    delete configuration.correct_option_id;
    const options=Array.isArray(configuration.options)?configuration.options:[];
    if(!options.some(option=>option&&typeof option==="object"&&((option as Record<string,unknown>).key===correctOption||(option as Record<string,unknown>).value===correctOption)))throw new Error(t("teacherAuthoringValidation.correctOptionMismatch"));
    if(questionType==="true_false"&&!["true","false"].includes(correctOption))throw new Error(t("teacherAuthoringValidation.trueFalseCorrectOption"));
    return learningAssessmentService.createQuestionBundle({
      organizationId,
      code:normalizedCode,
      questionType,
      curriculumId,
      gradeLevelId,
      subjectId:activeSubjectId,
      prompt:{text:questionPrompt.trim()},
      configuration,
      evaluationKey:{correct_option_id:correctOption},
      scoringRules:{method:"exact_option"},
      objectiveId,
      languageCode:"en",
    });
  },onSuccess:()=>{
    showMessage(t("teacherAuthoring.questionSaved"),"success");
    void qc.invalidateQueries({queryKey:["learning","authoring","questions"]});
    setQuestionCode("");setQuestionPrompt("");setQuestionConfig("");
  },onError:(e:Error)=>showMessage(e.message,"error")});
  const publishQuestion=useMutation({mutationFn:(id:string)=>learningAssessmentService.publishQuestion(id,user!.id),onSuccess:()=>{setMessage(t("teacherAuthoring.questionPublished"));void qc.invalidateQueries({queryKey:["learning","authoring","questions"]});},onError:(e:Error)=>setMessage(e.message)});
  const createAssessment=useMutation({mutationFn:async()=>{if(!user)throw new Error(t("teacherAuthoringValidation.sessionUnavailable"));if(!organizationId)throw new Error(t("teacherAuthoringValidation.classOrganizationMissing"));const code=assessmentCode.trim().toUpperCase();const title=assessmentTitle.trim();if(!code||!title||!selectedQuestionId)throw new Error(t("teacherAuthoringValidation.assessmentRequired"));if((assessments.data??[]).some((assessment)=>assessment.code.trim().toUpperCase()===code))throw new Error(t("teacherAuthoringValidation.duplicateAssessmentCode"));const selectedQuestion=questions.data?.find((question)=>question.id===selectedQuestionId);if(!selectedQuestion)throw new Error(t("teacherAuthoringValidation.questionUnavailable"));if(selectedQuestion.organizationId&&selectedQuestion.organizationId!==organizationId)throw new Error(t("teacherAuthoringValidation.questionOrganizationMismatch"));if(selectedQuestion.status!=="published")throw new Error(t("teacherAuthoringValidation.questionNotPublished"));if(selectedQuestion.questionType==="short_answer")throw new Error(t("teacherAuthoringValidation.shortAnswerUnsupported"));const versions=await learningAssessmentService.listQuestionVersions(selectedQuestionId);const version=versions.find((candidate)=>candidate.publishedAt!==null);if(!version)throw new Error(t("teacherAuthoringValidation.questionVersionMissing"));if(version.curriculumId!==curriculumId||version.gradeLevelId!==gradeLevelId||version.subjectId!==activeSubjectId)throw new Error(t("teacherAuthoringValidation.questionScopeMismatch"));const assessment=await learningAssessmentService.createAssessment({organizationId,code,title,assessmentType,languageCode:"en",curriculumId,gradeLevelId,subjectId:activeSubjectId,createdBy:user.id});try{await learningAssessmentService.addAssessmentQuestion({assessmentId:assessment.id,questionVersionId:version.id,sequenceNo:1,points:1,required:true});}catch(error){throw new Error(t("teacherAuthoringValidation.attachQuestionFailed")+": "+(error instanceof Error?error.message:String(error)), { cause: error });}return assessment;},onSuccess:()=>{showMessage(t("teacherAuthoringValidation.assessmentDraftSaved"),"success");void qc.invalidateQueries({queryKey:["learning","authoring","assessments"]});setAssessmentCode("");setAssessmentTitle("");},onError:(e:Error)=>showMessage(e.message,"error")});
  const publishAssessment=useMutation({mutationFn:(id:string)=>learningAssessmentService.publishAssessment(id,user!.id),onSuccess:()=>{setMessage(t("teacherAuthoring.assessmentPublished"));void qc.invalidateQueries({queryKey:["learning","authoring","assessments"]});},onError:(e:Error)=>setMessage(e.message)});
  const addAssignmentItem=useMutation({mutationFn:async(input:{itemType:"content"|"assessment";id:string})=>{
    if(!activeAssignmentId||!organizationId)throw new Error(t("teacherAuthoringValidation.createOrSelectAssignment"));
    if(!draftAssignments.some((assignment)=>assignment.id===activeAssignmentId))throw new Error(t("teacherAuthoringValidation.selectDraftAssignment"));
    if(input.itemType==="assessment"){
      const candidate=assessments.data?.find(item=>item.id===input.id);
      if(!candidate||candidate.status!=="published")throw new Error(t("teacherAuthoringValidation.onlyPublishedAssessments"));
      if(candidate.organizationId&&candidate.organizationId!==organizationId)throw new Error(t("teacherAuthoringValidation.assessmentOrganizationMismatch"));
      if(candidate.curriculumId!==curriculumId||candidate.gradeLevelId!==gradeLevelId||candidate.subjectId!==activeSubjectId)throw new Error(t("teacherAuthoringValidation.assessmentScopeMismatch"));
    } else {
      const candidate=content.data?.find(item=>item.id===input.id);
      if(!candidate||candidate.status!=="published")throw new Error(t("teacherAuthoringValidation.onlyPublishedContent"));
      if(candidate.organizationId&&candidate.organizationId!==organizationId)throw new Error(t("teacherAuthoringValidation.contentOrganizationMismatch"));
      const mappings=await learningContentService.listContentObjectives(candidate.id);
      if(!mappings.some(mapping=>scopedObjectives.some(objective=>objective.id===mapping.objectiveId)))throw new Error(t("teacherAuthoringValidation.contentScopeMismatch"));
    }
    return learningAssignmentsService.addItem({organizationId,assignmentId:activeAssignmentId,itemType:input.itemType,contentItemId:input.itemType==="content"?input.id:null,assessmentId:input.itemType==="assessment"?input.id:null,sequenceNo:(assignmentItems.data?.length??0)+1,required:true});
  },onSuccess:()=>{showMessage(t("teacherAuthoring.learningItemAttached"),"success");setSelectedContentId("");setSelectedAssessmentId("");void assignmentItems.refetch();},onError:(e:Error)=>setMessage(e.message)});
  const publishAssignment=useMutation({mutationFn:async()=>{
    if(!activeAssignmentId)throw new Error(t("teacherAuthoringValidation.selectDraftFirst"));
    if(!draftAssignments.some((assignment)=>assignment.id===activeAssignmentId))throw new Error(t("teacherAuthoringValidation.publishedAssignmentLocked"));
    if(!assignmentItems.data?.length)throw new Error(t("teacherAuthoringValidation.attachItemBeforePublish"));
    return learningAssignmentsService.publishAssignment(activeAssignmentId);
  },onMutate:()=>showMessage(t("teacherAuthoring.publishingAssignment"),"info"),onSuccess:()=>{
    showMessage(t("teacherAuthoring.assignmentPublished"),"success");
    void teacherAssignments.refetch();
    void assignmentItems.refetch();
    void qc.invalidateQueries({queryKey:["learning","authoring","all-assignments"]});
  },onError:(e:Error)=>showMessage(t("teacherAuthoring.assignmentPublishFailed")+": "+e.message,"error")});


  if(!user)return <Panel title={t("teacherAuthoring.title")}><p>{t("teacherAuthoring.signIn")}</p></Panel>;
  if(classes.isPending)return <div className="h-64 animate-pulse rounded-2xl bg-slate-200"/>;
  if(classes.isError)return <Panel title={t("teacherAuthoring.title")}><p>{t("teacherAuthoring.loadError")}</p></Panel>;

  const attachedContentCount=assignmentItems.data?.filter(i=>i.itemType==="content").length??0;
  const attachedAssessmentCount=assignmentItems.data?.filter(i=>i.itemType==="assessment").length??0;
  const canPublish=Boolean(selectedIsDraft)&&!publishAssignment.isPending&&Boolean(assignmentItems.data?.length);

  return <div className="mx-auto max-w-6xl space-y-6">
    <div><Link to="/teacher" className="inline-flex items-center gap-2 text-sm text-slate-500"><ArrowLeft size={16}/>{t("teacherAuthoring.back")}</Link><h1 className="mt-3 text-2xl font-bold text-slate-900">{t("teacherAuthoring.title")}</h1><p className="mt-2 text-sm text-slate-500">{t("teacherAuthoring.intro")}</p></div>
    <Panel title={t("teacherAuthoring.context")}><Field label={t("teacherAuthoring.teacherClass")}><select value={activeClassGroupId} onChange={e=>{setClassGroupId(e.target.value);setClassSubjectId("");setAssignmentId("");setObjectiveId("");setSelectedQuestionId("");setSelectedContentId("");setSelectedAssessmentId("");setMessage(null);}} className="input"><option value="">{t("teacherAuthoring.selectClass")}</option>{classes.data?.map(x=><option key={x.classGroup.id} value={x.classGroup.id}>{x.classGroup.name}</option>)}</select></Field><Field label={t("teacherAuthoring.subject")}><select value={activeSubjectId} onChange={e=>{setClassSubjectId(e.target.value);setObjectiveId("");setSelectedQuestionId("");setSelectedContentId("");setSelectedAssessmentId("");setMessage(null);}} className="input" disabled={!selected?.subjects.length}><option value="">{t("teacherAuthoring.selectSubject")}</option>{selected?.subjects.map(subject=><option key={subject.subjectId} value={subject.subjectId}>{subject.subject.name}</option>)}</select></Field><p className="text-xs text-slate-500">{t("teacherAuthoring.curriculum")}: {curriculumId||t("teacherAuthoring.notSet")} · {t("teacherAuthoring.grade")}: {gradeLevelId||t("teacherAuthoring.notSet")}</p></Panel>
    {message&&<div className={`flex items-start gap-3 rounded-xl border p-4 text-sm font-medium ${messageKind==="error"?"border-red-300 bg-red-50 text-red-800":messageKind==="success"?"border-emerald-300 bg-emerald-50 text-emerald-800":"border-blue-300 bg-blue-50 text-blue-800"}`}>{messageKind==="error"?<AlertCircle size={18} className="mt-0.5 shrink-0"/>:<CheckCircle2 size={18} className="mt-0.5 shrink-0"/>}<span>{message}</span></div>}
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title={t("teacherAuthoring.contentLibrary")} icon={<BookOpen size={18}/>}>
        <div className="space-y-3"><Field label={t("teacherAuthoring.code")}><input value={contentCode} onChange={e=>setContentCode(e.target.value)} className="input" placeholder={t("teacherAuthoring.contentCodePlaceholder")}/></Field><Field label={t("teacherAuthoring.titleField")}><input value={contentTitle} onChange={e=>setContentTitle(e.target.value)} className="input" placeholder={t("teacherAuthoring.contentTitlePlaceholder")}/></Field><Field label={t("teacherAuthoring.type")}><select value={contentType} onChange={e=>setContentType(e.target.value as typeof contentType)} className="input"><option value="lesson">{t("teacherAuthoring.lesson")}</option><option value="worksheet">{t("teacherAuthoring.worksheet")}</option><option value="reading">{t("teacherAuthoring.reading")}</option></select></Field><Field label={t("teacherAuthoring.objective")}><select value={objectiveId} onChange={e=>setObjectiveId(e.target.value)} className="input"><option value="">{t("teacherAuthoring.selectObjective")}</option>{scopedObjectives.map(o=><option key={o.id} value={o.id}>{o.code} — {o.name}</option>)}</select></Field><Field label={t("teacherAuthoring.body")}><textarea value={contentText} onChange={e=>setContentText(e.target.value)} rows={5} className="input" placeholder={t("teacherAuthoring.contentPlaceholder")}/></Field><button disabled={!organizationId||!activeSubjectId||!selectedObjectiveIsValid||alignments.isPending||alignments.isError||createContent.isPending} onClick={()=>createContent.mutate()} className="btn"><Plus size={16}/>{t("teacherAuthoring.createDraft")}</button></div>
        <div className="mt-6 space-y-2">{content.data?.slice(0,8).map(c=><div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3"><div><p className="font-medium">{c.title}</p><p className="text-xs text-slate-500">{c.code} · {statusLabel(c.status)}</p></div>{c.status!=="published"&&<button onClick={()=>publishContent.mutate(c.id)} className="text-xs font-semibold text-slate-700">{t("teacherAuthoring.publish")}</button>}</div>)}</div>
      </Panel>
      <Panel title={t("teacherAuthoring.questionBank")} icon={<FileQuestion size={18}/>}>
        <div className="space-y-3"><Field label={t("teacherAuthoring.code")}><input value={questionCode} onChange={e=>setQuestionCode(e.target.value)} className="input" placeholder={t("teacherAuthoring.questionCodePlaceholder")}/></Field><Field label={t("teacherAuthoring.type")}><select value={questionType} onChange={e=>setQuestionType(e.target.value as typeof questionType)} className="input"><option value="single_choice">{t("teacherAuthoring.singleChoice")}</option><option value="true_false">{t("teacherAuthoring.trueFalse")}</option></select></Field><Field label={t("teacherAuthoring.prompt")}><textarea value={questionPrompt} onChange={e=>setQuestionPrompt(e.target.value)} rows={4} className="input" placeholder={t("teacherAuthoring.promptPlaceholder")}/></Field><Field label={t("teacherAuthoring.configuration")}><textarea value={questionConfig} onChange={e=>setQuestionConfig(e.target.value)} rows={3} className="input" placeholder='{"options":[{"key":"a","label":"Option A"},{"key":"b","label":"Option B"}],"correct_option_id":"a"}'/></Field><Field label={t("teacherAuthoring.objective")}><select value={objectiveId} onChange={e=>setObjectiveId(e.target.value)} className="input"><option value="">{t("teacherAuthoring.selectObjective")}</option>{scopedObjectives.map(o=><option key={o.id} value={o.id}>{o.code} — {o.name}</option>)}</select></Field><button type="button" disabled={!activeSubjectId||!selectedObjectiveIsValid||alignments.isPending||alignments.isError||createQuestion.isPending} onClick={()=>{if(!organizationId||!activeSubjectId||!selectedObjectiveIsValid||alignments.isError){showMessage(t("teacherAuthoringValidation.selectValidQuestionScope"),"error");return;}createQuestion.mutate();}} className="btn disabled:cursor-wait disabled:opacity-60"><Plus size={16}/>{createQuestion.isPending?t("teacherAuthoring.creatingQuestion"):t("teacherAuthoring.createQuestion")}</button>{!organizationId&&<p className="text-sm text-amber-700">{t("teacherAuthoring.questionWaiting")}</p>}</div>
        <div className="mt-6 space-y-2">{questions.data?.slice(0,8).map(q=><div key={q.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3"><div><p className="font-medium">{q.code}</p><p className="text-xs text-slate-500">{q.questionType} · {statusLabel(q.status)}</p></div>{q.status!=="published"&&<button onClick={()=>publishQuestion.mutate(q.id)} className="text-xs font-semibold text-slate-700">{t("teacherAuthoring.publish")}</button>}</div>)}</div>
      </Panel>
      <Panel title={t("teacherAuthoring.assessmentBuilder")} icon={<ClipboardCheck size={18}/>}>
        <div className="space-y-3"><Field label={t("teacherAuthoring.code")}><input value={assessmentCode} onChange={e=>setAssessmentCode(e.target.value)} className="input" placeholder={t("teacherAuthoring.assessmentCodePlaceholder")}/></Field><Field label={t("teacherAuthoring.titleField")}><input value={assessmentTitle} onChange={e=>setAssessmentTitle(e.target.value)} className="input" placeholder={t("teacherAuthoring.assessmentTitlePlaceholder")}/></Field><Field label={t("teacherAuthoring.type")}><select value={assessmentType} onChange={e=>setAssessmentType(e.target.value as typeof assessmentType)} className="input"><option value="practice">{t("teacherAuthoring.practice")}</option><option value="quiz">{t("teacherAuthoring.quiz")}</option><option value="test">{t("teacherAuthoring.test")}</option></select></Field><Field label={t("teacherAuthoring.question")}><select value={selectedQuestionId} onChange={e=>setSelectedQuestionId(e.target.value)} className="input"><option value="">{t("teacherAuthoring.selectQuestion")}</option>{questions.data?.map(q=><option key={q.id} value={q.id}>{q.code} — {statusLabel(q.status)}</option>)}</select></Field><button type="button" onClick={()=>{if(createAssessment.isPending){showMessage(t("teacherAuthoringValidation.assessmentAlreadyRunning"),"info");return;}showMessage(t("teacherAuthoringValidation.assessmentCreationStarted"),"info");if(!organizationId){showMessage(t("teacherAuthoringValidation.classOrganizationMissing"),"error");return;}createAssessment.mutate();}} className="btn min-h-11 cursor-pointer"><Plus size={16}/>{createAssessment.isPending?t("teacherAuthoring.creatingAssessmentAction"):t("teacherAuthoring.createDraftAssessment")}</button><div role="status" aria-live="polite" className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">{createAssessment.isPending?t("teacherAuthoring.creatingAssessment"):createAssessment.isError?(createAssessment.error instanceof Error?createAssessment.error.message:t("teacherAuthoring.assessmentFailed")):createAssessment.isSuccess?t("teacherAuthoring.assessmentCreated"):message&&messageKind==="error"?message:message?message:t("teacherAuthoring.assessmentHelp")}</div>{!organizationId&&<p className="text-sm text-amber-700">{t("teacherAuthoring.assessmentWaiting")}</p>}</div>
        <div className="mt-6 space-y-2">{assessments.data?.slice(0,8).map(a=><div key={a.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3"><div><p className="font-medium">{a.title}</p><p className="text-xs text-slate-500">{a.code} · {statusLabel(a.status)}</p></div>{a.status!=="published"&&<button onClick={()=>publishAssessment.mutate(a.id)} className="text-xs font-semibold text-slate-700">{t("teacherAuthoring.publish")}</button>}</div>)}</div>
      </Panel>
      <Panel title={t("teacherAuthoring.assignmentBuilder")} icon={<Send size={18}/>}>
        <div className="rounded-xl border-2 border-blue-200 bg-blue-50 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div><p className="text-xs font-bold uppercase tracking-wide text-blue-700">{t("teacherAuthoring.stepOne")}</p><h3 className="mt-1 text-lg font-bold text-slate-900">{t("teacherAuthoring.chooseDraft")}</h3><p className="mt-1 text-sm text-slate-600">{t("teacherAuthoring.draftOnly")}</p></div>
            <Link to="/teacher/assignments/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"><Plus size={16}/>{t("teacherAuthoring.createNewDraft")}</Link>
          </div>
          <div className="mt-4">
            {draftAssignments.length>0?<Field label={t("teacherAuthoring.draftAssignment")}><select value={activeAssignmentId} onChange={e=>setAssignmentId(e.target.value)} className="input border-blue-300 bg-white font-medium"><option value="">{t("teacherAuthoring.selectDraft")}</option>{draftAssignments.map(a=><option key={a.id} value={a.id}>{a.title} · {a.code}</option>)}</select></Field>:<div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="font-semibold text-amber-900">{t("teacherAuthoring.noDrafts")}</p><p className="mt-1 text-sm text-amber-800">{t("teacherAuthoring.createDraftFirst")}</p><Link to="/teacher/assignments/new" className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-amber-900 underline"><Plus size={15}/>{t("teacherAuthoring.createDraftAssignment")}</Link></div>}
          </div>
          {selectedAssignment&&<div className="mt-3 flex items-center justify-between rounded-lg bg-white px-3 py-2 text-sm"><span><span className="font-semibold">{selectedAssignment.title}</span> · {selectedAssignment.code}</span><span className={`rounded-full px-2 py-1 text-xs font-bold ${selectedIsPublished?"bg-emerald-100 text-emerald-700":"bg-amber-100 text-amber-800"}`}>{statusLabel(selectedAssignment.status)}</span></div>}
          {publishedAssignments.length>0&&<details className="mt-4 rounded-lg border border-slate-200 bg-white p-3"><summary className="cursor-pointer text-sm font-semibold text-slate-700">{t("teacherAuthoring.publishedAssignments")} {publishedAssignments.length})</summary><div className="mt-2 space-y-2">{publishedAssignments.map(a=><div key={a.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"><span>{a.title} · {a.code}</span><span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-700">{t("teacherAuthoring.published")}</span></div>)}</div></details>}
        </div>
        <div className="mt-4 rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{t("teacherAuthoring.stepTwo")}</p>
          <h3 className="mt-1 text-lg font-bold text-slate-900">{t("teacherAuthoring.attachItems")}</h3>
          <p className="mt-1 text-sm text-slate-600">{t("teacherAuthoring.attachHelp")}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4"><Field label={t("teacherAuthoring.publishedContent")}><select value={selectedContentId} onChange={e=>setSelectedContentId(e.target.value)} className="input" disabled={!selectedIsDraft}><option value="">{t("teacherAuthoring.selectContent")}</option>{content.data?.filter(x=>x.status==="published").map(x=><option key={x.id} value={x.id}>{x.title} · {x.code}</option>)}</select></Field><button disabled={!selectedIsDraft||!selectedContentId||addAssignmentItem.isPending} onClick={()=>addAssignmentItem.mutate({itemType:"content",id:selectedContentId})} className="btn mt-3 w-full justify-center"><Plus size={16}/>{t("teacherAuthoring.attachContent")}</button></div>
            <div className="rounded-xl border border-slate-200 p-4"><Field label={t("teacherAuthoring.publishedAssessment")}><select value={selectedAssessmentId} onChange={e=>setSelectedAssessmentId(e.target.value)} className="input" disabled={!selectedIsDraft}><option value="">{t("teacherAuthoring.selectAssessment")}</option>{assessments.data?.filter(x=>x.status==="published").map(x=><option key={x.id} value={x.id}>{x.title} · {x.code}</option>)}</select></Field><button disabled={!selectedIsDraft||!selectedAssessmentId||addAssignmentItem.isPending} onClick={()=>addAssignmentItem.mutate({itemType:"assessment",id:selectedAssessmentId})} className="btn mt-3 w-full justify-center"><Plus size={16}/>{t("teacherAuthoring.attachAssessment")}</button></div>
          </div>
          <div className="mt-4 rounded-xl bg-slate-50 p-4"><p className="text-sm font-semibold text-slate-800">{t("teacherAuthoring.attached")}</p>{assignmentItems.isPending?<p className="mt-2 text-sm text-slate-500">{t("teacherAuthoring.loadingItems")}</p>:assignmentItems.data?.length?<div className="mt-2 space-y-2">{assignmentItems.data.map(i=><div key={i.id} className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"><span className="font-medium capitalize">{itemTypeLabel(i.itemType)}</span><span className="text-slate-500">{t("teacherAuthoring.sequence")} {i.sequenceNo} · {i.required?t("teacherAuthoring.required"):t("teacherAuthoring.optional")}</span></div>)}</div>:<p className="mt-2 text-sm font-medium text-amber-700">{t("teacherAuthoring.noItems")}</p>}</div>
        </div>
        <div className="mt-4 rounded-xl border-2 border-slate-900 bg-slate-50 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{t("teacherAuthoring.stepThree")}</p>
          <h3 className="mt-1 text-lg font-bold text-slate-900">{t("teacherAuthoring.validatePublish")}</h3>
          <p className="mt-1 text-sm text-slate-600">{selectedIsPublished?"This assignment is already published and ready for students.":!selectedIsDraft?"Select a draft assignment above.":!assignmentItems.data?.length?"Attach at least one published learning item.":"Everything is ready. The system will validate the attached content and assessments before publishing."}</p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold"><span className="rounded-full bg-white px-3 py-1 ring-1 ring-slate-200">{attachedContentCount} content</span><span className="rounded-full bg-white px-3 py-1 ring-1 ring-slate-200">{attachedAssessmentCount} assessment</span></div>
          <button disabled={!canPublish} onClick={()=>publishAssignment.mutate()} className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-base font-bold text-white shadow-sm hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 sm:w-auto"><Send size={18}/>{publishAssignment.isPending?t("teacherAuthoring.validating"):t("teacherAuthoring.publishAssignment")}</button>
          {selectedIsPublished&&<p className="mt-2 text-sm font-medium text-emerald-700">{t("teacherAuthoring.alreadyPublished")}</p>}
          {selectedIsDraft&&!assignmentItems.data?.length&&<p className="mt-2 text-sm font-medium text-amber-700">{t("teacherAuthoring.attachBeforePublish")}</p>}
        </div>
      </Panel>
    </div>
    <p className="text-xs text-slate-400">The academic catalog currently contains {skills.data?.length??0} skills, {topics.data?.length??0} topics, and {objectives.data?.length??0} learning objectives.</p>
  </div>;
}
function Panel({title,icon,children}:{title:string;icon?:ReactNode;children:ReactNode}){return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-sm"><h2 className="flex items-center gap-2 font-semibold text-slate-900">{icon}{title}</h2><div className="mt-4">{children}</div></section>}
function Field({label,children}:{label:string;children:ReactNode}){return <label className="block space-y-2"><span className="text-sm font-medium text-slate-700">{label}</span>{children}</label>}
