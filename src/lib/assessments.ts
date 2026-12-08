import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { RegistryError } from "@/lib/errors";
import { activeEnrolment, lockStudent } from "@/lib/registry";
import { removeFile, saveFile, type readUpload } from "@/lib/storage";
import type { AssessmentInput, GradeInput } from "@/lib/validation";

type Transaction = Prisma.TransactionClient;

export function classificationFor(score: number) {
  if (score >= 70) return "DISTINCTION";
  if (score >= 60) return "MERIT";
  if (score >= 40) return "PASS";
  return "FAIL";
}

async function lockedAssessment(tx: Transaction, id: string) {
  const matches = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "Assessment" WHERE id = ${id} FOR UPDATE
  `;
  if (!matches.length) throw new RegistryError(404, "Assessment not found.");
  return tx.assessment.findUniqueOrThrow({ where: { id } });
}

async function validateProgramme(tx: Transaction, programmeId: string | null) {
  if (programmeId && !(await tx.programme.findUnique({ where: { id: programmeId } }))) {
    throw new RegistryError(400, "Choose an existing programme.");
  }
}

export function getAssessments() {
  return db().assessment.findMany({
    include: { programme: true, _count: { select: { submissions: true, grades: true } } },
    orderBy: [{ deadline: "desc" }, { title: "asc" }],
  });
}

export function createAssessment(input: AssessmentInput) {
  return db().$transaction(async (tx) => {
    await validateProgramme(tx, input.programmeId);
    return tx.assessment.create({ data: input });
  });
}

export function updateAssessment(id: string, input: AssessmentInput) {
  return db().$transaction(async (tx) => {
    const current = await lockedAssessment(tx, id);
    await validateProgramme(tx, input.programmeId);
    if (current.programmeId !== input.programmeId) {
      await guardAssessmentHistory(tx, id, "The programme is fixed once submissions or grades exist.");
    }
    return tx.assessment.update({ where: { id }, data: input });
  });
}

export function deleteAssessment(id: string) {
  return db().$transaction(async (tx) => {
    await lockedAssessment(tx, id);
    await guardAssessmentHistory(tx, id, "Assessments with submissions or grades must be kept for the student record.");
    return tx.assessment.delete({ where: { id } });
  });
}

async function guardAssessmentHistory(tx: Transaction, assessmentId: string, message: string) {
  const [submission, grade] = await Promise.all([
    tx.submission.findFirst({ where: { assessmentId }, select: { id: true } }),
    tx.grade.findFirst({ where: { assessmentId }, select: { id: true } }),
  ]);
  if (submission || grade) throw new RegistryError(409, message);
}

export function getAssessment(id: string) {
  return db().assessment.findUnique({
    where: { id },
    include: { programme: true, submissions: true, grades: true },
  });
}

export function getAssessmentRoster(programmeId: string | null) {
  return db().student.findMany({
    where: programmeId ? { enrolments: { some: { programmeId } } } : {},
    select: { id: true, studentId: true, fullName: true },
    orderBy: { fullName: "asc" },
  });
}

export async function studentAssessmentScope(studentId: string, client: Transaction = db()) {
  const enrolment = await activeEnrolment(studentId, client);
  const options: Prisma.AssessmentWhereInput[] = [{ submissions: { some: { studentId } } }];
  if (enrolment) options.push({ programmeId: null }, { programmeId: enrolment.programmeId });
  return { enrolment, where: { OR: options } satisfies Prisma.AssessmentWhereInput };
}

export async function getStudentAssessments(studentId: string) {
  const { enrolment, where } = await studentAssessmentScope(studentId);

  const assessments = await db().assessment.findMany({
    where,
    include: { programme: true, submissions: { where: { studentId } } },
    orderBy: [{ deadline: "desc" }, { title: "asc" }],
  });
  return assessments.map((assessment) => ({
    ...assessment,
    canSubmit: Boolean(enrolment && (!assessment.programmeId || assessment.programmeId === enrolment.programmeId)),
  }));
}

export async function getStudentAssessment(studentId: string, id: string, client: Transaction = db()) {
  const { enrolment, where } = await studentAssessmentScope(studentId, client);
  const assessment = await client.assessment.findFirst({
    where: { ...where, id }, include: { programme: true, submissions: { where: { studentId } } },
  });
  return assessment && { ...assessment,
    canSubmit: Boolean(enrolment && (!assessment.programmeId || assessment.programmeId === enrolment.programmeId)),
  };
}

export function getAssessmentSummary(id: string) {
  return db().assessment.findUnique({
    where: { id }, include: { programme: true, _count: { select: { submissions: true, grades: true } } },
  });
}

export async function submitAssessment(
  assessmentId: string,
  studentId: string,
  upload: Awaited<ReturnType<typeof readUpload>>,
) {
  const filePath = await saveFile(upload.bytes, upload.extension);
  let result;
  try {
    result = await db().$transaction(async (tx) => {
      const assessment = await lockedAssessment(tx, assessmentId);
      await lockStudent(tx, studentId);
      const enrolment = await activeEnrolment(studentId, tx);
      if (!enrolment || (assessment.programmeId && enrolment.programmeId !== assessment.programmeId)) {
        throw new RegistryError(403, "A matching active enrolment in the current academic period is required.");
      }

      const where = { assessmentId_studentId: { assessmentId, studentId } };
      const previous = await tx.submission.findUnique({ where });
      const submittedAt = new Date();
      const isLate = submittedAt > assessment.deadline;
      if (previous && isLate) throw new RegistryError(409, "The deadline has passed. Your submitted file is on record.");

      const data = { filePath, originalName: upload.originalName, mimeType: upload.mimeType, submittedAt, isLate };
      const submission = await tx.submission.upsert({
        where,
        create: { ...data, assessmentId, studentId },
        update: data,
      });
      return { submission, previousPath: previous?.filePath };
    });
  } catch (error) {
    await removeFile(filePath);
    throw error;
  }
  if (result.previousPath) await removeFile(result.previousPath);
  return result.submission;
}

export async function deleteSubmission(id: string) {
  const previous = await db().$transaction(async (tx) => {
    const submission = await tx.submission.findUnique({ where: { id }, select: { assessmentId: true } });
    if (!submission) throw new RegistryError(404, "Submission not found.");
    await lockedAssessment(tx, submission.assessmentId);
    return tx.submission.delete({ where: { id } });
  });
  await removeFile(previous.filePath);
}

export function saveGrade(input: GradeInput) {
  return db().$transaction(async (tx) => {
    const { assessmentId, studentId, score, published } = input;
    const assessment = await lockedAssessment(tx, assessmentId);
    if (!(await tx.student.findUnique({ where: { id: studentId }, select: { id: true } }))) {
      throw new RegistryError(404, "Student not found.");
    }
    if (assessment.programmeId && !(await tx.enrolment.findFirst({
      where: { studentId, programmeId: assessment.programmeId },
      select: { id: true },
    }))) {
      throw new RegistryError(400, "Choose a student with an enrolment in this assessment's programme.");
    }
    const classification = classificationFor(score);
    return tx.grade.upsert({
      where: { assessmentId_studentId: { assessmentId, studentId } },
      create: { assessmentId, studentId, score, classification, published },
      update: { score, classification, published },
    });
  });
}

export function getMarksheet(studentId: string, publishedOnly: boolean) {
  return db().grade.findMany({
    where: { studentId, ...(publishedOnly ? { published: true } : {}) },
    include: { assessment: { include: { programme: true } } },
    orderBy: [{ assessment: { deadline: "desc" } }, { assessment: { title: "asc" } }],
  });
}

export function getRegistryGrades(published?: boolean) {
  return db().grade.findMany({
    where: { published },
    include: { assessment: true, student: true },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
  });
}
