import { randomInt, randomUUID } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPeriod } from "@/lib/registry";

export async function createListFixture(client: PrismaClient) {
  const token = randomUUID().slice(0, 8);
  const prefix = `List fixture ${token}`;
  const period = await getPeriod(client) ?? { academicYear: "2026/27", term: 3 };
  const sequence = BigInt(Date.now()) * 1_000_000n + BigInt(randomInt(1000, 900_000));
  const classes = ["FAIL", "PASS", "MERIT", "DISTINCTION"] as const;
  return client.$transaction(async (tx) => {
    const programme = await tx.programme.create({ data: { code: `LA-${token}`, name: `${prefix} Computing`, feeAmount: "100" } });
    const otherProgramme = await tx.programme.create({ data: { code: `LB-${token}`, name: `${prefix} Business`, feeAmount: "100" } });
    const students = [];
    const accounts = [];
    for (let index = 0; index < 23; index++) {
      const student = await tx.student.create({ data: {
        studentId: `SMS-2099-${sequence + BigInt(index)}`, fullName: `${prefix} Student ${String(index).padStart(2, "0")}`,
        email: `${token}-${index}@lists.example.test`, dateOfBirth: new Date("2004-03-18"),
      } });
      students.push(student);
      const amountPaid = index % 5 === 2 ? "100" : index % 5 === 4 ? "125" : index % 5 === 3 ? "25" : "0";
      const account = await tx.enrolment.create({ data: {
        studentId: student.id, programmeId: index === 22 ? otherProgramme.id : programme.id, ...period,
        feeCharge: { create: { amount: "100", dueDate: new Date(index % 5 === 1 ? "2026-12-10" : "2026-12-08") } },
        ...(amountPaid !== "0" ? { payments: { create: { amount: amountPaid, reference: `CONFIRMED-${index}`, paidAt: new Date("2026-01-02T12:34:56Z") } } } : {}),
      } });
      accounts.push({ ...account, amountPaid });
      if (index < 13) await tx.paymentRequest.create({ data: {
        enrolmentId: account.id, amount: "50", reference: `QUEUE-${index}`, method: "BANK_TRANSFER", paidAt: new Date("2026-01-02T12:34:56Z"),
      } });
    }
    await tx.paymentRequest.create({ data: {
      enrolmentId: accounts[0].id, amount: "50", reference: "REJECTED", method: "CASH", paidAt: new Date("2026-01-02"),
      status: "REJECTED", reviewedAt: new Date(), reviewNote: "Test rejection",
    } });
    const confirmed = await tx.payment.findFirstOrThrow({ where: { enrolmentId: accounts[2].id } });
    await tx.paymentRequest.create({ data: {
      enrolmentId: accounts[2].id, amount: confirmed.amount, reference: confirmed.reference, method: "CASH", paidAt: confirmed.paidAt,
      status: "APPROVED", reviewedAt: new Date(), paymentId: confirmed.id,
    } });
    const assessments = [];
    const edgeDeadlines = ["2026-12-07T17:59:59.999Z", "2026-12-07T18:00:00Z", "2026-12-08T17:59:59.999Z", "2026-12-08T18:00:00Z"];
    for (let index = 0; index < 14; index++) {
      const assessment = await tx.assessment.create({ data: {
        title: `${prefix} Assessment ${String(index).padStart(2, "0")}`, module: `${prefix} Module ${index % 3}`,
        programmeId: index === 13 ? null : index === 12 ? otherProgramme.id : programme.id,
        deadline: new Date(edgeDeadlines[index] ?? `2026-12-${String(9 + index).padStart(2, "0")}T12:00:00Z`),
      } });
      assessments.push(assessment);
      if (index < 12) await tx.grade.create({ data: {
        studentId: students[0].id, assessmentId: assessment.id, score: [30, 50, 65, 80][index % 4],
        classification: classes[index % 4], published: index < 8,
      } });
    }
    const submission = async (studentId: string, assessmentId: string, isLate: boolean) => tx.submission.create({ data: {
      studentId, assessmentId, isLate, filePath: `fixture-${token}.pdf`, originalName: "Fixture.pdf", mimeType: "application/pdf",
      submittedAt: new Date(isLate ? "2026-12-09T12:00:00Z" : "2026-12-01T12:00:00Z"),
    } });
    await submission(students[0].id, assessments[0].id, false);
    await submission(students[0].id, assessments[1].id, true);
    await submission(students[1].id, assessments[2].id, false);
    for (let index = 1; index < 22; index++) {
      if (index % 3 !== 2) await submission(students[index].id, assessments[0].id, index % 3 === 1);
      if (index !== 21) await tx.grade.create({ data: {
        studentId: students[index].id, assessmentId: assessments[0].id,
        score: [30, 50, 65, 80][index % 4], classification: classes[index % 4], published: index % 2 === 0,
      } });
    }
    return { token, prefix, programme, otherProgramme, students, accounts, assessments };
  }, { timeout: 20_000 });
}

export async function removeListFixture(client: PrismaClient, fixture: Awaited<ReturnType<typeof createListFixture>>) {
  const studentId = { in: fixture.students.map(({ id }) => id) };
  const assessmentId = { in: fixture.assessments.map(({ id }) => id) };
  await client.$transaction(async (tx) => {
    await tx.submission.deleteMany({ where: { OR: [{ studentId }, { assessmentId }] } });
    await tx.grade.deleteMany({ where: { OR: [{ studentId }, { assessmentId }] } });
    await tx.paymentRequest.deleteMany({ where: { enrolment: { studentId } } });
    await tx.payment.deleteMany({ where: { enrolment: { studentId } } });
    await tx.feeCharge.deleteMany({ where: { enrolment: { studentId } } });
    await tx.enrolment.deleteMany({ where: { studentId } });
    await tx.student.deleteMany({ where: { id: studentId } });
    await tx.assessment.deleteMany({ where: { id: assessmentId } });
    await tx.programme.deleteMany({ where: { id: { in: [fixture.programme.id, fixture.otherProgramme.id] } } });
  });
}
