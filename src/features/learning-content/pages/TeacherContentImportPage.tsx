import { useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { formatImportChunkFailure, normalizeLearningObjectiveText, planResumableLessonImport, scoreLearningObjectiveText, selectNewImportQuestions } from "@/features/learning-content/utils/learning-pack-import-validation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FileUp, Upload } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { learningTeacherService } from "@/features/learning-teacher/services/learning-teacher.service";
import { useTranslation } from "@/core/i18n/useTranslation";
import {
  learningContentService,
  learningPackImportService,
  parseTeacherPackMarkdown,
  extractTeacherPackGradeCodes,
  type LearningPackImportLesson,
  type ParsedTeacherPackLesson,
} from "@/features/learning-content";

type ResolvedLesson = LearningPackImportLesson & {
  sourceNumber: number;
  sourceTitle: string;
  objectiveName: string;
  contentImportCode: string;
};

const CHUNK_SIZE = 40;

const repositoryTeacherPacks = [
  {
    id: "maths-primary-p1-p3",
    fileName: "PRIMARY-MATHEMATICS-P1-P3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-MATH-P1-P6",
    subjectCode: "MATH",
    lessonCount: 54,
    loadMarkdown: () => import("../../../../docs/learning/maths/PRIMARY-MATHEMATICS-P1-P3-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "maths-primary-p4-p6",
    fileName: "PRIMARY-MATHEMATICS-P4-P6-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-MATH-P1-P6",
    subjectCode: "MATH",
    lessonCount: 62,
    loadMarkdown: () => import("../../../../docs/learning/maths/PRIMARY-MATHEMATICS-P4-P6-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "maths-m1",
    fileName: "M1-mathematics-teacher-starter-pack.md",
    curriculumCode: "TH-MATH-M1-M6",
    subjectCode: "MATH",
    lessonCount: 9,
    loadMarkdown: () => import("../../../../docs/learning/maths/M1-mathematics-teacher-starter-pack.md?raw").then((module) => module.default),
  },
  {
    id: "maths-m2-m3",
    fileName: "M2-M3-mathematics-teacher-starter-pack.md",
    curriculumCode: "TH-MATH-M1-M6",
    subjectCode: "MATH",
    lessonCount: 24,
    loadMarkdown: () => import("../../../../docs/learning/maths/M2-M3-mathematics-teacher-starter-pack.md?raw").then((module) => module.default),
  },
  {
    id: "maths-m4-m6",
    fileName: "M4-M6-mathematics-teacher-starter-pack.md",
    curriculumCode: "TH-MATH-M1-M6",
    subjectCode: "MATH",
    lessonCount: 8,
    loadMarkdown: () => import("../../../../docs/learning/maths/M4-M6-mathematics-teacher-starter-pack.md?raw").then((module) => module.default),
  },
  {
    id: "arts-p1-m6",
    fileName: "ARTS-P1-M6-CONSOLIDATED-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "ARTS",
    lessonCount: 357,
    loadMarkdown: () => import("../../../../docs/learning/arts/ARTS-P1-M6-CONSOLIDATED-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "thai-language-p1-p3",
    fileName: "THAI-LANGUAGE-P1-P3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "THAI-LANGUAGE",
    lessonCount: 80,
    loadMarkdown: () => import("../../../../docs/learning/thai-language/THAI-LANGUAGE-P1-P3-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "thai-language-p4-p6",
    fileName: "THAI-LANGUAGE-P4-P6-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "THAI-LANGUAGE",
    lessonCount: 100,
    loadMarkdown: () => import("../../../../docs/learning/thai-language/THAI-LANGUAGE-P4-P6-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "thai-language-m1-m3",
    fileName: "THAI-LANGUAGE-M1-M3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "THAI-LANGUAGE",
    lessonCount: 103,
    loadMarkdown: () => import("../../../../docs/learning/thai-language/THAI-LANGUAGE-M1-M3-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "thai-language-m4-m6",
    fileName: "THAI-LANGUAGE-M4-M6-SHARED-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "THAI-LANGUAGE",
    lessonCount: 108,
    loadMarkdown: () => import("../../../../docs/learning/thai-language/THAI-LANGUAGE-M4-M6-SHARED-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "career-p1-p3",
    fileName: "CAREER-P1-P3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "CAREER",
    lessonCount: 9,
    loadMarkdown: () => import("../../../../docs/learning/career/CAREER-P1-P3-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "career-p4-p5",
    fileName: "CAREER-P4-P5-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "CAREER",
    lessonCount: 11,
    loadMarkdown: () => import("../../../../docs/learning/career/CAREER-P4-P5-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "career-p6-m6",
    fileName: "CAREER-P6-M6-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "CAREER",
    lessonCount: 56,
    loadMarkdown: () => import("../../../../docs/learning/career/CAREER-P6-M6-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "foreign-languages-p1-p3",
    fileName: "FOREIGN-LANGUAGES-P1-P3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "FOREIGN-LANGUAGES",
    lessonCount: 50,
    loadMarkdown: () => import("../../../../docs/learning/foreign-languages/FOREIGN-LANGUAGES-P1-P3-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "foreign-languages-p4-p6",
    fileName: "FOREIGN-LANGUAGES-P4-P6-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "FOREIGN-LANGUAGES",
    lessonCount: 60,
    loadMarkdown: () => import("../../../../docs/learning/foreign-languages/FOREIGN-LANGUAGES-P4-P6-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "foreign-languages-m1-m3",
    fileName: "FOREIGN-LANGUAGES-M1-M3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "FOREIGN-LANGUAGES",
    lessonCount: 62,
    loadMarkdown: () => import("../../../../docs/learning/foreign-languages/FOREIGN-LANGUAGES-M1-M3-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "foreign-languages-m4-m6",
    fileName: "FOREIGN-LANGUAGES-M4-M6-SHARED-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "FOREIGN-LANGUAGES",
    lessonCount: 63,
    loadMarkdown: () => import("../../../../docs/learning/foreign-languages/FOREIGN-LANGUAGES-M4-M6-SHARED-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "social-studies-m1",
    fileName: "SOCIAL-STUDIES-M1-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 45,
    loadMarkdown: () => import("../../../../docs/learning/social-studies/SOCIAL-STUDIES-M1-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "social-studies-m2",
    fileName: "SOCIAL-STUDIES-M2-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 45,
    loadMarkdown: () => import("../../../../docs/learning/social-studies/SOCIAL-STUDIES-M2-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "social-studies-m3",
    fileName: "SOCIAL-STUDIES-M3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 50,
    loadMarkdown: () => import("../../../../docs/learning/social-studies/SOCIAL-STUDIES-M3-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "social-studies-m4-m6",
    fileName: "SOCIAL-STUDIES-M4-M6-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 183,
    loadMarkdown: () => import("../../../../docs/learning/social-studies/SOCIAL-STUDIES-M4-M6-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "social-studies-p1-p3",
    fileName: "SOCIAL-STUDIES-P1-P3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 104,
    loadMarkdown: () => import("../../../../docs/learning/social-studies/SOCIAL-STUDIES-P1-P3-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "social-studies-p4",
    fileName: "SOCIAL-STUDIES-P4-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 38,
    loadMarkdown: () => import("../../../../docs/learning/social-studies/SOCIAL-STUDIES-P4-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "social-studies-p5",
    fileName: "SOCIAL-STUDIES-P5-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 36,
    loadMarkdown: () => import("../../../../docs/learning/social-studies/SOCIAL-STUDIES-P5-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "social-studies-p6",
    fileName: "SOCIAL-STUDIES-P6-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 39,
    loadMarkdown: () => import("../../../../docs/learning/social-studies/SOCIAL-STUDIES-P6-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "thai-primary-2025-p1-p3",
    fileName: "TH-PRIMARY-2025-P1-P3-COMPETENCY-IMPORT.md",
    curriculumCode: "TH-PRIMARY-2025-P1-P3",
    subjectCode: "TH68-INTEGRATED-COMPETENCIES",
    lessonCount: 24,
    loadMarkdown: () => import("../../../../docs/learning/thai-primary-2025/TH-PRIMARY-2025-P1-P3-COMPETENCY-IMPORT.md?raw").then((module) => module.default),
  },
  {
    id: "science-primary-p1-p3",
    fileName: "P1-P3-science-w1-w3-teacher-starter-pack.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SCI",
    lessonCount: 42,
    loadMarkdown: () => import("../../../../docs/learning/science/P1-P3-science-w1-w3-teacher-starter-pack.md?raw").then((module) => module.default),
  },
  {
    id: "science-primary-p4-p6",
    fileName: "P4-P6-science-w1-w3-teacher-starter-pack.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SCI",
    lessonCount: 69,
    loadMarkdown: () => import("../../../../docs/learning/science/P4-P6-science-w1-w3-teacher-starter-pack.md?raw").then((module) => module.default),
  },
  {
    id: "science-w4-2-primary-p1-p6",
    fileName: "SCIENCE-TECHNOLOGY-W4.2-P1-P6-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SCI",
    lessonCount: 28,
    loadMarkdown: () => import("../../../../docs/learning/science/SCIENCE-TECHNOLOGY-W4.2-P1-P6-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "science-m1-m3",
    fileName: "SCIENCE-M1-M3-COMPLETE-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "SCI",
    lessonCount: 174,
    loadMarkdown: () => import("../../../../docs/learning/science/SCIENCE-M1-M3-COMPLETE-IMPORT.md?raw").then((module) => module.default),
  },
  {
    id: "science-m4-m6",
    fileName: "SCIENCE-M4-M6-COMPLETE-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "SCI",
    lessonCount: 102,
    loadMarkdown: () => import("../../../../docs/learning/science/SCIENCE-M4-M6-COMPLETE-IMPORT.md?raw").then((module) => module.default),
  },
  {
    id: "biology-m4",
    fileName: "BIOLOGY-M4-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "BIOLOGY",
    lessonCount: 32,
    loadMarkdown: () => import("../../../../docs/learning/science/BIOLOGY-M4-IMPORT.md?raw").then((module) => module.default),
  },
  {
    id: "biology-m5",
    fileName: "BIOLOGY-M5-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "BIOLOGY",
    lessonCount: 39,
    loadMarkdown: () => import("../../../../docs/learning/science/BIOLOGY-M5-IMPORT.md?raw").then((module) => module.default),
  },
  {
    id: "biology-m6",
    fileName: "BIOLOGY-M6-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "BIOLOGY",
    lessonCount: 37,
    loadMarkdown: () => import("../../../../docs/learning/science/BIOLOGY-M6-IMPORT.md?raw").then((module) => module.default),
  },
  {
    id: "chemistry-m4",
    fileName: "CHEMISTRY-M4-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "CHEMISTRY",
    lessonCount: 28,
    loadMarkdown: () => import("../../../../docs/learning/science/CHEMISTRY-M4-IMPORT.md?raw").then((module) => module.default),
  },
  {
    id: "chemistry-m5",
    fileName: "CHEMISTRY-M5-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "CHEMISTRY",
    lessonCount: 38,
    loadMarkdown: () => import("../../../../docs/learning/science/CHEMISTRY-M5-IMPORT.md?raw").then((module) => module.default),
  },
  {
    id: "chemistry-m6",
    fileName: "CHEMISTRY-M6-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "CHEMISTRY",
    lessonCount: 15,
    loadMarkdown: () => import("../../../../docs/learning/science/CHEMISTRY-M6-IMPORT.md?raw").then((module) => module.default),
  },
  {
    id: "physics-m4",
    fileName: "PHYSICS-M4-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "PHYSICS",
    lessonCount: 17,
    loadMarkdown: () => import("../../../../docs/learning/science/PHYSICS-M4-IMPORT.md?raw").then((module) => module.default),
  },
  {
    id: "physics-m5",
    fileName: "PHYSICS-M5-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "PHYSICS",
    lessonCount: 26,
    loadMarkdown: () => import("../../../../docs/learning/science/PHYSICS-M5-IMPORT.md?raw").then((module) => module.default),
  },
  {
    id: "physics-m6",
    fileName: "PHYSICS-M6-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "PHYSICS",
    lessonCount: 24,
    loadMarkdown: () => import("../../../../docs/learning/science/PHYSICS-M6-IMPORT.md?raw").then((module) => module.default),
  },
  {
    id: "earth-space-m4",
    fileName: "EARTH-SPACE-M4-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "EARTH_SPACE",
    lessonCount: 12,
    loadMarkdown: () => import("../../../../docs/learning/science/EARTH-SPACE-M4-IMPORT.md?raw").then((module) => module.default),
  },
  {
    id: "earth-space-m5",
    fileName: "EARTH-SPACE-M5-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "EARTH_SPACE",
    lessonCount: 13,
    loadMarkdown: () => import("../../../../docs/learning/science/EARTH-SPACE-M5-IMPORT.md?raw").then((module) => module.default),
  },
  {
    id: "earth-space-m6",
    fileName: "EARTH-SPACE-M6-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "EARTH_SPACE",
    lessonCount: 19,
    loadMarkdown: () => import("../../../../docs/learning/science/EARTH-SPACE-M6-IMPORT.md?raw").then((module) => module.default),
  },

  {
    id: "health-pe-m1-m3",
    fileName: "HEALTH-PE-M1-M3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "HEALTH-PE",
    lessonCount: 72,
    loadMarkdown: () => import("../../../../docs/learning/health-pe/HEALTH-PE-M1-M3-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "health-pe-m4-m6",
    fileName: "HEALTH-PE-M4-M6-SHARED-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "HEALTH-PE",
    lessonCount: 87,
    loadMarkdown: () => import("../../../../docs/learning/health-pe/HEALTH-PE-M4-M6-SHARED-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "health-pe-p1-p3",
    fileName: "HEALTH-PE-P1-P3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "HEALTH-PE",
    lessonCount: 54,
    loadMarkdown: () => import("../../../../docs/learning/health-pe/HEALTH-PE-P1-P3-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "health-pe-p4-p6",
    fileName: "HEALTH-PE-P4-P6-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "HEALTH-PE",
    lessonCount: 66,
    loadMarkdown: () => import("../../../../docs/learning/health-pe/HEALTH-PE-P4-P6-TEACHER-STARTER-PACK.md?raw").then((module) => module.default),
  },
  {
    id: "computer-studies-m1-m3",
    fileName: "COMPUTER-STUDIES-M1-M3-COMPLETE-IMPORT.md",
    curriculumCode: "CLICK-START-M1-M3",
    subjectCode: "COMPUTER-STUDIES",
    lessonCount: 29,
    loadMarkdown: () => import("../../../../docs/learning/technology/COMPUTER-STUDIES-M1-M3-COMPLETE-IMPORT.md?raw").then((module) => module.default),
  },
] as const;

const repositoryPackLanguages: Record<string, "en" | "th"> = {
  "arts-p1-m6": "th",
  "career-p1-p3": "th",
  "thai-language-p1-p3": "th",
  "thai-language-p4-p6": "th",
  "thai-language-m1-m3": "th",
  "thai-language-m4-m6": "th",
  "thai-primary-2025-p1-p3": "th",
  "science-primary-p1-p3": "th",
  "science-primary-p4-p6": "th",
  "science-w4-2-primary-p1-p6": "th",
};

export default function TeacherContentImportPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [classGroupId, setClassGroupId] = useState("");
  const [curriculumId, setCurriculumId] = useState("");
  const [gradeLevelId, setGradeLevelId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [languageCode, setLanguageCode] = useState<"en" | "th">("en");
  const [parsedLessons, setParsedLessons] = useState<ParsedTeacherPackLesson[]>([]);
  const [repositoryPackId, setRepositoryPackId] = useState("");
  const [loadingRepositoryPack, setLoadingRepositoryPack] = useState(false);
  const [questionsOnly, setQuestionsOnly] = useState(false);
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ lessons: 0, questions: 0 });
  const [message, setMessage] = useState("");
  const packLoadRequest = useRef(0);

  const classes = useQuery({
    queryKey: ["learning", "teacher-classes", user?.id],
    queryFn: () => learningTeacherService.listTeacherClasses(user!.id),
    enabled: Boolean(user?.id),
  });
  const selectedClassGroupId = classGroupId || classes.data?.[0]?.classGroup.id || "";
  const selectedClass = classes.data?.find((item) => item.classGroup.id === selectedClassGroupId);
  const organizationId = selectedClass?.membership.organizationId;

  const curricula = useQuery({
    queryKey: ["learning", "curricula"],
    queryFn: () => learningContentService.listCurricula(),
    enabled: Boolean(user?.id),
  });
  const activeCurriculumId = curriculumId || selectedClass?.classGroup.curriculumId || curricula.data?.[0]?.id || "";
  const gradeLevels = useQuery({
    queryKey: ["learning", "grade-levels", activeCurriculumId],
    queryFn: () => learningContentService.listGradeLevels(activeCurriculumId),
    enabled: Boolean(activeCurriculumId),
  });
  const activeGradeLevelId = gradeLevelId && gradeLevels.data?.some((item) => item.id === gradeLevelId)
    ? gradeLevelId
    : selectedClass && selectedClass.classGroup.curriculumId === activeCurriculumId &&
      gradeLevels.data?.some((item) => item.id === selectedClass.classGroup.gradeLevelId)
      ? selectedClass.classGroup.gradeLevelId
      : gradeLevels.data?.[0]?.id || "";

  const subjects = useQuery({
    queryKey: ["learning", "subjects", activeCurriculumId],
    queryFn: () => learningContentService.listSubjects(activeCurriculumId),
    enabled: Boolean(activeCurriculumId),
  });
  const activeSubjectId = subjectId && subjects.data?.some((item) => item.id === subjectId)
    ? subjectId
    : selectedClass?.subjects.find((item) => subjects.data?.some((subject) => subject.id === item.subjectId))?.subjectId
      || subjects.data?.[0]?.id || "";
  const activeCurriculumCode = curricula.data?.find((item) => item.id === activeCurriculumId)?.code;
  const activeSubjectCode = subjects.data?.find((item) => item.id === activeSubjectId)?.code;
  const compatibleRepositoryPacks = repositoryTeacherPacks.filter((pack) =>
    pack.curriculumCode === activeCurriculumCode && pack.subjectCode === activeSubjectCode
  );

  const catalogue = useQuery({
    queryKey: ["learning", "teacher-pack-import", "catalogue", activeSubjectId],
    queryFn: async () => {
      const skills = await learningContentService.listSkills(activeSubjectId);
      const topicGroups = await Promise.all(skills.map((skill) => learningContentService.listTopics(skill.id)));
      const topics = topicGroups.flat();
      const objectiveGroups = await Promise.all(topics.map((topic) => learningContentService.listObjectives(topic.id)));
      return objectiveGroups.flat();
    },
    enabled: Boolean(activeSubjectId),
  });
  const alignments = useQuery({
    queryKey: ["learning", "teacher-pack-import", "alignments", activeCurriculumId],
    queryFn: () => learningContentService.listAlignments(undefined, activeCurriculumId),
    enabled: Boolean(activeCurriculumId),
  });

  const resolved = useMemo(() => {
    const errors: string[] = [];
    const objectives = catalogue.data ?? [];
    const objectiveAlignments = alignments.data ?? [];
    const rows: ResolvedLesson[] = [];
    const seenCodes = new Set<string>();

    for (const lesson of parsedLessons) {
      const resolvedGradeCodes = extractTeacherPackGradeCodes(lesson.objectiveCode);
      const targetGradeCodes: Array<string | null> = resolvedGradeCodes.length ? resolvedGradeCodes : [null];
      const isSharedM46Outcome = targetGradeCodes.length > 1;
      for (const targetGradeCode of targetGradeCodes) {
        let targetGradeLevelId = activeGradeLevelId;
        if (targetGradeCode) {
          const grade = gradeLevels.data?.find((item) => item.code.toUpperCase() === targetGradeCode);
          if (!grade) {
            errors.push(`Section ${lesson.number} â€œ${lesson.title}â€: grade ${targetGradeCode} is not available in the selected curriculum. Choose a curriculum containing this grade; the importer will not fall back to another grade.`);
            continue;
          }
          targetGradeLevelId = grade.id;
        }

        const alignedToGrade = (objectiveId: string, gradeId: string) =>
          objectiveAlignments.some((alignment) =>
            alignment.objectiveId === objectiveId &&
            alignment.curriculumId === activeCurriculumId &&
            alignment.gradeLevelId === gradeId
          );

        let objective: (typeof objectives)[number] | undefined;
        if (lesson.objectiveCode) {
          const codeMatches = objectives.filter((item) => item.code.toUpperCase() === lesson.objectiveCode);
          if (codeMatches.length > 1) {
            errors.push(`Section ${lesson.number} â€œ${lesson.title}â€: objective code ${lesson.objectiveCode} is not unique in this subject. The importer will not guess.`);
            continue;
          }
          objective = codeMatches[0];
        }

        if (!objective && lesson.objectiveText) {
          const normalizedText = normalizeLearningObjectiveText(lesson.objectiveText);
          const exactTextMatches = objectives.filter((item) =>
            normalizeLearningObjectiveText(item.name) === normalizedText ||
            normalizeLearningObjectiveText(item.description ?? "") === normalizedText
          );
          if (exactTextMatches.length === 1) {
            objective = exactTextMatches[0];
          } else if (!exactTextMatches.length) {
            const alignedCandidates = objectives.filter((item) => alignedToGrade(item.id, targetGradeLevelId));
            const scored = alignedCandidates
              .map((item) => ({
                item,
                score: scoreLearningObjectiveText(lesson.objectiveText!, item.description || item.name),
              }))
              .sort((left, right) => right.score - left.score);
            const best = scored[0];
            const runnerUp = scored[1];
            if (best && best.score >= 0.72 && (!runnerUp || best.score - runnerUp.score >= 0.08)) {
              objective = best.item;
            }
          }
        }

        if (!objective && lesson.objectiveCode) {
          errors.push(`Section ${lesson.number} â€œ${lesson.title}â€: objective code ${lesson.objectiveCode} was not found in the selected subject. The importer will not guess a replacement.`);
          continue;
        }

        if (!objective) {
          const candidates = objectives.filter((item) =>
            item.sequenceNo === lesson.outcomeNumber &&
            alignedToGrade(item.id, targetGradeLevelId)
          );
          if (candidates.length === 1) objective = candidates[0];
          else {
            errors.push(`Section ${lesson.number} â€œ${lesson.title}â€: ${candidates.length ? "the outcome number matches more than one objective" : "no objective matches the selected subject, grade and curriculum"}.`);
            continue;
          }
        }

        if (!alignedToGrade(objective.id, targetGradeLevelId)) {
          errors.push(`Section ${lesson.number} â€œ${lesson.title}â€: objective ${objective.code} is not aligned to grade ${gradeLevels.data?.find((item) => item.id === targetGradeLevelId)?.code ?? "selected grade"} in this curriculum.`);
          continue;
        }

        const gradeScopedSuffix = isSharedM46Outcome ? `-${targetGradeCode}` : "";
        const contentImportCode = makeImportCode(`EP-${objective.code}${gradeScopedSuffix}-LESSON`);
        if (seenCodes.has(contentImportCode)) {
          errors.push(`Objective ${objective.code} appears more than once for grade ${targetGradeCode ?? "selected"} in this pack.`);
          continue;
        }
        seenCodes.add(contentImportCode);

        rows.push({
          sourceNumber: lesson.number,
          sourceTitle: lesson.title,
          objectiveId: objective.id,
          objectiveCode: objective.code,
          objectiveName: objective.name,
          gradeLevelId: targetGradeLevelId,
          contentImportCode,
          title: lesson.title,
          learningOutcome: lesson.learningOutcome,
          activity: lesson.activity,
          teacherGuidance: lesson.packGuidance,
          questions: lesson.questions.map((question) => ({
            code: makeImportCode(`EP-${objective!.code}${gradeScopedSuffix}-${questionsOnly ? "DL-" : ""}Q${String(question.number).padStart(2, "0")}`),
            prompt: question.prompt,
            expectedAnswer: question.expectedAnswer,
          })),
        });
      }
    }
    return { rows, errors };
  }, [parsedLessons, catalogue.data, alignments.data, activeCurriculumId, activeGradeLevelId, gradeLevels.data, questionsOnly]);

  function clearLoadedPack() {
    packLoadRequest.current += 1;
    setLoadingRepositoryPack(false);
    setRepositoryPackId("");
    setParsedLessons([]);
    setFileName("");
    setFileError("");
    setMessage("");
  }

  async function loadRepositoryPack(packId: string) {
    const requestId = ++packLoadRequest.current;
    setRepositoryPackId(packId);
    setParsedLessons([]);
    setFileName("");
    setFileError("");
    setMessage("");
    setImportProgress({ lessons: 0, questions: 0 });
    if (!packId) return;
    const pack = repositoryTeacherPacks.find((item) => item.id === packId);
    if (!pack) return;
    setLoadingRepositoryPack(true);
    try {
      const markdown = await pack.loadMarkdown();
      if (requestId !== packLoadRequest.current) return;
      const parsed = parseTeacherPackMarkdown(markdown);
      const expectedLessonCount = parsed.reduce(
        (count, lesson) => count + Math.max(1, extractTeacherPackGradeCodes(lesson.objectiveCode).length),
        0,
      );
      if (expectedLessonCount !== pack.lessonCount) {
        throw new Error(`Expected ${pack.lessonCount} grade-specific lessons but the parser found ${expectedLessonCount}. No import is allowed.`);
      }
      setLanguageCode(repositoryPackLanguages[pack.id] ?? "en");
      setParsedLessons(parsed);
      setFileName(pack.fileName);
    } catch (error) {
      if (requestId !== packLoadRequest.current) return;
      setFileError(error instanceof Error ? error.message : t("teacherUi.contentImportRepositoryReadError"));
    } finally {
      if (requestId === packLoadRequest.current) setLoadingRepositoryPack(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    packLoadRequest.current += 1;
    setLoadingRepositoryPack(false);
    setRepositoryPackId("");
    const file = event.target.files?.[0];
    setParsedLessons([]);
    setFileName("");
    setFileError("");
    setMessage("");
    setImportProgress({ lessons: 0, questions: 0 });
    if (!file) return;
    if (file.size > 5_000_000) {
      setFileError(t("teacherUi.contentImportFileTooLarge"));
      return;
    }
    if (!file.name.toLowerCase().endsWith(".md")) {
      setFileError(t("teacherUi.contentImportFileTypeError"));
      return;
    }
    try {
      const parsed = parseTeacherPackMarkdown(await file.text());
      setParsedLessons(parsed);
      setFileName(file.name);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : t("teacherUi.contentImportFileReadError"));
    }
  }

  async function invalidateImportQueries() {
    // A partial import can persist earlier chunks before a later chunk fails.
    // Refresh all affected views on both success and failure without allowing
    // a cache-refresh error to hide the original import result.
    await Promise.allSettled([
      queryClient.invalidateQueries({ queryKey: ["learning", "teacher-content-library", organizationId] }),
      queryClient.invalidateQueries({ queryKey: ["learning", "question-bank"] }),
      queryClient.invalidateQueries({ queryKey: ["learning", "authoring", "questions"] }),
    ]);
  }

  async function importPack() {
    if (!user?.id || !organizationId || !activeCurriculumId || !activeSubjectId) {
      setMessage(t("teacherUi.contentImportPreconditionError"));
      return;
    }
    if (!resolved.rows.length || resolved.errors.length) return;

    setImporting(true);
    setMessage("");
    setImportProgress({ lessons: 0, questions: 0 });
    let importedLessons = 0;
    let importedQuestions = 0;
    let failedChunk: { kind: "lesson" | "question"; number: number; total: number } | null = null;

    try {
      const requestedContentCodes = questionsOnly ? [] : resolved.rows.map((lesson) =>
        lesson.contentImportCode,
      );
      const requestedQuestionCodes = resolved.rows.flatMap((lesson) =>
        lesson.questions.map((question) => makeImportCode(question.code)),
      );
      const existing = await learningPackImportService.findExistingImportCodes({
        organizationId,
        contentCodes: requestedContentCodes,
        questionCodes: requestedQuestionCodes,
      });

      const questionCandidates = resolved.rows.flatMap((lesson) => lesson.questions.map((question) => ({
        ...question,
        objectiveId: lesson.objectiveId,
        gradeLevelId: lesson.gradeLevelId,
      })));
      const questionIntegrity = await learningPackImportService.verifyExistingQuestionImports({
        organizationId,
        classGroupId: selectedClassGroupId,
        curriculumId: activeCurriculumId,
        subjectId: activeSubjectId,
        languageCode,
        questions: questionCandidates,
      });
      const incompleteExistingQuestions = questionCandidates.filter((question) => {
        const code = makeImportCode(question.code);
        if (!existing.questionCodes.has(code)) return false;
        const integrity = questionIntegrity.get(code);
        return !integrity?.questionExists || !integrity.isComplete;
      });
      if (incompleteExistingQuestions.length) {
        const details = incompleteExistingQuestions.slice(0, 4).map((question) => {
          const integrity = questionIntegrity.get(makeImportCode(question.code));
          return `${makeImportCode(question.code)} (${integrity?.issue ?? "verification_missing"})`;
        }).join(", ");
        throw new Error(t("teacherUi.contentImportExistingQuestionsPrefix") + details + t("teacherUi.contentImportExistingSuffix"));
      }
      const completeQuestionCodes = new Set(
        [...questionIntegrity.entries()]
          .filter(([, integrity]) => integrity.questionExists && integrity.isComplete)
          .map(([code]) => code),
      );

      if (questionsOnly) {
        const questionPlan = selectNewImportQuestions(questionCandidates, completeQuestionCodes);
        const questions = questionPlan.questionsToImport;
        const skippedQuestions = questionPlan.skippedQuestions;
        const totalChunks = Math.ceil(questions.length / CHUNK_SIZE);
        for (let offset = 0; offset < questions.length; offset += CHUNK_SIZE) {
          const chunkNumber = Math.floor(offset / CHUNK_SIZE) + 1;
          failedChunk = { kind: "question", number: chunkNumber, total: totalChunks };
          const result = await learningPackImportService.importQuestionsOnly({
            organizationId,
            createdBy: user.id,
            curriculumId: activeCurriculumId,
            subjectId: activeSubjectId,
            languageCode,
            questions: questions.slice(offset, offset + CHUNK_SIZE),
          });
          importedQuestions += result.questions;
          failedChunk = null;
          setImportProgress({ lessons: 0, questions: importedQuestions });
        }
        setMessage(t("teacherUi.contentImportQuestionsSuccessPrefix") + importedQuestions + t("teacherUi.contentImportQuestionsSuccessMiddle") + skippedQuestions + t("teacherUi.contentImportQuestionsSuccessSuffix"));
      } else {
        const existingLessons = resolved.rows.filter((lesson) =>
          existing.contentCodes.has(makeImportCode(lesson.contentImportCode)),
        );
        const incompleteContentCodes = await learningPackImportService.findIncompleteExistingContentCodes({
          organizationId,
          languageCode,
          lessons: existingLessons,
        });
        if (incompleteContentCodes.size) {
          throw new Error(t("teacherUi.contentImportExistingLessonsPrefix") + [...incompleteContentCodes].slice(0, 4).join(", ") + t("teacherUi.contentImportExistingSuffix"));
        }
        const lessonPlan = planResumableLessonImport(
          resolved.rows,
          existing.contentCodes,
          completeQuestionCodes,
        );
        const newLessons = lessonPlan.lessonsToImport;
        const skippedLessons = lessonPlan.skippedLessons;
        const totalChunks = Math.ceil(newLessons.length / CHUNK_SIZE);
        for (let offset = 0; offset < newLessons.length; offset += CHUNK_SIZE) {
          const chunkNumber = Math.floor(offset / CHUNK_SIZE) + 1;
          failedChunk = { kind: "lesson", number: chunkNumber, total: totalChunks };
          const chunk = newLessons.slice(offset, offset + CHUNK_SIZE);
          const result = await learningPackImportService.importChunk({
            organizationId,
            classGroupId: selectedClassGroupId,
            createdBy: user.id,
            curriculumId: activeCurriculumId,
            subjectId: activeSubjectId,
            languageCode,
            lessons: chunk,
          });
          importedLessons += result.lessons;
          importedQuestions += result.questions;
          failedChunk = null;
          setImportProgress({ lessons: importedLessons, questions: importedQuestions });
        }
        setMessage(t("teacherUi.contentImportLessonsSuccessPrefix") + importedLessons + t("teacherUi.contentImportLessonsSuccessMiddle") + importedQuestions + t("teacherUi.contentImportLessonsSuccessSkipped") + skippedLessons + t("teacherUi.contentImportLessonsSuccessSuffix"));
      }
      await invalidateImportQueries();
    } catch (error) {
      // Earlier chunks may already be committed; refresh affected lists even
      // when a later chunk fails or cleanup reports an error.
      await invalidateImportQueries();
      const reason = failedChunk
        ? formatImportChunkFailure({ kind: failedChunk.kind, chunkNumber: failedChunk.number, totalChunks: failedChunk.total, error })
        : error instanceof Error ? error.message : t("teacherUi.contentImportUnknownError");
      setMessage(importedLessons || importedQuestions
        ? t("teacherUi.contentImportPartialPrefix") + importedLessons + t("teacherUi.contentImportPartialMiddle") + importedQuestions + t("teacherUi.contentImportPartialQuestionMiddle") + reason
        : failedChunk ? t("teacherUi.contentImportNothingSavedPrefix") + reason : t("teacherUi.contentImportNothingImportedPrefix") + reason);
    } finally {
      setImporting(false);
    }
  }

  if (!user) return <Panel>{t("teacherUi.contentImportSignIn")}</Panel>;
  if (classes.isPending || curricula.isPending) return <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />;
  if (classes.isError || !classes.data?.length || curricula.isError || subjects.isError) {
    return <Panel>{t("teacherUi.contentImportLoadError")}</Panel>;
  }

  const ready = Boolean(
    fileName &&
    !loadingRepositoryPack &&
    resolved.rows.length === parsedLessons.reduce((count, lesson) => count + Math.max(1, extractTeacherPackGradeCodes(lesson.objectiveCode).length), 0) &&
    parsedLessons.length > 0 &&
    resolved.errors.length === 0 &&
    !subjects.isPending &&
    !gradeLevels.isPending &&
    !catalogue.isPending &&
    !alignments.isPending &&
    !subjects.isError &&
    !gradeLevels.isError &&
    !catalogue.isError &&
    !alignments.isError
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex items-center gap-3">
        <Link to="/teacher/content" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label={t("teacherUi.contentImportBack")}>
          <ArrowLeft size={19} />
        </Link>
        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-slate-500"><FileUp size={18} />{t("teacherUi.contentImportLibrary")}</div>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">{t("teacherUi.contentImportTitle")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("teacherUi.contentImportCurrentIntro")}</p>
        </div>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">{t("teacherUi.contentImportAuthorizedScope")}</h2>
        <p className="mt-1 text-sm text-slate-500">{t("teacherUi.contentImportOrganizationHelp")}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label={t("teacherUi.contentImportOrganizationAccess")}>
            <select value={selectedClassGroupId} onChange={(event) => { setClassGroupId(event.target.value); setCurriculumId(""); setGradeLevelId(""); setSubjectId(""); clearLoadedPack(); }} className="input w-full">
              {(classes.data ?? []).map((item) => (
                <option key={item.classGroup.id} value={item.classGroup.id}>
                  {item.classGroup.name} — {item.membership.organizationId.slice(0, 8)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("teacherUi.contentImportCurriculum")}>
            <select value={activeCurriculumId} onChange={(event) => { setCurriculumId(event.target.value); setGradeLevelId(""); setSubjectId(""); clearLoadedPack(); }} className="input w-full">
              {(curricula.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}
            </select>
          </Field>
          <Field label={t("teacherUi.contentImportFallbackGrade")}>
            <select value={activeGradeLevelId} onChange={(event) => setGradeLevelId(event.target.value)} className="input w-full">
              {(gradeLevels.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}
            </select>
          </Field>
          <Field label={t("teacherUi.contentImportSubject")}>
            <select value={activeSubjectId} onChange={(event) => { setSubjectId(event.target.value); clearLoadedPack(); }} className="input w-full">
              {(subjects.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}
            </select>
          </Field>
          <Field label={t("teacherUi.contentImportLanguage")}>
            <select value={languageCode} onChange={(event) => setLanguageCode(event.target.value as "en" | "th")} className="input w-full">
              <option value="en">{t("studentUi.english")} (en)</option>
              <option value="th">{t("studentUi.thai")} (th)</option>
            </select>
          </Field>
        </div>
        {organizationId && <p className="mt-3 text-xs text-slate-500">{t("teacherUi.contentImportOrganization")} {organizationId}. {t("teacherUi.contentImportPermissionHelp")}</p>}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">{t("teacherUi.contentImportSelectMarkdownPack")}</h2>
        <p className="mt-1 text-sm text-slate-500">{t("teacherUi.contentImportParserHelp")}</p>
        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-700">
          <input type="checkbox" checked={questionsOnly} onChange={(event) => setQuestionsOnly(event.target.checked)} className="mt-0.5" />
          <span><strong>{t("teacherUi.contentImportQuestionOnlyTitle")}</strong><span className="mt-1 block text-xs text-slate-500">{t("teacherUi.contentImportQuestionOnlyHelp")}</span></span>
        </label>
        <Field label={t("teacherUi.contentImportLoadPreparedPack")}>
          <select
            value={repositoryPackId}
            onChange={(event) => loadRepositoryPack(event.target.value)}
            disabled={!compatibleRepositoryPacks.length || loadingRepositoryPack}
            className="input w-full"
          >
            <option value="">
              {compatibleRepositoryPacks.length ? t("teacherUi.contentImportChoosePreparedPack") : t("teacherUi.contentImportSelectMatchingPack")}
            </option>
            {compatibleRepositoryPacks.map((pack) => (
              <option key={pack.id} value={pack.id}>
                {pack.fileName} — {pack.lessonCount} {t("teacherUi.lessons")} / {pack.lessonCount * 3} {t("teacherUi.questions")}
              </option>
            ))}
          </select>
        </Field>
        <p className="mt-2 text-xs text-slate-500">
          {t("teacherUi.contentImportRepositoryHelp")}
        </p>
        <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          {t("teacherUi.contentImportUnpublishedDrafts")}
        </p>
        <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 px-5 py-8 text-center hover:bg-slate-50">
          <Upload size={24} className="text-slate-500" />
          <span className="mt-2 text-sm font-semibold text-slate-800">{t("teacherUi.contentImportChooseFile")}</span>
          <span className="mt-1 text-xs text-slate-500">{t("teacherUi.contentImportMaxFileSize")}</span>
          <input type="file" accept=".md,text/markdown,text/plain" onChange={handleFileChange} className="sr-only" />
        </label>
        {fileName && <p className="mt-3 text-sm text-slate-700">{t("teacherUi.contentImportSelected")} <strong>{fileName}</strong></p>}
        {fileError && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{fileError}</p>}
      </section>

      {parsedLessons.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">{t("teacherUi.contentImportValidateObjectives")}</h2>
          <div className="mt-3 flex flex-wrap gap-4 text-sm text-slate-600">
            <span>{parsedLessons.length} {t("teacherUi.contentImportLessonsDetected")}</span>
            <span>{parsedLessons.length * 3} {t("teacherUi.contentImportQuestionsDetected")}</span>
            <span>{resolved.rows.length} {t("teacherUi.contentImportOutcomesMatched")}</span>
          </div>
          {gradeLevels.isPending || catalogue.isPending || alignments.isPending ? <p className="mt-4 text-sm text-slate-500">{t("teacherUi.contentImportCheckingAlignments")}</p> : null}
          {(gradeLevels.isError || catalogue.isError || alignments.isError) && <p className="mt-4 text-sm text-red-700">{t("teacherUi.contentImportCatalogueError")}</p>}
          {resolved.errors.length > 0 && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-semibold text-red-800">{t("teacherUi.contentImportResolveMappings")}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-red-700">
                {resolved.errors.map((error) => <li key={error}>{error}</li>)}
              </ul>
            </div>
          )}
          <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
            {resolved.rows.map((lesson) => (
              <div key={lesson.contentImportCode} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <span className="font-medium text-slate-800">{lesson.sourceNumber}. {lesson.sourceTitle}</span>
                <div className="text-right">
                  <p className="text-xs font-medium text-slate-600">{lesson.objectiveCode} · {gradeLevels.data?.find((item) => item.id === lesson.gradeLevelId)?.code}</p>
                  <p className="max-w-md text-xs text-slate-500">{lesson.objectiveName}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">{t("teacherUi.contentImportDraftsTitle")}</h2>
        <p className="mt-1 text-sm text-slate-500">{questionsOnly ? t("teacherUi.contentImportQuestionDraftHelp") : t("teacherUi.contentImportLessonDraftHelp")}</p>
        {(importProgress.lessons > 0 || importProgress.questions > 0) && <p className="mt-3 text-sm text-slate-700">{t("teacherUi.contentImportSavedSoFarPrefix")}{importProgress.lessons}{t("teacherUi.contentImportSavedSoFarLessons")}{importProgress.questions}{t("teacherUi.contentImportSavedSoFarQuestions")}</p>}
        {message && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{message}</p>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Link to="/teacher/content" className="text-sm font-medium text-slate-600 hover:text-slate-900">{t("common.cancel")}</Link>
          <button type="button" aria-label={t("teacherUi.contentImportImportValidatedDrafts")} onClick={importPack} disabled={!ready || importing} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
            <Upload size={16} />{importing ? t("teacherUi.contentImportImporting") : t("teacherUi.contentImportImportDrafts")}
          </button>
        </div>
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>{children}</label>;
}

function Panel({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600">{children}</div>;
}

function makeImportCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");
}
