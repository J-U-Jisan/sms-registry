import { Prisma } from "@/generated/prisma/client";
import type { EnrolmentStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { RegistryError } from "@/lib/errors";
import { FULL_YEAR_TERM, isCurrentEnrolment } from "@/lib/academic-period";
import { paginationFor, type PaginationInput } from "@/lib/pagination";
import { academicYearFor, addUtcDays, currentYearStart } from "@/lib/format";
import { calendarToday } from "@/lib/dates";
import {
  filtersInput,
  paginationInput,
  periodInput,
  type EnrolmentInput,
  type IdentityInput,
} from "@/lib/validation";
import type { z } from "zod";
export { recordPayment } from "@/lib/payments";

type Transaction = Prisma.TransactionClient;
export type Period = z.output<typeof periodInput>;
export type Filters = z.output<typeof filtersInput>;

export async function lockStudent(tx: Transaction, id: string) {
  const matches = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "Student" WHERE id = ${id} FOR UPDATE
  `;
  if (!matches.length) throw new RegistryError(404, "Student not found.");
}

export async function getPeriod(client: Pick<Transaction, "appConfig"> = db()): Promise<Period | null> {
  const rows = await client.appConfig.findMany({
    where: { key: { in: ["currentAcademicYear", "currentTerm"] } },
  });
  const values = Object.fromEntries(rows.map(({ key, value }) => [key, value]));
  const result = periodInput.safeParse({ academicYear: values.currentAcademicYear, term: values.currentTerm });
  return result.success ? result.data : null;
}

export function defaultPeriod(timeZone = "UTC"): Period {
  return { academicYear: academicYearFor(currentYearStart(new Date(), timeZone)), term: FULL_YEAR_TERM };
}

export async function savePeriod(period: Period) {
  await db().$transaction([
    db().appConfig.upsert({
      where: { key: "currentAcademicYear" },
      create: { key: "currentAcademicYear", value: period.academicYear },
      update: { value: period.academicYear },
    }),
    db().appConfig.upsert({
      where: { key: "currentTerm" },
      create: { key: "currentTerm", value: String(period.term) },
      update: { value: String(period.term) },
    }),
  ]);
  return period;
}

export async function activeEnrolment(studentId: string, client: Transaction = db()) {
  const period = await getPeriod(client);
  // The database guarantees at most one active enrolment per student.
  const enrolment = await client.enrolment.findFirst({
    where: { studentId, status: "ENROLLED" },
    orderBy: { enrolledAt: "desc" },
  });
  return enrolment && isCurrentEnrolment(enrolment, period) ? enrolment : null;
}

export function getProgrammes() {
  return db().programme.findMany({ orderBy: { name: "asc" } });
}

async function addEnrolment(tx: Transaction, studentId: string, input: EnrolmentInput, timeZone = "UTC") {
  const programme = await tx.programme.findUnique({ where: { id: input.programmeId } });
  if (!programme) throw new RegistryError(400, "Choose an existing programme.");

  const active = await tx.enrolment.findFirst({ where: { studentId, status: "ENROLLED" } });
  if (active) {
    throw new RegistryError(409, "Complete, defer, or withdraw the active enrolment before re-enrolling.");
  }

  const { programmeId, academicYear, term, dueDate } = input;
  const previous = await tx.enrolment.findUnique({
    where: { studentId_academicYear_term_programmeId: { studentId, academicYear, term, programmeId } },
  });
  if (previous) throw new RegistryError(409, "This student already has this programme and period on record.");

  const enrolledAt = new Date();
  return tx.enrolment.create({
    data: {
      studentId,
      programmeId,
      academicYear,
      term,
      enrolledAt,
      feeCharge: {
        create: { amount: programme.feeAmount, dueDate: dueDate ?? addUtcDays(calendarToday(enrolledAt, timeZone), 30) },
      },
    },
    include: { programme: true, feeCharge: true },
  });
}

export async function allocateStudentId(tx: Transaction, academicYear: string) {
  const [{ value }] = await tx.$queryRaw<Array<{ value: bigint }>>`
    SELECT nextval('student_public_id_seq') AS value
  `;
  return `SMS-${academicYear.slice(0, 4)}-${String(value).padStart(4, "0")}`;
}

export async function registerStudent(identity: IdentityInput, enrolment: EnrolmentInput, timeZone = "UTC") {
  try {
    return await db().$transaction(async (tx) => {
      const studentId = await allocateStudentId(tx, enrolment.academicYear);
      const student = await tx.student.create({ data: { ...identity, studentId } });
      const firstEnrolment = await addEnrolment(tx, student.id, enrolment, timeZone);
      return { ...student, enrolment: firstEnrolment };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new RegistryError(409, "This email address is already registered.");
    }
    throw error;
  }
}

export async function updateIdentity(studentId: string, input: Partial<IdentityInput>) {
  try {
    return await db().student.update({ where: { id: studentId }, data: input });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new RegistryError(409, "This email address is already registered.");
    }
    throw error;
  }
}

export function reenrolStudent(studentId: string, input: EnrolmentInput, timeZone = "UTC") {
  return db().$transaction(async (tx) => {
    await lockStudent(tx, studentId);
    return addEnrolment(tx, studentId, input, timeZone);
  });
}

export async function changeEnrolmentStatus(id: string, status: EnrolmentStatus) {
  return db().$transaction(async (tx) => {
    const enrolment = await tx.enrolment.findUnique({ where: { id }, select: { studentId: true } });
    if (!enrolment) throw new RegistryError(404, "Enrolment not found.");
    await lockStudent(tx, enrolment.studentId);
    if (status === "ENROLLED") {
      const other = await tx.enrolment.findFirst({
        where: { studentId: enrolment.studentId, status: "ENROLLED", id: { not: id } },
      });
      if (other) throw new RegistryError(409, "This student already has an active enrolment.");
    }
    return tx.enrolment.update({ where: { id }, data: { status } });
  });
}

function enrolmentFilters(filters: Filters): Prisma.EnrolmentWhereInput {
  return {
    programmeId: filters.programme,
    status: filters.status,
    academicYear: filters.year,
    term: filters.term,
  };
}

function nameFilter(q?: string): Prisma.StudentWhereInput {
  return q
    ? { OR: [
        { fullName: { contains: q, mode: "insensitive" } },
        { studentId: { contains: q, mode: "insensitive" } },
      ] }
    : {};
}

export async function getStudents(
  input: Filters & Partial<PaginationInput> = {},
  client: Pick<ReturnType<typeof db>, "$transaction"> = db(),
) {
  const { page, pageSize, ...filters } = input;
  const requested = paginationInput.parse({ page, pageSize });
  const hasEnrolmentFilter = Boolean(filters.programme || filters.status || filters.year || filters.term !== undefined);
  const enrolments = enrolmentFilters(filters);
  const where: Prisma.StudentWhereInput = {
    ...nameFilter(filters.q),
    ...(hasEnrolmentFilter ? { enrolments: { some: enrolments } } : {}),
  };

  // Count and rows use the same snapshot, including when enrolments change concurrently.
  return client.$transaction(async (tx) => {
    const total = await tx.student.count({ where });
    const pagination = paginationFor(total, requested);
    const students = await tx.student.findMany({
      where,
      skip: (pagination.page - 1) * pagination.pageSize,
      take: pagination.pageSize,
      orderBy: [{ fullName: "asc" }, { id: "asc" }],
      include: {
        enrolments: {
          where: enrolments,
          orderBy: [{ enrolledAt: "desc" }, { createdAt: "desc" }],
          take: 1,
          include: { programme: true },
        },
      },
    });
    return { students, pagination };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

export function getEnrolments(filters: Filters = {}) {
  return db().enrolment.findMany({
    where: { ...enrolmentFilters(filters), student: nameFilter(filters.q) },
    include: { student: true, programme: true, feeCharge: true },
    orderBy: [{ enrolledAt: "desc" }, { createdAt: "desc" }],
  });
}

export function getStudent(studentId: string) {
  return db().student.findUnique({
    where: { id: studentId },
    include: {
      enrolments: {
        orderBy: [{ enrolledAt: "desc" }, { createdAt: "desc" }],
        include: { programme: true, feeCharge: true, payments: { select: { amount: true } } },
      },
    },
  });
}

type FeeData = { feeCharge: { amount: Prisma.Decimal; dueDate: Date } | null; payments: { amount: Prisma.Decimal }[] };

export function feeBalance(data: FeeData, now = new Date(), timeZone = "UTC") {
  const charged = data.feeCharge?.amount ?? new Prisma.Decimal(0);
  const paid = data.payments.reduce((sum, payment) => sum.plus(payment.amount), new Prisma.Decimal(0));
  const outstanding = Prisma.Decimal.max(0, charged.minus(paid));
  const overpaid = Prisma.Decimal.max(0, paid.minus(charged));
  const overdue = Boolean(data.feeCharge && outstanding.gt(0) && data.feeCharge.dueDate < calendarToday(now, timeZone));
  return { charged, paid, outstanding, overpaid, overdue };
}

export function getFeeAccount(id: string) {
  return db().enrolment.findUnique({
    where: { id },
    include: {
      student: true,
      programme: true,
      feeCharge: true,
      payments: { orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }] },
      paymentRequests: { orderBy: [{ createdAt: "desc" }, { id: "asc" }] },
    },
  });
}

export async function getFeeAccounts({ overdueOnly = false, studentId, timeZone = "UTC" }: { overdueOnly?: boolean; studentId?: string; timeZone?: string } = {}) {
  const now = new Date();
  const rows = await db().enrolment.findMany({
    where: {
      studentId,
      feeCharge: overdueOnly ? { dueDate: { lt: calendarToday(now, timeZone) } } : { isNot: null },
    },
    include: { student: true, programme: true, feeCharge: true, payments: { select: { amount: true } } },
    orderBy: [{ feeCharge: { dueDate: "asc" } }, { id: "asc" }],
  });
  const accounts = rows.map((row) => ({ ...row, balance: feeBalance(row, now, timeZone) }));
  return overdueOnly ? accounts.filter(({ balance }) => balance.overdue) : accounts;
}

