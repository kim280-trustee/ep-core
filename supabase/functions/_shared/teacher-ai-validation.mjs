const STUDENT_IDENTIFIER_PATTERNS = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  /(?:\+?66|0)[\s().-]?(?:[0-9][\s().-]?){8,9}/,
  /\b[0-9](?:[\s-]?[0-9]){12}\b/,
  /\b(?:student|learner|school|national)\s*(?:id|number|no\.?|name)\s*[:#-]?\s*[A-Z0-9ก-๙._ -]{2,}\b/i,
  /(?:รหัสนักเรียน|เลขประจำตัวนักเรียน|รหัสโรงเรียน|เลขประจำตัวประชาชน)\s*[:：#-]?\s*[A-Z0-9ก-๙ -]{2,}/i,
  /(?:ชื่อนักเรียน|ชื่อผู้เรียน|ชื่อ-นามสกุล)\s*[:：-]?\s*[ก-๙A-Z][ก-๙A-Z .'-]{1,}/i,
];

export function validateMarkingFeedback({ format, studentResponse, markingCriteria, maxMarks }) {
  if (format !== "marking_feedback") return null;
  if (typeof studentResponse !== "string" || !studentResponse.trim() ||
      !Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > 100) {
    return "Enter an anonymized learner response and a whole-number maximum mark from 1 to 100.";
  }
  const combinedText = studentResponse + "\n" + (typeof markingCriteria === "string" ? markingCriteria : "");
  if (STUDENT_IDENTIFIER_PATTERNS.some((pattern) => pattern.test(combinedText))) {
    return "Remove names, email addresses, phone numbers and student identifiers from the response and criteria before requesting AI marking feedback.";
  }
  return null;
}

export function extractTeacherAiOutput(provider, result) {
  if (provider === "cloudflare") {
    const content = result?.choices?.[0]?.message?.content;
    return typeof content === "string" ? content.trim() : "";
  }
  if (provider === "openai") {
    if (!Array.isArray(result?.output)) return "";
    return result.output
      .filter((item) => item?.type === "message" && Array.isArray(item.content))
      .flatMap((item) => item.content)
      .filter((item) => item?.type === "output_text" && typeof item.text === "string")
      .map((item) => item.text)
      .join("\n")
      .trim();
  }
  return "";
}


/**
 * Repairs predictable formatting and teaching-example defects in beginner
 * personal-introduction lesson plans. This is deliberately scoped to this
 * lesson type; other generated materials are returned unchanged.
 */
export function normalizeBeginnerIntroductionLessonPlan(input) {
  if (typeof input !== "string") return "";

  let output = input.replace(
    /(^|\n)([ \t]*(?:[•*-]\s*)?)(My name is|I am|My hobby is|My favorite [^:\n]+)\s*-\s*(.*)$/gim,
    (_line, newline, indentation, starter, rawRemainder) => {
      const remainder = String(rawRemainder ?? "").trim();
      if (/^(?:\.\s*)?\((?:Nationality|Thai|English)(?:\s*\/\s*(?:Thai|English))*\)/i.test(remainder)) {
        return newline + indentation + starter.trimEnd() + " - __________. (Write your own nationality.)";
      }
      if (!remainder || remainder === "." || /^years old\b/i.test(remainder) || /^\./.test(remainder) || /^\(/.test(remainder)) {
        const suffix = remainder.replace(/^\.\s*/, "");
        return newline + indentation + starter.trimEnd() + " - __________" +
          (/^years old\b/i.test(suffix) ? " " + suffix : suffix ? ". " + suffix : ".");
      }
      return newline + indentation + starter.trimEnd() + " - " + remainder;
    },
  );

  output = output.replace(
    /(Hello,\s*my name is\s+)(\[[^\]]+\]|[A-Z][A-Za-z'-]*)(\.\s*)I am\s+\2\./gi,
    "$1$2$3I am [Age] years old.",
  );

  // Provider output is sometimes flattened into a single paragraph. Repair
  // only known empty sentence-frame patterns without consuming the paragraph.
  output = output.replace(
    /\bI am\s*-\s*(?!_+)(?:\.\s*)?(?:\((?:Nationality|Thai\s*\/\s*English)\))?(?!\s*years old\b)/gi,
    "I am - __________. (Write your own nationality.)",
  );
  output = output.replace(
    /(Words:\s*)Thai\s*\/\s*(12\s*\/\s*Somchai\s*\/\s*reading)/gi,
    "$1$2. Write your own nationality.",
  );
  output = output.replace(
    /\b(My name is|My hobby is|My favorite [^:\n.]+)\s*-\s*(?!_+)(?:\.\s*)?/gi,
    (match, starter, nationalityChoice) => nationalityChoice
      ? starter + " - __________. (Write your own nationality.)"
      : starter + " - __________",
  );
  output = output.replace(
    /\b(I am)\s*-\s*(?!_+)(?=years old\b)/gi,
    "$1 - __________ ",
  );
  output = output.replace(
    /\b(My hobby is|My favorite [^:\n.]+)\s*-\s*(?!_+)(?=\()/gi,
    "$1 - __________ ",
  );

  return output;
}
