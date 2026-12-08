import { Prisma } from "@/generated/prisma/client";
import type { z } from "zod";
import { db } from "@/lib/db";
import { calendarToday, deadlineRange } from "@/lib/dates";
import { dateInput } from "@/lib/format";
import { feeBalance } from "@/lib/registry";
import { studentAssessmentScope } from "@/lib/assessments";
import { paginationFor, type Pagination, type PaginationInput } from "@/lib/pagination";
import {
  assessmentRosterInput, feeAccountsInput, paymentVerificationInput, staffAssessmentsInput,
  staffMarksheetInput, studentAssessmentsInput, studentMarksheetInput,
} from "@/lib/list-validation";

type Client = Pick<ReturnType<typeof db>, "$transaction">;
const snapshot = { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead };

async function readPage<T>(requested: PaginationInput, count: () => Promise<number>, rows: (page: Pagination) => Promise<T[]>) {
  const pagination = paginationFor(await count(), requested);
  return { rows: await rows(pagination), pagination };
}

const bounds = (page: Pagination) => ({ skip: (page.page - 1) * page.pageSize, take: page.pageSize });
const name = (value?: string) => value ? { contains: value, mode: "insensitive" as const } : undefined;

function submissionFilter(studentId: string | undefined, status: z.output<typeof studentAssessmentsInput>["submission"], assessmentId?: string) {
  if (!status) return undefined;
  const where = { studentId, assessmentId, ...(status !== "pending" ? { isLate: status === "late" } : {}) };
  return status === "pending" ? { none: where } : { some: where };
}

export async function listStudentAssessments(
  studentId: string, input: Partial<z.output<typeof studentAssessmentsInput>> = {}, client: Client = db(),
) {
  const query = studentAssessmentsInput.parse(input);
  return client.$transaction(async (tx) => {
    const { enrolment, where: scope } = await studentAssessmentScope(studentId, tx);
    const where: Prisma.AssessmentWhereInput = { ...scope, submissions: submissionFilter(studentId, query.submission) };
    const result = await readPage(query, () => tx.assessment.count({ where }), (page) => tx.assessment.findMany({
      where, ...bounds(page), include: { programme: true, submissions: { where: { studentId } } },
      orderBy: [{ deadline: "desc" }, { title: "asc" }, { id: "asc" }],
    }));
    return { ...result, rows: result.rows.map((assessment) => ({ ...assessment,
      canSubmit: Boolean(enrolment && (!assessment.programmeId || assessment.programmeId === enrolment.programmeId)),
    })) };
  }, snapshot);
}

export async function listStudentMarksheet(
  studentId: string, publishedOnly: boolean, input: Partial<z.output<typeof studentMarksheetInput>> = {}, client: Client = db(),
) {
  const query = studentMarksheetInput.parse(input);
  const where: Prisma.GradeWhereInput = {
    studentId, ...(publishedOnly ? { published: true } : {}), classification: query.classification,
    ...(query.module ? { assessment: { module: query.module } } : {}),
  };
  return client.$transaction((tx) => readPage(query, () => tx.grade.count({ where }), (page) => tx.grade.findMany({
    where, ...bounds(page), include: { assessment: { include: { programme: true } } },
    orderBy: [{ assessment: { deadline: "desc" } }, { assessment: { title: "asc" } }, { id: "asc" }],
  })), snapshot);
}

export async function getStudentModules(studentId: string, client: Pick<ReturnType<typeof db>, "assessment"> = db()) {
  const rows = await client.assessment.findMany({
    where: { grades: { some: { studentId, published: true } } },
    select: { module: true }, distinct: ["module"], orderBy: { module: "asc" },
  });
  return rows.map(({ module }) => module);
}

export async function listStaffAssessments(
  input: Partial<z.output<typeof staffAssessmentsInput>> = {}, timeZone = "UTC", client: Client = db(),
) {
  const query = staffAssessmentsInput.parse(input);
  const where: Prisma.AssessmentWhereInput = {
    programmeId: query.programme === "general" ? null : query.programme,
    deadline: deadlineRange(query.deadlineFrom, query.deadlineTo, timeZone),
  };
  return client.$transaction((tx) => readPage(query, () => tx.assessment.count({ where }), (page) => tx.assessment.findMany({
    where, ...bounds(page), include: { programme: true, _count: { select: { submissions: true, grades: true } } },
    orderBy: [{ deadline: "desc" }, { title: "asc" }, { id: "asc" }],
  })), snapshot);
}

