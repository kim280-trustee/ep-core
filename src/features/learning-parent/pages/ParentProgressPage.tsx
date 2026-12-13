import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Award, Bell, BookOpen, CalendarDays, MessageSquare, Target, TrendingUp, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@/core/auth";
import { learningParentService } from "../services/learning-parent.service";
import type { LearningParentOverview } from "../types/learning-parent.types";

type Language="en"|"th";
const copy={
  en:{portal:"E&P Learning Parent Portal",title:"Children's Progress",intro:"Monitor verified academic results, completed work, strengths, and areas that need attention.",none:"No linked children yet.",noneHelp:"A school administrator or teacher must link a child to this parent account before progress can be displayed.",signIn:"Sign in to view the parent portal.",load:"Parent progress could not be loaded.",secure:"Only children explicitly linked to your parent account are shown.",average:"Current average",xp:"Learning XP",streak:"Learning streak",badges:"Badges unlocked",badgesUnlocked:"Achievements",rewardHistory:"Recent rewards",noRewards:"No rewards earned yet.",rewardNotifications:"Achievement notifications",noRewardNotifications:"No achievement notifications yet.",unread:"Not yet seen by student",read:"Seen by student",noGrades:"No finalized grades",grade:"Grade",masteryState:"Mastery state",student:"Student",status:"Status",assignments:"Assignments",completed:"completed",inProgress:"in progress",subjects:"Subjects graded",finalized:"finalized records",objectives:"Objectives",attention:"needing attention",comments:"Teacher comments",recent:"recent comments",performance:"Subject performance",strengths:"Learning strengths & improvement",objective:"Learning objective",masteryEmpty:"Mastery information will appear after more learning evidence is recorded.",assignmentProgress:"Assignment progress",due:"Due",noDue:"No due date",reminders:"Assignment reminders",overdue:"Overdue",dueSoon:"Due soon",teacherComments:"Teacher comments",completedStatus:"Completed",inProgressStatus:"In progress",notStartedStatus:"Not started",noAssignments:"No assignments have been assigned yet.",recommendationPractice:"Practice",recommendationReview:"Review",recommendationExtend:"Extend learning",noComments:"No teacher comments have been recorded.",recommendation:"learning recommendation",recommendations:"learning recommendations",available:"available for this student",recommendationDetails:"Learning recommendations",reason:"Why",generated:"Generated",language:"Language",vocabularyProgress:"Dictionary progress",vocabularyCount:"Published words",practicedCount:"Words practiced",knownCount:"Marked known",dueCount:"Due to review",reviewAttempts:"Review attempts",accuracy:"Practice accuracy",vocabularyUnavailable:"Vocabulary progress is not available right now.",attendanceProgress:"Attendance (last 30 submitted sessions)",attendanceSessions:"Submitted sessions",present:"Present",absent:"Absent",late:"Late",excused:"Excused",latestAttendance:"Latest attendance",noAttendance:"No submitted attendance records are available yet.",attendanceUnavailable:"Attendance summary is not available right now.",languageLoadError:"The saved language preference could not be loaded. English is shown until it can be retrieved.",languageSaveError:"The language preference could not be saved. Please try again.",downloadCsv:"Download progress CSV",days:"days"},
  th:{portal:"เธเธญเธฃเนเธ—เธฑเธฅเธเธนเนเธเธเธเธฃเธญเธ E&P Learning",title:"เธเธงเธฒเธกเธเนเธฒเธงเธซเธเนเธฒเธเธญเธเธเธธเธ•เธฃเธซเธฅเธฒเธ",intro:"เธ•เธดเธ”เธ•เธฒเธกเธเธฅเธเธฒเธฃเน€เธฃเธตเธขเธเธ—เธตเนเธขเธทเธเธขเธฑเธเนเธฅเนเธง เธเธฒเธเธ—เธตเนเธ—เธณเธชเธณเน€เธฃเนเธ เธเธธเธ”เนเธเนเธ เนเธฅเธฐเธ”เนเธฒเธเธ—เธตเนเธเธงเธฃเนเธ”เนเธฃเธฑเธเธเธฒเธฃเธ”เธนเนเธฅเน€เธเธดเนเธกเน€เธ•เธดเธก",none:"เธขเธฑเธเนเธกเนเธกเธตเธเธธเธ•เธฃเธซเธฅเธฒเธเธ—เธตเนเน€เธเธทเนเธญเธกเนเธขเธ",noneHelp:"เธเธนเนเธ”เธนเนเธฅเธฃเธฐเธเธเธเธญเธเนเธฃเธเน€เธฃเธตเธขเธเธซเธฃเธทเธญเธเธฃเธนเธ•เนเธญเธเน€เธเธทเนเธญเธกเนเธขเธเธเธธเธ•เธฃเธซเธฅเธฒเธเธเธฑเธเธเธฑเธเธเธตเธเธนเนเธเธเธเธฃเธญเธเธเธตเนเธเนเธญเธเธเธถเธเธเธฐเนเธชเธ”เธเธเนเธญเธกเธนเธฅเนเธ”เน",signIn:"เน€เธเนเธฒเธชเธนเนเธฃเธฐเธเธเน€เธเธทเนเธญเธ”เธนเธเธญเธฃเนเธ—เธฑเธฅเธเธนเนเธเธเธเธฃเธญเธ",load:"เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เนเธซเธฅเธ”เธเนเธญเธกเธนเธฅเธเธงเธฒเธกเธเนเธฒเธงเธซเธเนเธฒเธเธญเธเธเธธเธ•เธฃเธซเธฅเธฒเธเนเธ”เน",secure:"เธเธฐเนเธชเธ”เธเน€เธเธเธฒเธฐเธเธธเธ•เธฃเธซเธฅเธฒเธเธ—เธตเนเน€เธเธทเนเธญเธกเนเธขเธเธเธฑเธเธเธฑเธเธเธตเธเธนเนเธเธเธเธฃเธญเธเธเธญเธเธเธธเธ“เน€เธ—เนเธฒเธเธฑเนเธ",average:"เธเนเธฒเน€เธเธฅเธตเนเธขเธเธฑเธเธเธธเธเธฑเธ",xp:"XP เธเธฒเธฃเน€เธฃเธตเธขเธเธฃเธนเน",streak:"เธชเธ–เธดเธ•เธดเธเธฒเธฃเน€เธฃเธตเธขเธเธ•เนเธญเน€เธเธทเนเธญเธ",badges:"เน€เธซเธฃเธตเธขเธเธ•เธฃเธฒเธ—เธตเนเนเธ”เนเธฃเธฑเธ",badgesUnlocked:"เธเธงเธฒเธกเธชเธณเน€เธฃเนเธ",rewardHistory:"เธฃเธฒเธเธงเธฑเธฅเธฅเนเธฒเธชเธธเธ”",noRewards:"เธขเธฑเธเนเธกเนเธกเธตเธฃเธฒเธเธงเธฑเธฅ",rewardNotifications:"เธเธฒเธฃเนเธเนเธเน€เธ•เธทเธญเธเธเธงเธฒเธกเธชเธณเน€เธฃเนเธ",noRewardNotifications:"เธขเธฑเธเนเธกเนเธกเธตเธเธฒเธฃเนเธเนเธเน€เธ•เธทเธญเธเธเธงเธฒเธกเธชเธณเน€เธฃเนเธ",unread:"เธเธฑเธเน€เธฃเธตเธขเธเธขเธฑเธเนเธกเนเธญเนเธฒเธ",read:"เธเธฑเธเน€เธฃเธตเธขเธเธญเนเธฒเธเนเธฅเนเธง",noGrades:"เธขเธฑเธเนเธกเนเธกเธตเธเธฅเธเธฒเธฃเน€เธฃเธตเธขเธเธ—เธตเนเธชเธฃเธธเธเนเธฅเนเธง",grade:"เน€เธเธฃเธ”",masteryState:"เธชเธ–เธฒเธเธฐเธเธงเธฒเธกเน€เธเธตเนเธขเธงเธเธฒเธ",student:"เธเธฑเธเน€เธฃเธตเธขเธ",status:"เธชเธ–เธฒเธเธฐ",assignments:"เธเธฒเธเธ—เธตเนเนเธ”เนเธฃเธฑเธเธกเธญเธเธซเธกเธฒเธข",completed:"เน€เธชเธฃเนเธเนเธฅเนเธง",inProgress:"เธเธณเธฅเธฑเธเธ—เธณ",subjects:"เธงเธดเธเธฒเธ—เธตเนเธกเธตเธเธฅเธเธฒเธฃเน€เธฃเธตเธขเธ",finalized:"เธฃเธฒเธขเธเธฒเธฃเธ—เธตเนเธชเธฃเธธเธเนเธฅเนเธง",objectives:"เธเธธเธ”เธเธฃเธฐเธชเธเธเนเธเธฒเธฃเน€เธฃเธตเธขเธเธฃเธนเน",attention:"เธเธงเธฃเธ•เธดเธ”เธ•เธฒเธก",comments:"เธเธงเธฒเธกเธเธดเธ”เน€เธซเนเธเธเธฒเธเธเธฃเธน",recent:"เธเธงเธฒเธกเธเธดเธ”เน€เธซเนเธเธฅเนเธฒเธชเธธเธ”",performance:"เธเธฅเธเธฒเธฃเน€เธฃเธตเธขเธเธฃเธฒเธขเธงเธดเธเธฒ",strengths:"เธเธธเธ”เนเธเนเธเนเธฅเธฐเธ”เนเธฒเธเธ—เธตเนเธเธงเธฃเธเธฑเธ’เธเธฒ",objective:"เธเธธเธ”เธเธฃเธฐเธชเธเธเนเธเธฒเธฃเน€เธฃเธตเธขเธเธฃเธนเน",masteryEmpty:"เธเนเธญเธกเธนเธฅเธเธงเธฒเธกเน€เธเธตเนเธขเธงเธเธฒเธเธเธฐเนเธชเธ”เธเน€เธกเธทเนเธญเธกเธตเธซเธฅเธฑเธเธเธฒเธเธเธฒเธฃเน€เธฃเธตเธขเธเธฃเธนเนเน€เธเธดเนเธกเธเธถเนเธ",assignmentProgress:"เธเธงเธฒเธกเธเธทเธเธซเธเนเธฒเธเธญเธเธเธฒเธ",due:"เธเธณเธซเธเธ”เธชเนเธ",noDue:"เนเธกเนเธกเธตเธเธณเธซเธเธ”เธชเนเธ",reminders:"เธเธฒเธฃเนเธเนเธเน€เธ•เธทเธญเธเธเธฒเธ",overdue:"เน€เธฅเธขเธเธณเธซเธเธ”เธชเนเธ",dueSoon:"เนเธเธฅเนเธ–เธถเธเธเธณเธซเธเธ”เธชเนเธ",teacherComments:"เธเธงเธฒเธกเธเธดเธ”เน€เธซเนเธเธเธฒเธเธเธฃเธน",completedStatus:"เน€เธชเธฃเนเธเนเธฅเนเธง",inProgressStatus:"เธเธณเธฅเธฑเธเธ—เธณ",notStartedStatus:"เธขเธฑเธเนเธกเนเน€เธฃเธดเนเธก",noAssignments:"เธขเธฑเธเนเธกเนเธกเธตเธเธฒเธเธ—เธตเนเนเธ”เนเธฃเธฑเธเธกเธญเธเธซเธกเธฒเธข",recommendationPractice:"เธเธถเธเธเธ",recommendationReview:"เธ—เธเธ—เธงเธ",recommendationExtend:"เธ•เนเธญเธขเธญเธ”เธเธฒเธฃเน€เธฃเธตเธขเธเธฃเธนเน",noComments:"เธขเธฑเธเนเธกเนเธกเธตเธเธงเธฒเธกเธเธดเธ”เน€เธซเนเธเธเธฒเธเธเธฃเธน",recommendation:"เธเธณเนเธเธฐเธเธณเธเธฒเธฃเน€เธฃเธตเธขเธเธฃเธนเน",recommendations:"เธเธณเนเธเธฐเธเธณเธเธฒเธฃเน€เธฃเธตเธขเธเธฃเธนเน",available:"เธฃเธฒเธขเธเธฒเธฃเธชเธณเธซเธฃเธฑเธเธเธฑเธเน€เธฃเธตเธขเธเธเธเธเธตเน",recommendationDetails:"เธเธณเนเธเธฐเธเธณเธเธฒเธฃเน€เธฃเธตเธขเธเธฃเธนเน",reason:"เน€เธซเธ•เธธเธเธฅ",generated:"เธชเธฃเนเธฒเธเน€เธกเธทเนเธญ",language:"เธ เธฒเธฉเธฒ",vocabularyProgress:"เธเธงเธฒเธกเธเนเธฒเธงเธซเธเนเธฒเธ”เนเธฒเธเธเธณเธจเธฑเธเธ—เน",vocabularyCount:"เธเธณเธจเธฑเธเธ—เนเธ—เธตเนเน€เธเธขเนเธเธฃเน",practicedCount:"เธเธณเธ—เธตเนเธเธถเธเนเธฅเนเธง",knownCount:"เธเธณเธ—เธตเนเธฃเธนเนเนเธฅเนเธง",dueCount:"เธเธณเธ—เธตเนเธเธงเธฃเธ—เธเธ—เธงเธ",reviewAttempts:"เธเธณเธเธงเธเธเธฃเธฑเนเธเธ—เธตเนเธ—เธเธ—เธงเธ",accuracy:"เธเธงเธฒเธกเนเธกเนเธเธขเธณเนเธเธเธฒเธฃเธเธถเธ",vocabularyUnavailable:"เธเธ“เธฐเธเธตเนเนเธกเนเธชเธฒเธกเธฒเธฃเธ–เนเธชเธ”เธเธเธงเธฒเธกเธเนเธฒเธงเธซเธเนเธฒเธ”เนเธฒเธเธเธณเธจเธฑเธเธ—เนเนเธ”เน",attendanceProgress:"เธเธฒเธฃเน€เธเนเธฒเน€เธฃเธตเธขเธ (30 เธเธฃเธฑเนเธเธฅเนเธฒเธชเธธเธ”เธ—เธตเนเธชเนเธเนเธฅเนเธง)",attendanceSessions:"เธเธณเธเธงเธเธเธฃเธฑเนเธเธ—เธตเนเธชเนเธเนเธฅเนเธง",present:"เธกเธฒเน€เธฃเธตเธขเธ",absent:"เธเธฒเธ”เน€เธฃเธตเธขเธ",late:"เธกเธฒเธชเธฒเธข",excused:"เธฅเธฒ",latestAttendance:"เธงเธฑเธเธ—เธตเนเน€เธเนเธฒเน€เธฃเธตเธขเธเธฅเนเธฒเธชเธธเธ”",noAttendance:"เธขเธฑเธเนเธกเนเธกเธตเธเนเธญเธกเธนเธฅเธเธฒเธฃเน€เธเนเธฒเน€เธฃเธตเธขเธเธ—เธตเนเธชเนเธเนเธฅเนเธง",attendanceUnavailable:"เธเธ“เธฐเธเธตเนเนเธกเนเธชเธฒเธกเธฒเธฃเธ–เนเธชเธ”เธเธชเธฃเธธเธเธเธฒเธฃเน€เธเนเธฒเน€เธฃเธตเธขเธเนเธ”เน",languageLoadError:"เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เนเธซเธฅเธ”เธเธฒเธฃเธ•เธฑเนเธเธเนเธฒเธ เธฒเธฉเธฒเนเธ”เน เธเธ“เธฐเธเธตเนเธเธฐเนเธชเธ”เธเธ เธฒเธฉเธฒเธญเธฑเธเธเธคเธฉเธเธเธเธงเนเธฒเธเธฐเนเธซเธฅเธ”เธเนเธญเธกเธนเธฅเนเธ”เน",languageSaveError:"เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เธเธฑเธเธ—เธถเธเธเธฒเธฃเธ•เธฑเนเธเธเนเธฒเธ เธฒเธฉเธฒเนเธ”เน เนเธเธฃเธ”เธฅเธญเธเธญเธตเธเธเธฃเธฑเนเธ",downloadCsv:"เธ”เธฒเธงเธเนเนเธซเธฅเธ”เธฃเธฒเธขเธเธฒเธเธเธงเธฒเธกเธเนเธฒเธงเธซเธเนเธฒ CSV",days:"เธงเธฑเธ"}
} as const;
type Copy=typeof copy[Language];

