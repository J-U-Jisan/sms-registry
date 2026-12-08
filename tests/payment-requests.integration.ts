import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { RegistryError } from "@/lib/errors";
import { recordPayment, reviewPaymentRequest, submitPaymentRequest } from "@/lib/payments";
import { feeBalance } from "@/lib/registry";
import { paymentRequestInput } from "@/lib/validation";

const connectionString = process.env.PAYMENT_TEST_DATABASE_URL || process.env.TEST_DATABASE_URL;
if (!connectionString) throw new Error("Set PAYMENT_TEST_DATABASE_URL to a migrated test database before running payment integration tests.");
const client = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const studentIds: string[] = [];
let programmeId: string | undefined;
const claim = (reference: string) => paymentRequestInput.parse({
  amount: "125.50", reference, method: "BANK_TRANSFER", paidAt: "2026-01-02T12:00:00Z",
});
const isError = (status: number) => (error: unknown) => error instanceof RegistryError && error.status === status;

async function account() {
  const token = randomUUID();
  const student = await client.student.create({ data: {
    studentId: `TEST-${token}`, fullName: "Payment integration test", email: `${token}@example.test`, dateOfBirth: new Date("2004-01-01"),
  } });
  studentIds.push(student.id);
  const enrolment = await client.enrolment.create({ data: {
    studentId: student.id, programmeId: programmeId!, academicYear: "2026/27", term: 3,
    feeCharge: { create: { amount: "500.00", dueDate: new Date("2026-01-01") } },
  } });
  return { enrolmentId: enrolment.id, studentId: student.id };
}

async function balance(enrolmentId: string) {
  const enrolment = await client.enrolment.findUniqueOrThrow({ where: { id: enrolmentId }, include: { feeCharge: true, payments: true } });
  return feeBalance(enrolment);
}