export async function listAssessmentRoster(
  assessmentId: string, programmeId: string | null, input: Partial<z.output<typeof assessmentRosterInput>> = {}, client: Client = db(),
) {
  const query = assessmentRosterInput.parse(input);
  const where: Prisma.StudentWhereInput = {
    ...(programmeId ? { enrolments: { some: { programmeId } } } : {}),
    fullName: name(query.student),
    submissions: submissionFilter(undefined, query.submission, assessmentId),
    ...(query.result ? { grades: query.result === "ungraded" ? { none: { assessmentId } }
      : { some: { assessmentId, classification: query.result } } } : {}),
  };
  return client.$transaction((tx) => readPage(query, () => tx.student.count({ where }), (page) => tx.student.findMany({
    where, ...bounds(page), orderBy: [{ fullName: "asc" }, { id: "asc" }],
    include: { submissions: { where: { assessmentId } }, grades: { where: { assessmentId } } },
  })), snapshot);
}

export async function listStaffMarksheet(
  input: Partial<z.output<typeof staffMarksheetInput>> = {}, client: Client = db(),
) {
  const query = staffMarksheetInput.parse(input);
  const where: Prisma.GradeWhereInput = {
    ...(query.student ? { student: { fullName: name(query.student) } } : {}),
    ...(query.assessment ? { assessment: { title: name(query.assessment) } } : {}),
    classification: query.classification,
    published: query.state ? query.state === "published" : undefined,
  };
  return client.$transaction((tx) => readPage(query, () => tx.grade.count({ where }), (page) => tx.grade.findMany({
    where, ...bounds(page), include: { assessment: true, student: true },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
  })), snapshot);
}

export async function listPaymentVerification(
  input: Partial<z.output<typeof paymentVerificationInput>> = {}, client: Client = db(),
) {
  const query = paymentVerificationInput.parse(input);
  const where: Prisma.PaymentRequestWhereInput = {
    status: "PENDING", ...(query.student ? { enrolment: { student: { fullName: name(query.student) } } } : {}),
  };
  return client.$transaction((tx) => readPage(query, () => tx.paymentRequest.count({ where }), (page) => tx.paymentRequest.findMany({
    where, ...bounds(page), include: { enrolment: { include: { student: true, programme: true } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  })), snapshot);
}

export async function listFeeAccounts(
  input: Partial<z.output<typeof feeAccountsInput>> = {}, timeZone = "UTC", client: Client = db(), now = new Date(),
) {
  const query = feeAccountsInput.parse(input);
  const today = dateInput(calendarToday(now, timeZone));
  const paid = Prisma.sql`COALESCE(confirmed.paid, 0)`;
  const debt = Prisma.sql`(charge.amount - ${paid})`;
  const conditions = [Prisma.sql`TRUE`];
  if (query.student) conditions.push(Prisma.sql`strpos(lower(student."fullName"), lower(${query.student})) > 0`);
  if (query.programme) conditions.push(Prisma.sql`enrolment."programmeId" = ${query.programme}`);
  if (query.status === "settled") conditions.push(Prisma.sql`${debt} <= 0`);
  if (query.status === "due") conditions.push(Prisma.sql`${debt} > 0 AND charge."dueDate" >= ${today}::date`);
  if (query.status === "overdue") conditions.push(Prisma.sql`${debt} > 0 AND charge."dueDate" < ${today}::date`);
  const source = Prisma.sql`
    FROM "Enrolment" enrolment
    JOIN "Student" student ON student.id = enrolment."studentId"
    JOIN "FeeCharge" charge ON charge."enrolmentId" = enrolment.id
    LEFT JOIN (
      SELECT "enrolmentId", SUM(amount) AS paid FROM "Payment" GROUP BY "enrolmentId"
    ) confirmed ON confirmed."enrolmentId" = enrolment.id
    WHERE ${Prisma.join(conditions, " AND ")}
  `;
  return client.$transaction(async (tx) => {
    const [totals] = await tx.$queryRaw<Array<{
      total: bigint; charged: Prisma.Decimal; paid: Prisma.Decimal; outstanding: Prisma.Decimal;
    }>>(Prisma.sql`
      SELECT COUNT(*) AS total, COALESCE(SUM(charge.amount), 0) AS charged,
        COALESCE(SUM(${paid}), 0) AS paid,
        COALESCE(SUM(GREATEST(${debt}, 0)), 0) AS outstanding ${source}
    `);
    const pagination = paginationFor(Number(totals.total), query);
    const ids = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT enrolment.id ${source} ORDER BY charge."dueDate" ASC, enrolment.id ASC
      LIMIT ${pagination.pageSize} OFFSET ${(pagination.page - 1) * pagination.pageSize}
    `);
    const rows = await tx.enrolment.findMany({
      where: { id: { in: ids.map(({ id }) => id) } },
      include: { student: true, programme: true, feeCharge: true, payments: { select: { amount: true } } },
      orderBy: [{ feeCharge: { dueDate: "asc" } }, { id: "asc" }],
    });
    return {
      rows: rows.map((row) => ({ ...row, balance: feeBalance(row, now, timeZone) })), pagination,
      totals: { charged: totals.charged.toString(), paid: totals.paid.toString(), outstanding: totals.outstanding.toString() },
    };
  }, snapshot);
}