function parentSystemText(value: string, language: Language): string {
  if (language !== "th") return value;
  const exact: Record<string, string> = {
    "assignment_completed": "เธ—เธณเธเธฒเธเธ—เธตเนเนเธ”เนเธฃเธฑเธเธกเธญเธเธซเธกเธฒเธขเน€เธชเธฃเนเธเนเธฅเนเธง", "assignment completed": "เธ—เธณเธเธฒเธเธ—เธตเนเนเธ”เนเธฃเธฑเธเธกเธญเธเธซเธกเธฒเธขเน€เธชเธฃเนเธเนเธฅเนเธง",
    "assessment_passed": "เธเนเธฒเธเธเธฒเธฃเธเธฃเธฐเน€เธกเธดเธ", "assessment passed": "เธเนเธฒเธเธเธฒเธฃเธเธฃเธฐเน€เธกเธดเธ",
    "weekly_quest_completed": "เธ—เธณเธ เธฒเธฃเธเธดเธเธเธฃเธฐเธเธณเธชเธฑเธเธ”เธฒเธซเนเธชเธณเน€เธฃเนเธ", "weekly quest completed": "เธ—เธณเธ เธฒเธฃเธเธดเธเธเธฃเธฐเธเธณเธชเธฑเธเธ”เธฒเธซเนเธชเธณเน€เธฃเนเธ",
    "objective_mastered": "เน€เธเธตเนเธขเธงเธเธฒเธเธเธธเธ”เธเธฃเธฐเธชเธเธเนเธเธฒเธฃเน€เธฃเธตเธขเธเธฃเธนเนเนเธฅเนเธง", "objective mastered": "เน€เธเธตเนเธขเธงเธเธฒเธเธเธธเธ”เธเธฃเธฐเธชเธเธเนเธเธฒเธฃเน€เธฃเธตเธขเธเธฃเธนเนเนเธฅเนเธง",
    "First Steps": "เธเนเธฒเธงเนเธฃเธ", "Dedicated Learner": "เธเธนเนเน€เธฃเธตเธขเธเธ—เธตเนเธกเธธเนเธเธกเธฑเนเธ",
    "English": "เธ เธฒเธฉเธฒเธญเธฑเธเธเธคเธฉ", "Mathematics": "เธเธ“เธดเธ•เธจเธฒเธชเธ•เธฃเน", "Math": "เธเธ“เธดเธ•เธจเธฒเธชเธ•เธฃเน", "Science": "เธงเธดเธ—เธขเธฒเธจเธฒเธชเธ•เธฃเน", "Social Studies": "เธชเธฑเธเธเธกเธจเธถเธเธฉเธฒ", "Computer Studies": "เธเธญเธกเธเธดเธงเน€เธ•เธญเธฃเน", "Thai Language": "เธ เธฒเธฉเธฒเนเธ—เธข",
    "mastered": "เน€เธเธตเนเธขเธงเธเธฒเธเนเธฅเนเธง", "developing": "เธเธณเธฅเธฑเธเธเธฑเธ’เธเธฒ", "needs review": "เธเธงเธฃเธ—เธเธ—เธงเธ", "needs_review": "เธเธงเธฃเธ—เธเธ—เธงเธ",
  };
  return exact[value] ?? value;
}

