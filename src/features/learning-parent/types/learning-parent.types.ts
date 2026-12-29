export interface LearningParentStudentLink { id:string; organizationId:string; parentUserId:string; studentUserId:string; relationship:string; status:"active"|"inactive"; createdAt:string; updatedAt:string; }
export interface LearningParentStudent { id:string; name:string; email:string; }
export interface LearningParentSubjectGrade { subjectName:string; score:number; grade:string|null; termName:string; finalizedAt:string|null; }
export interface LearningParentAssignment { id:string; title:string; dueAt:string|null; status:string; progressStatus:string; completedAt:string|null; gradeScore:number|null; gradeMaxScore:number|null; gradePercentage:number|null; gradeFeedback:string|null; gradedAt:string|null; }
export interface LearningParentMastery { objectiveId:string; objectiveName:string; objectiveDescription:string|null; score:number; state:string; }
export interface LearningParentComment { text:string; recordedAt:string; subjectName:string|null; termName:string|null; }
export interface LearningParentRecommendation { id:string; type:string; objectiveName:string|null; reason:string|null; priority:number; generatedAt:string; }
export interface LearningParentReward { id:string; eventType:string; xpDelta:number; occurredAt:string; }
export interface LearningParentRewardNotification { id:string; title:string; message:string; createdAt:string; readAt:string|null; }
export interface LearningParentOverview { student:LearningParentStudent; subjectGrades:LearningParentSubjectGrade[]; assignments:LearningParentAssignment[]; mastery:LearningParentMastery[]; comments:LearningParentComment[]; recommendations:LearningParentRecommendation[]; xpTotal:number; currentStreak:number; badgesUnlocked:string[]; recentRewards:LearningParentReward[]; recentRewardNotifications:LearningParentRewardNotification[]; }
export interface LearningParentInvitationInput { organizationId:string; parentEmail:string; parentName:string; studentUserId:string; relationship:string; }
export interface LearningParentAttendanceSummary { sessionsCount:number; presentCount:number; absentCount:number; lateCount:number; excusedCount:number; latestAttendanceDate:string|null; }