describe("payment verification in PostgreSQL", { concurrency: false }, () => {
  before(async () => {
    const programme = await client.programme.create({ data: { code: `TEST-${randomUUID()}`, name: "Payment integration test", feeAmount: "500.00" } });
    programmeId = programme.id;
  });

  after(async () => {
    try {
      if (programmeId) await client.$transaction(async (tx) => {
        const ownership = { enrolment: { studentId: { in: studentIds } } };
        await tx.paymentRequest.deleteMany({ where: ownership });
        await tx.payment.deleteMany({ where: ownership });
        await tx.feeCharge.deleteMany({ where: ownership });
        await tx.enrolment.deleteMany({ where: { studentId: { in: studentIds } } });
        await tx.student.deleteMany({ where: { id: { in: studentIds } } });
        await tx.programme.delete({ where: { id: programmeId } });
      });
    } finally {
      await client.$disconnect();
    }
  });

  it("pending submissions leave paid amounts and outstanding balances unchanged", async () => {
    const { enrolmentId, studentId } = await account();
    const request = await submitPaymentRequest(enrolmentId, studentId, claim("PENDING-1"), client);
    assert.equal(request.status, "PENDING");
    assert.equal(request.paymentId, null);
    assert.equal((await balance(enrolmentId)).outstanding.toFixed(2), "500.00");
    assert.equal(await client.payment.count({ where: { enrolmentId } }), 0);
  });

  it("approval links one confirmed payment with the exact submitted amount and timestamp", async () => {
    const { enrolmentId, studentId } = await account();
    const request = await submitPaymentRequest(enrolmentId, studentId, claim("APPROVE-1"), client);
    const approved = await reviewPaymentRequest(request.id, { status: "APPROVED" }, client);
    const payment = await client.payment.findUniqueOrThrow({ where: { id: approved.paymentId! } });
    assert.equal(payment.amount.toFixed(2), "125.50");
    assert.equal(payment.paidAt.toISOString(), claim("x").paidAt.toISOString());
    assert.equal((await balance(enrolmentId)).outstanding.toFixed(2), "374.50");
    await assert.rejects(reviewPaymentRequest(request.id, { status: "APPROVED" }, client), isError(409));
    assert.equal(await client.payment.count({ where: { enrolmentId } }), 1);
  });

  it("rejection keeps history and allows a corrected submission with the same reference", async () => {
    const { enrolmentId, studentId } = await account();
    const request = await submitPaymentRequest(enrolmentId, studentId, claim("CORRECT-1"), client);
    await reviewPaymentRequest(request.id, { status: "REJECTED", reviewNote: "Check the transaction details" }, client);
    assert.equal((await balance(enrolmentId)).outstanding.toFixed(2), "500.00");
    const corrected = await submitPaymentRequest(enrolmentId, studentId, claim("correct-1"), client);
    assert.notEqual(corrected.id, request.id);
    assert.equal(await client.paymentRequest.count({ where: { enrolmentId } }), 2);
    await assert.rejects(reviewPaymentRequest(request.id, { status: "APPROVED" }, client), isError(409));
  });

  it("rejects submissions to another student's fee account", async () => {
    const { enrolmentId } = await account();
    await assert.rejects(submitPaymentRequest(enrolmentId, "someone-else", claim("OWNER-1"), client), isError(404));
    assert.equal(await client.paymentRequest.count({ where: { enrolmentId } }), 0);
  });

  it("simultaneous approvals can credit the account only once", async () => {
    const { enrolmentId, studentId } = await account();
    const request = await submitPaymentRequest(enrolmentId, studentId, claim("RACE-APPROVE"), client);
    const results = await Promise.allSettled([
      reviewPaymentRequest(request.id, { status: "APPROVED" }, client),
      reviewPaymentRequest(request.id, { status: "APPROVED" }, client),
    ]);
    assert.equal(results.filter(({ status }) => status === "fulfilled").length, 1);
    assert.ok(results.some((result) => result.status === "rejected" && isError(409)(result.reason)));
    assert.equal(await client.payment.count({ where: { enrolmentId } }), 1);
    assert.equal((await balance(enrolmentId)).outstanding.toFixed(2), "374.50");
  });

  it("simultaneous approval and rejection produce a single consistent decision", async () => {
    const { enrolmentId, studentId } = await account();
    const request = await submitPaymentRequest(enrolmentId, studentId, claim("RACE-DECISION"), client);
    const results = await Promise.allSettled([
      reviewPaymentRequest(request.id, { status: "APPROVED" }, client),
      reviewPaymentRequest(request.id, { status: "REJECTED", reviewNote: "Unable to verify" }, client),
    ]);
    assert.equal(results.filter(({ status }) => status === "fulfilled").length, 1);
    assert.ok(results.some((result) => result.status === "rejected" && isError(409)(result.reason)));
    const decided = await client.paymentRequest.findUniqueOrThrow({ where: { id: request.id } });
    const credited = decided.status === "APPROVED";
    assert.equal(await client.payment.count({ where: { enrolmentId } }), credited ? 1 : 0);
    assert.equal((await balance(enrolmentId)).outstanding.toFixed(2), credited ? "374.50" : "500.00");
  });

  it("simultaneous duplicate submissions are detected regardless of reference case", async () => {
    const { enrolmentId, studentId } = await account();
    const results = await Promise.allSettled([
      submitPaymentRequest(enrolmentId, studentId, claim("DUPLICATE-1"), client),
      submitPaymentRequest(enrolmentId, studentId, claim("duplicate-1"), client),
    ]);
    assert.equal(results.filter(({ status }) => status === "fulfilled").length, 1);
    assert.ok(results.some((result) => result.status === "rejected" && isError(409)(result.reason)));
    assert.equal(await client.paymentRequest.count({ where: { enrolmentId } }), 1);
  });

  it("manual staff recording cannot bypass pending or already confirmed references", async () => {
    const { enrolmentId, studentId } = await account();
    const request = await submitPaymentRequest(enrolmentId, studentId, claim("MANUAL-1"), client);
    const manual = { amount: "25.50", reference: "manual-1", paidAt: claim("x").paidAt };
    await assert.rejects(recordPayment(enrolmentId, manual, client), isError(409));
    await reviewPaymentRequest(request.id, { status: "REJECTED", reviewNote: "Corrected amount recorded by staff" }, client);
    const payment = await recordPayment(enrolmentId, manual, client);
    assert.equal(payment.paidAt.toISOString(), manual.paidAt.toISOString());
    await assert.rejects(submitPaymentRequest(enrolmentId, studentId, claim("MANUAL-1"), client), isError(409));
    assert.equal((await balance(enrolmentId)).outstanding.toFixed(2), "474.50");
  });

  it("database constraints prevent an approved request without a confirmed payment", async () => {
    const { enrolmentId, studentId } = await account();
    const request = await submitPaymentRequest(enrolmentId, studentId, claim("CONSTRAINT-1"), client);
    await assert.rejects(client.paymentRequest.update({ where: { id: request.id }, data: { status: "APPROVED", reviewedAt: new Date() } }));
    assert.equal((await client.paymentRequest.findUniqueOrThrow({ where: { id: request.id } })).status, "PENDING");
    assert.equal(await client.payment.count({ where: { enrolmentId } }), 0);
  });
});
