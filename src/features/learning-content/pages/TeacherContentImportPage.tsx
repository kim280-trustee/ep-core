import { useMemo, useState, type ChangeEvent, type ReactNode } from "react";
import mathsPrimaryP1P3Pack from "../../../../docs/learning/maths/PRIMARY-MATHEMATICS-P1-P3-TEACHER-STARTER-PACK.md?raw";
import mathsPrimaryP4P6Pack from "../../../../docs/learning/maths/PRIMARY-MATHEMATICS-P4-P6-TEACHER-STARTER-PACK.md?raw";
import mathsM1Pack from "../../../../docs/learning/maths/M1-mathematics-teacher-starter-pack.md?raw";
import mathsM2M3Pack from "../../../../docs/learning/maths/M2-M3-mathematics-teacher-starter-pack.md?raw";
import mathsM4M6Pack from "../../../../docs/learning/maths/M4-M6-mathematics-teacher-starter-pack.md?raw";
import artsP1M6Pack from "../../../../docs/learning/arts/ARTS-P1-M6-CONSOLIDATED-TEACHER-STARTER-PACK.md?raw";
import thaiLanguageP1P3Pack from "../../../../docs/learning/thai-language/THAI-LANGUAGE-P1-P3-TEACHER-STARTER-PACK.md?raw";
import thaiLanguageP4P6Pack from "../../../../docs/learning/thai-language/THAI-LANGUAGE-P4-P6-TEACHER-STARTER-PACK.md?raw";
import thaiLanguageM1M3Pack from "../../../../docs/learning/thai-language/THAI-LANGUAGE-M1-M3-TEACHER-STARTER-PACK.md?raw";
import thaiLanguageM4M6Pack from "../../../../docs/learning/thai-language/THAI-LANGUAGE-M4-M6-SHARED-TEACHER-STARTER-PACK.md?raw";
import careerP1P3Pack from "../../../../docs/learning/career/CAREER-P1-P3-TEACHER-STARTER-PACK.md?raw";
import careerP4P5Pack from "../../../../docs/learning/career/CAREER-P4-P5-TEACHER-STARTER-PACK.md?raw";
import careerP6M6Pack from "../../../../docs/learning/career/CAREER-P6-M6-TEACHER-STARTER-PACK.md?raw";
import foreignLanguagesP1P3Pack from "../../../../docs/learning/foreign-languages/FOREIGN-LANGUAGES-P1-P3-TEACHER-STARTER-PACK.md?raw";
import foreignLanguagesP4P6Pack from "../../../../docs/learning/foreign-languages/FOREIGN-LANGUAGES-P4-P6-TEACHER-STARTER-PACK.md?raw";
import foreignLanguagesM1M3Pack from "../../../../docs/learning/foreign-languages/FOREIGN-LANGUAGES-M1-M3-TEACHER-STARTER-PACK.md?raw";
import foreignLanguagesM4M6Pack from "../../../../docs/learning/foreign-languages/FOREIGN-LANGUAGES-M4-M6-SHARED-TEACHER-STARTER-PACK.md?raw";
import socialStudiesM1Pack from "../../../../docs/learning/social-studies/SOCIAL-STUDIES-M1-TEACHER-STARTER-PACK.md?raw";
import socialStudiesM2Pack from "../../../../docs/learning/social-studies/SOCIAL-STUDIES-M2-TEACHER-STARTER-PACK.md?raw";
import socialStudiesM3Pack from "../../../../docs/learning/social-studies/SOCIAL-STUDIES-M3-TEACHER-STARTER-PACK.md?raw";
import socialStudiesM4M6Pack from "../../../../docs/learning/social-studies/SOCIAL-STUDIES-M4-M6-TEACHER-STARTER-PACK.md?raw";
import socialStudiesP1P3Pack from "../../../../docs/learning/social-studies/SOCIAL-STUDIES-P1-P3-TEACHER-STARTER-PACK.md?raw";
import socialStudiesP4Pack from "../../../../docs/learning/social-studies/SOCIAL-STUDIES-P4-TEACHER-STARTER-PACK.md?raw";
import socialStudiesP5Pack from "../../../../docs/learning/social-studies/SOCIAL-STUDIES-P5-TEACHER-STARTER-PACK.md?raw";
import socialStudiesP6Pack from "../../../../docs/learning/social-studies/SOCIAL-STUDIES-P6-TEACHER-STARTER-PACK.md?raw";
import thaiPrimary2025Pack from "../../../../docs/learning/thai-primary-2025/TH-PRIMARY-2025-P1-P3-COMPETENCY-IMPORT.md?raw";
import sciencePrimaryP1P3Pack from "../../../../docs/learning/science/P1-P3-science-w1-w3-teacher-starter-pack.md?raw";
import sciencePrimaryP4P6Pack from "../../../../docs/learning/science/P4-P6-science-w1-w3-teacher-starter-pack.md?raw";
import scienceW42PrimaryPack from "../../../../docs/learning/science/SCIENCE-TECHNOLOGY-W4.2-P1-P6-TEACHER-STARTER-PACK.md?raw";
import scienceM1M3Pack from "../../../../docs/learning/science/SCIENCE-M1-M3-COMPLETE-IMPORT.md?raw";
import scienceM4M6Pack from "../../../../docs/learning/science/SCIENCE-M4-M6-COMPLETE-IMPORT.md?raw";
import biologyM4Pack from "../../../../docs/learning/science/BIOLOGY-M4-IMPORT.md?raw";
import biologyM5Pack from "../../../../docs/learning/science/BIOLOGY-M5-IMPORT.md?raw";
import biologyM6Pack from "../../../../docs/learning/science/BIOLOGY-M6-IMPORT.md?raw";
import chemistryM4Pack from "../../../../docs/learning/science/CHEMISTRY-M4-IMPORT.md?raw";
import chemistryM5Pack from "../../../../docs/learning/science/CHEMISTRY-M5-IMPORT.md?raw";
import chemistryM6Pack from "../../../../docs/learning/science/CHEMISTRY-M6-IMPORT.md?raw";
import physicsM4Pack from "../../../../docs/learning/science/PHYSICS-M4-IMPORT.md?raw";
import physicsM5Pack from "../../../../docs/learning/science/PHYSICS-M5-IMPORT.md?raw";
import physicsM6Pack from "../../../../docs/learning/science/PHYSICS-M6-IMPORT.md?raw";
import earthSpaceM4Pack from "../../../../docs/learning/science/EARTH-SPACE-M4-IMPORT.md?raw";
import earthSpaceM5Pack from "../../../../docs/learning/science/EARTH-SPACE-M5-IMPORT.md?raw";
import earthSpaceM6Pack from "../../../../docs/learning/science/EARTH-SPACE-M6-IMPORT.md?raw";
import { formatImportChunkFailure, normalizeLearningObjectiveText, planResumableLessonImport, scoreLearningObjectiveText, selectNewImportQuestions } from "@/features/learning-content/utils/learning-pack-import-validation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FileUp, Upload } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { learningTeacherService } from "@/features/learning-teacher/services/learning-teacher.service";
import {
import { useTranslation } from "@/core/i18n/useTranslation";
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
    title: "Mathematics — Primary P1 to P3",
    gradeRange: "Primary Grades 1–3 / P1–P3",
    fileName: "PRIMARY-MATHEMATICS-P1-P3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "MATH",
    lessonCount: 54,
    markdown: mathsPrimaryP1P3Pack,
  },
  {
    id: "maths-primary-p4-p6",
    title: "Mathematics — Primary P4 to P6",
    gradeRange: "Primary Grades 4–6 / P4–P6",
    fileName: "PRIMARY-MATHEMATICS-P4-P6-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "MATH",
    lessonCount: 62,
    markdown: mathsPrimaryP4P6Pack,
  },
  {
    id: "maths-m1",
    title: "Mathematics — M1",
    gradeRange: "Grade 7 / M1",
    fileName: "M1-mathematics-teacher-starter-pack.md",
    curriculumCode: "TH-MATH-M1-M6",
    subjectCode: "MATH",
    lessonCount: 9,
    markdown: mathsM1Pack,
  },
  {
    id: "maths-m2-m3",
    title: "Mathematics — M2 to M3",
    gradeRange: "Grades 8–9 / M2–M3",
    fileName: "M2-M3-mathematics-teacher-starter-pack.md",
    curriculumCode: "TH-MATH-M1-M6",
    subjectCode: "MATH",
    lessonCount: 24,
    markdown: mathsM2M3Pack,
  },
  {
    id: "maths-m4-m6",
    title: "Mathematics — M4 to M6",
    gradeRange: "Grades 10–12 / M4–M6",
    fileName: "M4-M6-mathematics-teacher-starter-pack.md",
    curriculumCode: "TH-MATH-M1-M6",
    subjectCode: "MATH",
    lessonCount: 8,
    markdown: mathsM4M6Pack,
  },
  {
    id: "arts-p1-m6",
    title: "Arts — Primary to M6",
    gradeRange: "Primary Grades 1–6 and Secondary M1–M6",
    fileName: "ARTS-P1-M6-CONSOLIDATED-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "ARTS",
    lessonCount: 357,
    markdown: artsP1M6Pack,
  },

  {
    id: "thai-language-p1-p3",
    title: "Thai Language — Primary P1 to P3",
    gradeRange: "Primary Grades 1–3 / P1–P3",
    fileName: "THAI-LANGUAGE-P1-P3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "THAI-LANGUAGE",
    lessonCount: 80,
    markdown: thaiLanguageP1P3Pack,
  },
  {
    id: "thai-language-p4-p6",
    title: "Thai Language — Primary P4 to P6",
    gradeRange: "Primary Grades 4–6 / P4–P6",
    fileName: "THAI-LANGUAGE-P4-P6-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "THAI-LANGUAGE",
    lessonCount: 100,
    markdown: thaiLanguageP4P6Pack,
  },
  {
    id: "thai-language-m1-m3",
    title: "Thai Language — M1 to M3",
    gradeRange: "Secondary Grades 7–9 / M1–M3",
    fileName: "THAI-LANGUAGE-M1-M3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "THAI-LANGUAGE",
    lessonCount: 103,
    markdown: thaiLanguageM1M3Pack,
  },
  {
    id: "thai-language-m4-m6",
    title: "Thai Language — M4 to M6",
    gradeRange: "Secondary Grades 10–12 / M4–M6",
    fileName: "THAI-LANGUAGE-M4-M6-SHARED-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "THAI-LANGUAGE",
    lessonCount: 108,
    markdown: thaiLanguageM4M6Pack,
  },
  {
    id: "career-p1-p3",
    title: "Career Education — Primary P1 to P3",
    gradeRange: "Primary Grades 1–3 / P1–P3",
    fileName: "CAREER-P1-P3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "CAREER",
    lessonCount: 9,
    markdown: careerP1P3Pack,
  },
  {
    id: "career-p4-p5",
    title: "Career Education — Primary P4 to P5",
    gradeRange: "Primary Grades 4–5 / P4–P5",
    fileName: "CAREER-P4-P5-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "CAREER",
    lessonCount: 11,
    markdown: careerP4P5Pack,
  },
  {
    id: "career-p6-m6",
    title: "Career Education — P6 to M6",
    gradeRange: "Primary P6 and Secondary M1–M6",
    fileName: "CAREER-P6-M6-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "CAREER",
    lessonCount: 56,
    markdown: careerP6M6Pack,
  },
  {
    id: "foreign-languages-p1-p3",
    title: "Foreign Languages — Primary P1 to P3",
    gradeRange: "Primary Grades 1–3 / P1–P3",
    fileName: "FOREIGN-LANGUAGES-P1-P3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "FOREIGN-LANGUAGES",
    lessonCount: 50,
    markdown: foreignLanguagesP1P3Pack,
  },
  {
    id: "foreign-languages-p4-p6",
    title: "Foreign Languages — Primary P4 to P6",
    gradeRange: "Primary Grades 4–6 / P4–P6",
    fileName: "FOREIGN-LANGUAGES-P4-P6-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "FOREIGN-LANGUAGES",
    lessonCount: 60,
    markdown: foreignLanguagesP4P6Pack,
  },
  {
    id: "foreign-languages-m1-m3",
    title: "Foreign Languages — M1 to M3",
    gradeRange: "Secondary Grades 7–9 / M1–M3",
    fileName: "FOREIGN-LANGUAGES-M1-M3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "FOREIGN-LANGUAGES",
    lessonCount: 62,
    markdown: foreignLanguagesM1M3Pack,
  },
  {
    id: "foreign-languages-m4-m6",
    title: "Foreign Languages — M4 to M6",
    gradeRange: "Secondary Grades 10–12 / M4–M6",
    fileName: "FOREIGN-LANGUAGES-M4-M6-SHARED-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "FOREIGN-LANGUAGES",
    lessonCount: 63,
    markdown: foreignLanguagesM4M6Pack,
  },

  {
    id: "social-studies-m1",
    title: "Social Studies — M1",
    gradeRange: "Secondary Grade 7 / M1",
    fileName: "SOCIAL-STUDIES-M1-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 45,
    markdown: socialStudiesM1Pack,
  },
  {
    id: "social-studies-m2",
    title: "Social Studies — M2",
    gradeRange: "Secondary Grade 8 / M2",
    fileName: "SOCIAL-STUDIES-M2-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 45,
    markdown: socialStudiesM2Pack,
  },
  {
    id: "social-studies-m3",
    title: "Social Studies — M3",
    gradeRange: "Secondary Grade 9 / M3",
    fileName: "SOCIAL-STUDIES-M3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 50,
    markdown: socialStudiesM3Pack,
  },
  {
    id: "social-studies-m4-m6",
    title: "Social Studies — M4 to M6",
    gradeRange: "Secondary Grades 10–12 / M4–M6",
    fileName: "SOCIAL-STUDIES-M4-M6-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 183,
    markdown: socialStudiesM4M6Pack,
  },
  {
    id: "social-studies-p1-p3",
    title: "Social Studies — Primary P1 to P3",
    gradeRange: "Primary Grades 1–3 / P1–P3",
    fileName: "SOCIAL-STUDIES-P1-P3-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 104,
    markdown: socialStudiesP1P3Pack,
  },
  {
    id: "social-studies-p4",
    title: "Social Studies — Primary P4",
    gradeRange: "Primary Grade 4 / P4",
    fileName: "SOCIAL-STUDIES-P4-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 38,
    markdown: socialStudiesP4Pack,
  },
  {
    id: "social-studies-p5",
    title: "Social Studies — Primary P5",
    gradeRange: "Primary Grade 5 / P5",
    fileName: "SOCIAL-STUDIES-P5-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 36,
    markdown: socialStudiesP5Pack,
  },
  {
    id: "social-studies-p6",
    title: "Social Studies — Primary P6",
    gradeRange: "Primary Grade 6 / P6",
    fileName: "SOCIAL-STUDIES-P6-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SOCIAL-STUDIES",
    lessonCount: 39,
    markdown: socialStudiesP6Pack,
  },
  {
    id: "thai-primary-2025-p1-p3",
    title: "Thai Primary Curriculum B.E. 2568 — P1 to P3",
    gradeRange: "Primary Grades 1–3 / P1–P3",
    fileName: "TH-PRIMARY-2025-P1-P3-COMPETENCY-IMPORT.md",
    curriculumCode: "TH-PRIMARY-2025-P1-P3",
    subjectCode: "TH68-INTEGRATED-COMPETENCIES",
    lessonCount: 24,
    markdown: thaiPrimary2025Pack,
  },

  {
    id: "science-primary-p1-p3",
    title: "Science and Technology — Primary P1 to P3 (W1–W3)",
    gradeRange: "Primary Grades 1–3 / P1–P3",
    fileName: "P1-P3-science-w1-w3-teacher-starter-pack.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SCI",
    lessonCount: 42,
    markdown: sciencePrimaryP1P3Pack,
  },
  {
    id: "science-primary-p4-p6",
    title: "Science and Technology — Primary P4 to P6 (W1–W3)",
    gradeRange: "Primary Grades 4–6 / P4–P6",
    fileName: "P4-P6-science-w1-w3-teacher-starter-pack.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SCI",
    lessonCount: 69,
    markdown: sciencePrimaryP4P6Pack,
  },
  {
    id: "science-w4-2-primary-p1-p6",
    title: "Science and Technology — Computational Science W4.2",
    gradeRange: "Primary Grades 1–6 / P1–P6",
    fileName: "SCIENCE-TECHNOLOGY-W4.2-P1-P6-TEACHER-STARTER-PACK.md",
    curriculumCode: "TH-BASIC-CORE-2008-2017",
    subjectCode: "SCI",
    lessonCount: 28,
    markdown: scienceW42PrimaryPack,
  },
  {
    id: "science-m1-m3",
    title: "Science — M1 to M3",
    gradeRange: "Secondary Grades 7–9 / M1–M3",
    fileName: "SCIENCE-M1-M3-COMPLETE-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "SCI",
    lessonCount: 174,
    markdown: scienceM1M3Pack,
  },
  {
    id: "science-m4-m6",
    title: "Science — M4 to M6",
    gradeRange: "Secondary Grades 10–12 / M4–M6",
    fileName: "SCIENCE-M4-M6-COMPLETE-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "SCI",
    lessonCount: 102,
    markdown: scienceM4M6Pack,
  },
  {
    id: "biology-m4",
    title: "Biology — M4",
    gradeRange: "Secondary Grade 10 / M4",
    fileName: "BIOLOGY-M4-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "BIOLOGY",
    lessonCount: 32,
    markdown: biologyM4Pack,
  },
  {
    id: "biology-m5",
    title: "Biology — M5",
    gradeRange: "Secondary Grade 11 / M5",
    fileName: "BIOLOGY-M5-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "BIOLOGY",
    lessonCount: 39,
    markdown: biologyM5Pack,
  },
  {
    id: "biology-m6",
    title: "Biology — M6",
    gradeRange: "Secondary Grade 12 / M6",
    fileName: "BIOLOGY-M6-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "BIOLOGY",
    lessonCount: 37,
    markdown: biologyM6Pack,
  },
  {
    id: "chemistry-m4",
    title: "Chemistry — M4",
    gradeRange: "Secondary Grade 10 / M4",
    fileName: "CHEMISTRY-M4-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "CHEMISTRY",
    lessonCount: 28,
    markdown: chemistryM4Pack,
  },
  {
    id: "chemistry-m5",
    title: "Chemistry — M5",
    gradeRange: "Secondary Grade 11 / M5",
    fileName: "CHEMISTRY-M5-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "CHEMISTRY",
    lessonCount: 38,
    markdown: chemistryM5Pack,
  },
  {
    id: "chemistry-m6",
    title: "Chemistry — M6",
    gradeRange: "Secondary Grade 12 / M6",
    fileName: "CHEMISTRY-M6-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "CHEMISTRY",
    lessonCount: 15,
    markdown: chemistryM6Pack,
  },
  {
    id: "physics-m4",
    title: "Physics — M4",
    gradeRange: "Secondary Grade 10 / M4",
    fileName: "PHYSICS-M4-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "PHYSICS",
    lessonCount: 17,
    markdown: physicsM4Pack,
  },
  {
    id: "physics-m5",
    title: "Physics — M5",
    gradeRange: "Secondary Grade 11 / M5",
    fileName: "PHYSICS-M5-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "PHYSICS",
    lessonCount: 26,
    markdown: physicsM5Pack,
  },
  {
    id: "physics-m6",
    title: "Physics — M6",
    gradeRange: "Secondary Grade 12 / M6",
    fileName: "PHYSICS-M6-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "PHYSICS",
    lessonCount: 24,
    markdown: physicsM6Pack,
  },
  {
    id: "earth-space-m4",
    title: "Earth and Space Science — M4",
    gradeRange: "Secondary Grade 10 / M4",
    fileName: "EARTH-SPACE-M4-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "EARTH_SPACE",
    lessonCount: 12,
    markdown: earthSpaceM4Pack,
  },
  {
    id: "earth-space-m5",
    title: "Earth and Space Science — M5",
    gradeRange: "Secondary Grade 11 / M5",
    fileName: "EARTH-SPACE-M5-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "EARTH_SPACE",
    lessonCount: 13,
    markdown: earthSpaceM5Pack,
  },
  {
    id: "earth-space-m6",
    title: "Earth and Space Science — M6",
    gradeRange: "Secondary Grade 12 / M6",
    fileName: "EARTH-SPACE-M6-IMPORT.md",
    curriculumCode: "TH-SCI-M1-M6",
    subjectCode: "EARTH_SPACE",
    lessonCount: 19,
    markdown: earthSpaceM6Pack,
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
  const [questionsOnly, setQuestionsOnly] = useState(false);
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ lessons: 0, questions: 0 });
  const [message, setMessage] = useState("");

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
            errors.push(`Section ${lesson.number} “${lesson.title}”: grade ${targetGradeCode} is not available in the selected curriculum. Choose a curriculum containing this grade; the importer will not fall back to another grade.`);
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
            errors.push(`Section ${lesson.number} “${lesson.title}”: objective code ${lesson.objectiveCode} is not unique in this subject. The importer will not guess.`);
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
          errors.push(`Section ${lesson.number} “${lesson.title}”: objective code ${lesson.objectiveCode} was not found in the selected subject. The importer will not guess a replacement.`);
          continue;
        }

        if (!objective) {
          const candidates = objectives.filter((item) =>
            item.sequenceNo === lesson.outcomeNumber &&
            alignedToGrade(item.id, targetGradeLevelId)
          );
          if (candidates.length === 1) objective = candidates[0];
          else {
            errors.push(`Section ${lesson.number} “${lesson.title}”: ${candidates.length ? "the outcome number matches more than one objective" : "no objective matches the selected subject, grade and curriculum"}.`);
            continue;
          }
        }

        if (!alignedToGrade(objective.id, targetGradeLevelId)) {
          errors.push(`Section ${lesson.number} “${lesson.title}”: objective ${objective.code} is not aligned to grade ${gradeLevels.data?.find((item) => item.id === targetGradeLevelId)?.code ?? "selected grade"} in this curriculum.`);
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
    setRepositoryPackId("");
    setParsedLessons([]);
    setFileName("");
    setFileError("");
    setMessage("");
  }

  function loadRepositoryPack(packId: string) {
    setRepositoryPackId(packId);
    setParsedLessons([]);
    setFileName("");
    setFileError("");
    setMessage("");
    setImportProgress({ lessons: 0, questions: 0 });
    if (!packId) return;
    const pack = repositoryTeacherPacks.find((item) => item.id === packId);
    if (!pack) return;
    try {
      setLanguageCode(repositoryPackLanguages[pack.id] ?? "en");
      setParsedLessons(parseTeacherPackMarkdown(pack.markdown));
      setFileName(pack.fileName);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "The repository teacher pack could not be read.");
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setRepositoryPackId("");
    const file = event.target.files?.[0];
    setParsedLessons([]);
    setFileName("");
    setFileError("");
    setMessage("");
    setImportProgress({ lessons: 0, questions: 0 });
    if (!file) return;
    if (file.size > 5_000_000) {
      setFileError("Choose a Markdown teacher pack no larger than 5 MB (5,000,000 bytes).");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".md")) {
      setFileError("Choose a Markdown (.md) teacher pack.");
      return;
    }
    try {
      const parsed = parseTeacherPackMarkdown(await file.text());
      setParsedLessons(parsed);
      setFileName(file.name);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "The teacher pack could not be read.");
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
      setMessage("Sign in and select an organization, curriculum and subject before importing.");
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
        throw new Error(`Existing question drafts are incomplete or do not match this pack: ${details}. No existing records were skipped or overwritten. Inspect the affected drafts before retrying.`);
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
        setMessage(`Imported ${importedQuestions} new assessment question drafts; skipped ${skippedQuestions} existing question codes. All new items remain unpublished for teacher review.`);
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
          throw new Error(`Existing lesson drafts are incomplete or do not match this pack: ${[...incompleteContentCodes].slice(0, 4).join(", ")}. No existing records were skipped or overwritten. Inspect the affected drafts before retrying.`);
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
        setMessage(`Imported ${importedLessons} new lesson drafts and ${importedQuestions} new question drafts; safely skipped ${skippedLessons} complete lessons and reused any existing question drafts only after integrity verification. All new items remain unpublished for teacher review.`);
      }
      await invalidateImportQueries();
    } catch (error) {
      // Earlier chunks may already be committed; refresh affected lists even
      // when a later chunk fails or cleanup reports an error.
      await invalidateImportQueries();
      const reason = failedChunk
        ? formatImportChunkFailure({ kind: failedChunk.kind, chunkNumber: failedChunk.number, totalChunks: failedChunk.total, error })
        : error instanceof Error ? error.message : "Unknown import error.";
      setMessage(importedLessons || importedQuestions
        ? `Partial import: ${importedLessons} lesson drafts and ${importedQuestions} question drafts were saved in completed chunks. ${reason}`
        : failedChunk ? `Nothing was saved from this run. ${reason}` : `Nothing was imported: ${reason}`);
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
        <Link to="/teacher/content" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Back to content library">
          <ArrowLeft size={19} />
        </Link>
        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-slate-500"><FileUp size={18} />Teacher Content Library</div>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Import a teacher pack</h1>
          <p className="mt-1 text-sm text-slate-500">Follow the steps below to add teaching materials to your school library. You can review everything before anything is saved.</p>
        </div>
      </header>

      <section className="rounded-2xl border-2 border-slate-300 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-4 rounded-xl bg-slate-100 p-4"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-900 text-base font-bold text-white shadow-sm">1</span><div><h2 className="font-semibold text-slate-900">Choose your school and curriculum</h2><p className="mt-1 text-sm text-slate-500">Choose the school access and curriculum where these drafts belong. This does not change your class or its students.</p></div></div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label="School access (your assigned class)">
            <select value={selectedClassGroupId} onChange={(event) => { setClassGroupId(event.target.value); setCurriculumId(""); setGradeLevelId(""); setSubjectId(""); clearLoadedPack(); }} className="input h-12 w-full rounded-xl border-2 border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 shadow-sm focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-100">
              {(classes.data ?? []).map((item) => (
                <option key={item.classGroup.id} value={item.classGroup.id}>
                  {item.classGroup.name} — {item.membership.organizationId.slice(0, 8)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Curriculum">
            <select value={activeCurriculumId} onChange={(event) => { setCurriculumId(event.target.value); setGradeLevelId(""); setSubjectId(""); clearLoadedPack(); }} className="input h-12 w-full rounded-xl border-2 border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 shadow-sm focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-100">
              {(curricula.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}
            </select>
          </Field>
          <Field label="Fallback grade (only used if a pack has no grade codes)">
            <select value={activeGradeLevelId} onChange={(event) => setGradeLevelId(event.target.value)} className="input h-12 w-full rounded-xl border-2 border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 shadow-sm focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-100">
              {(gradeLevels.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}
            </select>
          </Field>
          <Field label="Subject">
            <select value={activeSubjectId} onChange={(event) => { setSubjectId(event.target.value); clearLoadedPack(); }} className="input h-12 w-full rounded-xl border-2 border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 shadow-sm focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-100">
              {(subjects.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}
            </select>
          </Field>
          <Field label="Content language">
            <select value={languageCode} onChange={(event) => setLanguageCode(event.target.value as "en" | "th")} className="input h-12 w-full rounded-xl border-2 border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 shadow-sm focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-100">
              <option value="en">{t("studentUi.english")} (en)</option>
              <option value="th">{t("studentUi.thai")} (th)</option>
            </select>
          </Field>
        </div>
        {organizationId && <p className="mt-3 text-xs text-slate-500">Organization: {organizationId}. Database permissions will independently verify your membership and teacher authoring rights.</p>}
      </section>

      <section className="rounded-2xl border-2 border-slate-300 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-4 rounded-xl bg-slate-100 p-4"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-900 text-base font-bold text-white shadow-sm">2</span><div><h2 className="font-semibold text-slate-900">Choose the teaching pack</h2><p className="mt-1 text-sm text-slate-500">Select a prepared pack from the list. You do not need to download or upload repository packs yourself.</p></div></div>
        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border-2 border-slate-300 bg-slate-50 p-4 text-sm text-slate-800 shadow-sm hover:border-slate-500 hover:bg-slate-100">
          <input type="checkbox" checked={questionsOnly} onChange={(event) => setQuestionsOnly(event.target.checked)} className="mt-0.5" />
          <span><strong>I am importing a separate question bank</strong><span className="mt-1 block text-xs text-slate-500">Choose this only when you have questions to add without importing lesson content. For a normal lesson pack, leave this unticked.</span></span>
        </label>
        <div className="mt-4">
          <p className="mb-2 text-sm font-bold text-slate-800">Choose a prepared curriculum pack</p>
          {compatibleRepositoryPacks.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-2">
              {compatibleRepositoryPacks.map((pack) => {
                const selected = repositoryPackId === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => loadRepositoryPack(pack.id)}
                    className={`flex min-h-28 w-full items-start gap-3 rounded-xl border-2 p-4 text-left shadow-sm transition focus:outline-none focus:ring-4 focus:ring-blue-100 ${selected ? "border-blue-700 bg-blue-50 ring-2 ring-blue-100" : "border-slate-300 bg-white hover:border-blue-500 hover:bg-slate-50"}`}
                  >
                    <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold ${selected ? "border-blue-700 bg-blue-700 text-white" : "border-slate-400 bg-white text-transparent"}`}>✓</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-bold text-slate-900">{pack.title}</span>
                      <span className="mt-1 block text-sm text-slate-600">{pack.gradeRange}</span>
                      <span className="mt-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">{pack.lessonCount} lessons · {pack.lessonCount * 3} questions</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-sm font-medium text-slate-600">
              Select the matching curriculum and subject above to see available prepared packs.
            </div>
          )}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Choose the grade range that matches the content you want to add. Packs mapped to draft-only curricula remain unavailable until academic approval. Primary Mathematics P1–P6 uses the active Thai Basic Education Core Curriculum catalogue and is available here.
        </p>
        {repositoryPackId && <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700"><strong>{repositoryTeacherPacks.find((pack) => pack.id === repositoryPackId)?.title}</strong><p className="mt-1 text-xs text-slate-600">{repositoryTeacherPacks.find((pack) => pack.id === repositoryPackId)?.lessonCount} lessons · {(repositoryTeacherPacks.find((pack) => pack.id === repositoryPackId)?.lessonCount ?? 0) * 3} questions · Will be saved as unpublished drafts.</p></div>}
        <details className="mt-4 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4"><summary className="cursor-pointer text-sm font-medium text-slate-700">Have your own Markdown pack? Upload a file</summary><label className="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 px-5 py-6 text-center hover:bg-slate-50">
          <Upload size={24} className="text-slate-500" />
          <span className="mt-2 text-sm font-semibold text-slate-800">Choose one .md teacher pack</span>
          <span className="mt-1 text-xs text-slate-500">Maximum file size: 5 MB (5,000,000 bytes)</span>
          <input type="file" accept=".md,text/markdown,text/plain" onChange={handleFileChange} className="sr-only" />
        </label></details>
        {fileName && <p className="mt-3 text-sm text-slate-700">Selected: <strong>{fileName}</strong></p>}
        {fileError && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{fileError}</p>}
      </section>

      {parsedLessons.length === 0 && <section className="rounded-2xl border-2 border-slate-300 bg-white p-6 shadow-sm"><div className="flex items-start gap-4 rounded-xl bg-slate-100 p-4"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-500 text-base font-bold text-white shadow-sm">3</span><div><h2 className="font-semibold text-slate-900">Review your pack</h2><p className="mt-1 text-sm text-slate-500">After you choose a pack, we will check its lessons and match each one to the correct curriculum objective here.</p></div></div></section>}
      {parsedLessons.length > 0 && (
        <section className="rounded-2xl border-2 border-slate-300 bg-white p-6 shadow-sm">
          <div className="flex items-start gap-4 rounded-xl bg-slate-100 p-4"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-900 text-base font-bold text-white shadow-sm">3</span><div><h2 className="font-semibold text-slate-900">Review your pack and objective matches</h2><p className="mt-1 text-sm text-slate-500">Check the lesson and question totals, then review any objective-matching issues before importing.</p></div></div>
          <div className="mt-3 flex flex-wrap gap-4 text-sm text-slate-600">
            <span>{resolved.rows.length} grade-specific lessons detected</span>
            <span>{resolved.rows.reduce((total, lesson) => total + lesson.questions.length, 0)} questions detected</span>
            <span>{resolved.rows.length} grade-specific outcomes matched</span>
          </div>
          {gradeLevels.isPending || catalogue.isPending || alignments.isPending ? <p className="mt-4 text-sm text-slate-500">Checking active curriculum grades and objective alignments…</p> : null}
          {(gradeLevels.isError || catalogue.isError || alignments.isError) && <p className="mt-4 text-sm text-red-700">Academic catalogue could not be loaded. No import is allowed.</p>}
          {resolved.errors.length > 0 && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-semibold text-red-800">Resolve these mapping issues before importing:</p>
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

      <section className="rounded-2xl border-2 border-slate-300 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-4 rounded-xl bg-slate-100 p-4"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-900 text-base font-bold text-white shadow-sm">4</span><div><h2 className="font-semibold text-slate-900">Save the materials as drafts</h2><p className="mt-1 text-sm text-slate-500">Nothing is published. Your imported content stays in the teacher library for review.</p></div></div>
        <p className="mt-3 text-sm text-slate-500">{questionsOnly ? "Each question is linked to its exact grade-level objective and saved as a manual-review question. Answer keys remain protected. No lessons are created and nothing is published." : "Each lesson is linked to its exact objective. Its three questions are created as manual-review short answers, and answer keys remain in the protected evaluation-key table. Nothing is published."}</p>
        {(importProgress.lessons > 0 || importProgress.questions > 0) && <p className="mt-3 text-sm text-slate-700">Saved so far: {importProgress.lessons} lessons and {importProgress.questions} questions.</p>}
        {message && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{message}</p>}
        {!fileName && <p className="mt-3 text-sm text-slate-500">Choose a pack above to enable the review and import steps.</p>}
        {fileName && !ready && <p className="mt-3 text-sm text-amber-700">Your pack is being checked. Import becomes available when all curriculum and objective checks pass.</p>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Link to="/teacher/content" className="text-sm font-medium text-slate-600 hover:text-slate-900">Cancel</Link>
          <button type="button" onClick={importPack} disabled={!ready || importing} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-base font-bold text-white shadow-md transition hover:bg-blue-800 focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none">
            <Upload size={16} />{importing ? "Importing…" : "Import validated drafts"}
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