function parentTermText(value: string | null, language: Language): string {
  if (!value) return "";
  if (language !== "th") return value;
  return value.replace(/^Term\s+(\d+)$/i, "เธ เธฒเธเน€เธฃเธตเธขเธเธ—เธตเน $1");
}

function parentNotificationText(title: string, message: string, language: Language): { title: string; message: string } {
  if (language !== "th") return { title, message };
  let translatedTitle = title;
  const titleMap: Record<string, string> = {
    "Badge unlocked: Dedicated Learner": "เธเธฅเธ”เธฅเนเธญเธเน€เธซเธฃเธตเธขเธเธ•เธฃเธฒ: เธเธนเนเน€เธฃเธตเธขเธเธ—เธตเนเธกเธธเนเธเธกเธฑเนเธ",
    "Weekly quest completed": "เธ—เธณเธ เธฒเธฃเธเธดเธเธเธฃเธฐเธเธณเธชเธฑเธเธ”เธฒเธซเนเธชเธณเน€เธฃเนเธ",
    "Assessment passed": "เธเนเธฒเธเธเธฒเธฃเธเธฃเธฐเน€เธกเธดเธ",
    "Learning objective mastered": "เน€เธเธตเนเธขเธงเธเธฒเธเธเธธเธ”เธเธฃเธฐเธชเธเธเนเธเธฒเธฃเน€เธฃเธตเธขเธเธฃเธนเนเนเธฅเนเธง",
    "Assignment completed": "เธ—เธณเธเธฒเธเธ—เธตเนเนเธ”เนเธฃเธฑเธเธกเธญเธเธซเธกเธฒเธขเน€เธชเธฃเนเธเนเธฅเนเธง",
  };
  translatedTitle = titleMap[title] ?? title;
  const xp = message.match(/\+(\d+) XP/);
  let translatedMessage = message;
  if (xp && /Keep up your learning progress/i.test(message)) {
    translatedMessage = `เนเธ”เนเธฃเธฑเธ ${xp[1]} XP เธฃเธฑเธเธฉเธฒเธเธงเธฒเธกเธเนเธฒเธงเธซเธเนเธฒเนเธเธเธฒเธฃเน€เธฃเธตเธขเธเธฃเธนเนเธ•เนเธญเนเธ`;
    if (/unlocked an achievement badge/i.test(message)) translatedMessage += " เนเธฅเธฐเธเธธเธ“เนเธ”เนเธฃเธฑเธเน€เธซเธฃเธตเธขเธเธ•เธฃเธฒเธเธงเธฒเธกเธชเธณเน€เธฃเนเธเนเธฅเนเธง";
  }
  return { title: translatedTitle, message: translatedMessage };
}


export default function ParentProgressPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const languagePreferenceKey = ["learning", "parent", "language-preference", user?.id] as const;
  const languagePreferenceQuery = useQuery({
    queryKey: languagePreferenceKey,
    queryFn: () => learningParentService.getLanguagePreference(),
    enabled: Boolean(user?.id),
  });
  const languageMutation = useMutation({
    mutationFn: (nextLanguage: Language) => learningParentService.setLanguagePreference(nextLanguage),
    onMutate: (nextLanguage) => {
      queryClient.setQueryData(languagePreferenceKey, nextLanguage);
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: languagePreferenceKey });
    },
    onSuccess: (savedLanguage) => {
      queryClient.setQueryData(languagePreferenceKey, savedLanguage);
    },
  });
  const language: Language = languagePreferenceQuery.data ?? "en";
  const setLanguage = (nextLanguage: Language) => languageMutation.mutate(nextLanguage);
  const [now,setNow]=useState<number|null>(null);
  useEffect(()=>{
    const initial=window.setTimeout(()=>setNow(Date.now()),0);
    const interval=window.setInterval(()=>setNow(Date.now()),60_000);
    return ()=>{window.clearTimeout(initial);window.clearInterval(interval);};
  },[]);
  const t=copy[language];
  const childrenQuery = useQuery({
    queryKey:["learning","parent","children",user?.id],
    queryFn:()=>learningParentService.listChildren(user!.id),
    enabled:Boolean(user?.id),
  });
  const overviewQuery = useQuery({
    queryKey:["learning","parent","overview",childrenQuery.data?.map(x=>x.studentUserId).join(",")],
    queryFn:async()=>Promise.all((childrenQuery.data??[]).map(x=>learningParentService.getOverview(x.studentUserId))),
    enabled:Boolean(childrenQuery.data?.length),
  });

  if(!user)return <div className="rounded-2xl border bg-white p-6">{t.signIn}</div>;
  if(childrenQuery.isPending)return <div className="space-y-4"><div className="h-32 animate-pulse rounded-2xl bg-slate-200"/><div className="h-64 animate-pulse rounded-2xl bg-slate-200"/></div>;
  if(childrenQuery.isError)return <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800"><AlertCircle size={20}/><div><p className="font-semibold">{t.load}</p><p className="mt-1 text-sm">{t.secure}</p></div></div>;
  if(!childrenQuery.data?.length)return <PortalEmpty t={t} language={language} setLanguage={setLanguage}/>;
  if(overviewQuery.isPending)return <div className="space-y-4"><div className="h-32 animate-pulse rounded-2xl bg-slate-200"/><div className="h-64 animate-pulse rounded-2xl bg-slate-200"/></div>;
  if(overviewQuery.isError)return <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800"><AlertCircle size={20}/><div><p className="font-semibold">{t.load}</p><p className="mt-1 text-sm">{t.secure}</p></div></div>;
  const children=overviewQuery.data??[];

  return <div className="mx-auto max-w-6xl space-y-6">
    <PortalHeader t={t} language={language} setLanguage={setLanguage}/>
    {languagePreferenceQuery.isError && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{t.languageLoadError}</p>}
    {languageMutation.isError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{t.languageSaveError}</p>}
    <div className="space-y-6">{children.map(child=><ChildCard key={child.student.id} child={child} t={t} now={now} language={language}/>)}</div>
  </div>;
}

function PortalHeader({t,language,setLanguage}:{t:Copy;language:Language;setLanguage:(v:Language)=>void}) {
  return <section className="rounded-2xl bg-slate-900 p-6 text-white sm:p-8"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm font-medium text-slate-300">{t.portal}</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">{t.title}</h1><p className="mt-2 max-w-2xl text-sm text-slate-300">{t.intro}</p></div><div className="rounded-xl border border-white/20 p-1"><span className="px-2 text-xs text-slate-300">{t.language}</span><button onClick={()=>setLanguage("en")} className={"rounded-lg px-3 py-1 text-sm "+(language==="en"?"bg-white text-slate-900":"text-white")}>EN</button><button onClick={()=>setLanguage("th")} className={"rounded-lg px-3 py-1 text-sm "+(language==="th"?"bg-white text-slate-900":"text-white")}>เนเธ—เธข</button></div></div></section>;
}

function PortalEmpty({t,language,setLanguage}:{t:Copy;language:Language;setLanguage:(v:Language)=>void}) {
  return <div className="mx-auto max-w-6xl space-y-6"><PortalHeader t={t} language={language} setLanguage={setLanguage}/><section className="rounded-2xl border border-dashed bg-white p-10 text-center"><p className="font-semibold text-slate-900">{t.none}</p><p className="mt-2 text-sm text-slate-500">{t.noneHelp}</p></section></div>;
}

function csvCell(value: unknown) {
  const raw = value === null || value === undefined ? "" : String(value);
  // Prefix spreadsheet formula-like text before CSV quoting. Preserve ordinary
  // signed numeric values (for example, -2.5) as numbers.
  const isNumeric = /^-?\d+(?:\.\d+)?$/.test(raw.trim());
  // Skip leading ASCII whitespace/control characters before checking formula markers.
  let firstMeaningfulIndex = 0;
  while (firstMeaningfulIndex < raw.length) {
    const code = raw.charCodeAt(firstMeaningfulIndex);
    if (code > 0x20 && (code < 0x7f || code > 0x9f)) break;
    firstMeaningfulIndex += 1;
  }
  const firstMeaningfulCharacter = raw[firstMeaningfulIndex] ?? "";
  const hasFormulaPrefix = "=+-@".includes(firstMeaningfulCharacter);
  const safe = hasFormulaPrefix && !isNumeric ? "'" + raw : raw;
  return '"' + safe.replace(/"/g, '""') + '"';
}

function downloadChildProgressReport(child: LearningParentOverview, t: Copy) {
  const rows: string[][] = [
    [t.portal+" - "+t.title],
    [t.student, child.student.name],
    [t.generated, new Date().toISOString()],
    [],
    [t.assignments],
    [t.assignments, t.status, t.due],
    ...child.assignments.map(item => [item.title, progressStatusLabel(item.progressStatus, t), item.dueAt ?? ""]),
    [],
    [t.performance],
    [t.subjects, t.finalized, t.average, t.grade, t.generated],
    ...child.subjectGrades.map(item => [item.subjectName, item.termName, String(item.score), item.grade ?? "", item.finalizedAt ?? ""]),
    [],
    [t.objectives],
    [t.objective, t.average, t.masteryState],
    ...child.mastery.map(item => [item.objectiveName, String(item.score), item.state]),
    [],
    [t.title],
    [t.xp, String(child.xpTotal)],
    [t.streak+" ("+t.days+")", String(child.currentStreak)],
    [t.badges, String(child.badgesUnlocked.length)],
    [t.comments, String(child.comments.length)],
  ];
  const csv = "\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const safeName = child.student.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "student";
  anchor.href = url;
  anchor.download = `ep-learning-progress-${safeName}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ChildCard({child,t,now,language}:{child:LearningParentOverview;t:Copy;now:number|null;language:Language}) {
  const locale = language === "th" ? "th-TH" : "en-US";
  const vocabularyQuery = useQuery({
    queryKey: ["learning", "parent", "vocabulary-summary", child.student.id],
    queryFn: () => learningParentService.getVocabularySummary(child.student.id),
  });
  const attendanceQuery = useQuery({
    queryKey: ["learning", "parent", "attendance-summary", child.student.id],
    queryFn: () => learningParentService.getAttendanceSummary(child.student.id),
  });
  const completed=child.assignments.filter(x=>x.progressStatus==="completed").length;
  const inProgress=child.assignments.filter(x=>x.progressStatus==="in_progress").length;
  const latestBySubject=new Map<string,number>(); for(const grade of child.subjectGrades){if(!latestBySubject.has(grade.subjectName))latestBySubject.set(grade.subjectName,grade.score);} const currentScores=[...latestBySubject.values()]; const average=currentScores.length?currentScores.reduce((s,x)=>s+x,0)/currentScores.length:null;
  const needsReview=child.mastery.filter(x=>x.state==="needs_review"||x.state==="developing").slice(0,5);
  const reminderCutoff=now===null?0:now+7*24*60*60*1000;
  const dueAlerts=now===null?[]:child.assignments.filter(item=>item.dueAt&&item.progressStatus!=="completed"&&new Date(item.dueAt).getTime()<=reminderCutoff).sort((a,b)=>new Date(a.dueAt!).getTime()-new Date(b.dueAt!).getTime()).slice(0,5);
  return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
    <div className="border-b border-slate-100 p-6"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-xl font-bold text-slate-900">{child.student.name}</h2><p className="text-sm text-slate-500">{child.student.email}</p></div><div className="flex flex-wrap items-center gap-3"><div className="rounded-xl bg-slate-50 px-4 py-3 text-sm"><span className="text-slate-500">{t.average}</span><p className="text-xl font-bold text-slate-900">{average===null?t.noGrades:average.toFixed(1)+"%"}</p></div><button type="button" onClick={() => downloadChildProgressReport(child, t)} className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500">{t.downloadCsv}</button></div></div></div>
    <div className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4"><Metric icon={<BookOpen size={18}/>} label={t.assignments} value={String(child.assignments.length)} detail={completed+" "+t.completed+" ยท "+inProgress+" "+t.inProgress}/><Metric icon={<Zap size={18}/>} label={t.xp} value={String(child.xpTotal)} detail={t.rewardHistory}/><Metric icon={<TrendingUp size={18}/>} label={t.streak} value={child.currentStreak+" "+t.days} detail={t.streak}/><Metric icon={<Award size={18}/>} label={t.badges} value={String(child.badgesUnlocked.length)} detail={t.badgesUnlocked}/><Metric icon={<TrendingUp size={18}/>} label={t.subjects} value={String(new Set(child.subjectGrades.map(grade => grade.subjectName)).size)} detail={t.finalized}/><Metric icon={<Target size={18}/>} label={t.objectives} value={String(child.mastery.length)} detail={needsReview.length+" "+t.attention}/><Metric icon={<MessageSquare size={18}/>} label={t.comments} value={String(child.comments.length)} detail={t.recent}/></div>
    <section className="border-t border-slate-100 p-6"><div className="flex items-center gap-2"><CalendarDays size={18}/><h3 className="text-lg font-semibold text-slate-900">{t.attendanceProgress}</h3></div>{attendanceQuery.isPending?<div className="mt-3 h-20 animate-pulse rounded-xl bg-slate-100"/>:attendanceQuery.isError?<p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{t.attendanceUnavailable}</p>:attendanceQuery.data.sessionsCount===0?<p className="mt-3 rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">{t.noAttendance}</p>:<div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><Metric icon={<CalendarDays size={18}/>} label={t.attendanceSessions} value={String(attendanceQuery.data.sessionsCount)} detail={t.latestAttendance+": "+(attendanceQuery.data.latestAttendanceDate?new Date(attendanceQuery.data.latestAttendanceDate+"T00:00:00").toLocaleDateString(locale):"โ€”")}/><Metric icon={<BookOpen size={18}/>} label={t.present} value={String(attendanceQuery.data.presentCount)} detail={t.attendanceProgress}/><Metric icon={<AlertCircle size={18}/>} label={t.absent} value={String(attendanceQuery.data.absentCount)} detail={t.attendanceProgress}/><Metric icon={<TrendingUp size={18}/>} label={t.late} value={String(attendanceQuery.data.lateCount)} detail={t.attendanceProgress}/><Metric icon={<CalendarDays size={18}/>} label={t.excused} value={String(attendanceQuery.data.excusedCount)} detail={t.attendanceProgress}/></div>}</section>
    <section className="border-t border-slate-100 p-6"><h3 className="text-lg font-semibold text-slate-900">{t.vocabularyProgress}</h3>{vocabularyQuery.isPending?<div className="mt-3 h-20 animate-pulse rounded-xl bg-slate-100"/>:vocabularyQuery.isError?<p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{t.vocabularyUnavailable}</p>:<div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Metric icon={<BookOpen size={18}/>} label={t.vocabularyCount} value={String(vocabularyQuery.data.vocabularyCount)} detail={t.vocabularyProgress}/><Metric icon={<BookOpen size={18}/>} label={t.practicedCount} value={String(vocabularyQuery.data.practicedCount)} detail={t.reviewAttempts+": "+vocabularyQuery.data.reviewAttempts}/><Metric icon={<Target size={18}/>} label={t.knownCount} value={String(vocabularyQuery.data.knownCount)} detail={t.accuracy+": "+(vocabularyQuery.data.accuracyPercent===null?"โ€”":vocabularyQuery.data.accuracyPercent+"%")}/><Metric icon={<TrendingUp size={18}/>} label={t.dueCount} value={String(vocabularyQuery.data.dueCount)} detail={t.vocabularyProgress}/></div>}</section>
    <section className="border-t border-indigo-100 bg-indigo-50/50 p-6"><div className="flex items-center gap-2"><Award size={18}/><h3 className="text-lg font-semibold text-slate-900">{t.rewardHistory}</h3></div>{child.badgesUnlocked.length>0&&<div className="mt-3 flex flex-wrap gap-2">{child.badgesUnlocked.map(badge=><span key={badge} className="rounded-full border border-indigo-100 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-800">{parentSystemText(badge, language)}</span>)}</div>}{child.recentRewards.length?<div className="mt-3 grid gap-3 sm:grid-cols-2">{child.recentRewards.map(reward=><div key={reward.id} className="rounded-xl border border-indigo-100 bg-white p-3"><div className="flex items-center justify-between gap-3"><p className="text-sm font-medium text-slate-800">{parentSystemText(reward.eventType.replaceAll("_"," "), language)}</p><span className="font-bold text-indigo-700">+{reward.xpDelta} XP</span></div><p className="mt-1 text-xs text-slate-500">{new Date(reward.occurredAt).toLocaleString(locale)}</p></div>)}</div>:<p className="mt-3 text-sm text-slate-500">{t.noRewards}</p>}</section>
    <section className="border-t border-slate-100 p-6">
      <div className="flex items-center gap-2"><Bell size={18}/><h3 className="text-lg font-semibold text-slate-900">{t.rewardNotifications}</h3></div>
      {child.recentRewardNotifications.length ? <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {child.recentRewardNotifications.map((notification) => <article key={notification.id} className={"rounded-xl border p-4 " + (notification.readAt ? "border-slate-200 bg-white" : "border-indigo-200 bg-indigo-50/60")}>
          <div className="flex items-start justify-between gap-3"><p className="font-semibold text-slate-900">{parentNotificationText(notification.title, notification.message, language).title}</p><span className={"shrink-0 rounded-full px-2 py-1 text-xs font-semibold " + (notification.readAt ? "bg-slate-100 text-slate-600" : "bg-indigo-100 text-indigo-800")}>{notification.readAt ? t.read : t.unread}</span></div>
          <p className="mt-2 text-sm text-slate-600">{parentNotificationText(notification.title, notification.message, language).message}</p>
          <p className="mt-2 text-xs text-slate-500">{new Date(notification.createdAt).toLocaleString(locale)}</p>
        </article>)}
      </div> : <p className="mt-3 text-sm text-slate-500">{t.noRewardNotifications}</p>}
    </section>
    {dueAlerts.length>0&&<section className="border-t border-amber-100 bg-amber-50 p-6"><h3 className="text-lg font-semibold text-slate-900">{t.reminders}</h3><div className="mt-3 grid gap-3 sm:grid-cols-2">{dueAlerts.map(item=>{const overdue=now!==null&&new Date(item.dueAt!).getTime()<now;return <div key={item.id} className="rounded-xl border border-amber-200 bg-white p-4"><div className="flex items-start justify-between gap-3"><p className="font-medium text-slate-800">{item.title}</p><span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${overdue?"bg-red-100 text-red-700":"bg-amber-100 text-amber-700"}`}>{overdue?t.overdue:t.dueSoon}</span></div><p className="mt-2 text-xs text-slate-500">{t.due} {new Date(item.dueAt!).toLocaleDateString(locale)}</p></div>;})}</div></section>}
    <div className="grid gap-6 p-6 lg:grid-cols-2">
      <section><h3 className="text-lg font-semibold text-slate-900">{t.performance}</h3><div className="mt-3 divide-y">{child.subjectGrades.slice(0,10).map((grade,i)=><div key={grade.termName+"-"+grade.subjectName+"-"+i} className="flex items-center justify-between gap-4 py-3"><div><p className="font-medium text-slate-800">{parentSystemText(grade.subjectName, language)}</p><p className="text-xs text-slate-500">{(language === "th" ? grade.termName.replace(/^Term\s+(\d+)$/i, "เธ เธฒเธเน€เธฃเธตเธขเธเธ—เธตเน $1") : grade.termName)} ยท {grade.finalizedAt?new Date(grade.finalizedAt).toLocaleDateString(locale):""}</p></div><div className="text-right"><p className="font-semibold text-slate-900">{grade.score.toFixed(1)}%</p><p className="text-xs text-slate-500">{grade.grade??"โ€”"}</p></div></div>)}</div></section>
      <section><h3 className="text-lg font-semibold text-slate-900">{t.strengths}</h3>{child.mastery.length?<div className="mt-3 space-y-3">{child.mastery.slice(0,6).map(item=><div key={item.objectiveId} className="rounded-xl border border-slate-200 p-3"><div className="flex justify-between gap-3 text-sm"><span className="font-medium text-slate-700">{item.objectiveName}</span><span className="font-semibold">{Math.round(item.score)}% ยท {parentSystemText(item.state.replaceAll("_"," "), language)}</span></div><div className="mt-2 h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-slate-900" style={{width:Math.max(0,Math.min(100,item.score))+"%"}}/></div></div>)}</div>:<p className="mt-3 text-sm text-slate-500">{t.masteryEmpty}</p>}</section>
    </div>
    <div className="grid gap-6 border-t border-slate-100 p-6 lg:grid-cols-2">
      <section><h3 className="text-lg font-semibold text-slate-900">{t.assignmentProgress}</h3>{child.assignments.length?<div className="mt-4 space-y-3">{child.assignments.slice(0,10).map(item=><AssignmentRow key={item.id} item={item} t={t} locale={locale}/>)}</div>:<div className="mt-4 rounded-xl border border-dashed border-slate-200 p-5 text-sm text-slate-500">{t.noAssignments}</div>}</section>
      <section><h3 className="text-lg font-semibold text-slate-900">{t.teacherComments}</h3>{child.comments.length?<div className="mt-4 space-y-3">{child.comments.slice(0,5).map((comment,i)=><div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700"><p>{comment.text}</p><p className="mt-2 text-xs text-slate-500">{[comment.subjectName ? parentSystemText(comment.subjectName, language) : "", parentTermText(comment.termName, language), new Date(comment.recordedAt).toLocaleDateString(locale)].filter(Boolean).join(" ยท ")}</p></div>)}</div>:<div className="mt-4 rounded-xl border border-dashed border-slate-200 p-5 text-sm text-slate-500">{t.noComments}</div>}</section>
    </div>
    {child.recommendations.length>0&&<section className="border-t border-slate-100 bg-slate-50 p-6"><h3 className="text-lg font-semibold text-slate-900">{t.recommendationDetails}</h3><div className="mt-4 grid gap-3 sm:grid-cols-2">{child.recommendations.slice(0,5).map(item=><div key={item.id} className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex items-start justify-between gap-3"><p className="font-semibold text-slate-800">{item.objectiveName??recommendationLabel(item.type,t)}</p><span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">{recommendationLabel(item.type,t)}</span></div>{item.reason&&<p className="mt-2 text-sm text-slate-600"><span className="font-medium">{t.reason}:</span> {item.reason}</p>}<p className="mt-2 text-xs text-slate-400">{t.generated} {new Date(item.generatedAt).toLocaleDateString(locale)}</p></div>)}</div></section>}
  </section>;
}
function AssignmentRow({item,t,locale}:{item:LearningParentOverview["assignments"][number];t:Copy;locale:string}) {
  const status=item.progressStatus==="completed"?t.completedStatus:item.progressStatus==="in_progress"?t.inProgressStatus:t.notStartedStatus;
  const badge=item.progressStatus==="completed"?"bg-emerald-50 text-emerald-700":item.progressStatus==="in_progress"?"bg-amber-50 text-amber-700":"bg-slate-100 text-slate-600";
  return <div className="rounded-xl border border-slate-200 p-4"><div className="flex items-start justify-between gap-4"><div className="min-w-0"><p className="font-medium text-slate-800">{item.title}</p><p className="mt-1 text-xs text-slate-500">{item.dueAt?t.due+" "+new Date(item.dueAt).toLocaleDateString(locale):t.noDue}</p></div><span className={"shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold "+badge}>{status}</span></div></div>;
}
function progressStatusLabel(status:string,t:Copy){if(status==="completed")return t.completedStatus;if(status==="in_progress")return t.inProgressStatus;return t.notStartedStatus;}
function recommendationLabel(type:string,t:Copy){if(type==="practice")return t.recommendationPractice;if(type==="review")return t.recommendationReview;if(type==="extend")return t.recommendationExtend;return type.replaceAll("_"," ");}
function Metric({icon,label,value,detail}:{icon:ReactNode;label:string;value:string;detail:string}){return <div className="rounded-xl border border-slate-200 p-4"><div className="flex items-center gap-2 text-slate-500">{icon}<span className="text-sm">{label}</span></div><p className="mt-2 text-2xl font-bold text-slate-900">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div>}


