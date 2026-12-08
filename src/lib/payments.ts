import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { RegistryError } from "@/lib/errors";
import { paymentReviewInput, type PaymentRequestInput, type PaymentReviewInput } from "@/lib/validation";
import type { paymentInput } from "@/lib/validation";
import type { z } from "zod";

type Client = Pick<ReturnType<typeof db>, "$transaction">;
type Transaction = Prisma.TransactionClient;

async function lockFeeAccount(tx: Transaction, enrolmentId: string, studentId?: string) {
  const [enrolment] = await tx.$queryRaw<Array<{ id: string; studentId: string }>>`
    SELECT id, "studentId" FROM "Enrolment" WHERE id = ${enrolmentId} FOR UPDATE
  `;
  if (!enrolment || (studentId !== undefined && enrolment.studentId !== studentId)) {
    throw new RegistryError(404, "Fee account not found.");
  }
  if (!(await tx.feeCharge.findUnique({ where: { enrolmentId } }))) {
    throw new RegistryError(404, "Fee account not found.");
  }
}

async function assertReferenceAvailable(tx: Transaction, enrolmentId: string, reference: string, exceptRequestId: string | null = null) {
  const duplicate = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "Payment"
    WHERE "enrolmentId" = ${enrolmentId} AND lower(btrim(reference)) = lower(btrim(${reference}))
    UNION ALL
    SELECT id FROM "PaymentRequest"
    WHERE "enrolmentId" = ${enrolmentId} AND lower(btrim(reference)) = lower(btrim(${reference}))
      AND status IN ('PENDING', 'APPROVED')
      AND (${exceptRequestId}::text IS NULL OR id <> ${exceptRequestId})
    LIMIT 1
  `;
  if (duplicate.length) {
    throw new RegistryError(409, "This reference already has a payment or pending submission on this fee account. Check the payment history or review the existing submission.");
  }
}

export function submitPaymentRequest(
  enrolmentId: string, studentId: string, input: PaymentRequestInput, client: Client = db(),
) {
  const data = input;
  return client.$transaction(async (tx) => {
    await lockFeeAccount(tx, enrolmentId, studentId);
    await assertReferenceAvailable(tx, enrolmentId, data.reference);
    return tx.paymentRequest.create({ data: { ...data, enrolmentId, status: "PENDING" } });
  });
}

export function reviewPaymentRequest(id: string, input: PaymentReviewInput, client: Client = db()) {
  const review = paymentReviewInput.parse(input);
  return client.$transaction(async (tx) => {
    const initial = await tx.paymentRequest.findUnique({ where: { id }, select: { enrolmentId: true } });
    if (!initial) throw new RegistryError(404, "Payment submission not found.");
    await lockFeeAccount(tx, initial.enrolmentId);
    // Re-read after taking the account lock: another reviewer may have decided meanwhile.
    const request = await tx.paymentRequest.findUniqueOrThrow({ where: { id } });
    if (request.status !== "PENDING") {
      throw new RegistryError(409, "This payment submission has already been reviewed.");
    }

    let paymentId: string | null = null;
    if (review.status === "APPROVED") {
      await assertReferenceAvailable(tx, request.enrolmentId, request.reference, request.id);
      const payment = await tx.payment.create({
        data: { enrolmentId: request.enrolmentId, amount: request.amount, reference: request.reference, paidAt: request.paidAt },
      });
      paymentId = payment.id;
    }
    return tx.paymentRequest.update({
      where: { id },
      data: { status: review.status, reviewNote: review.reviewNote || null, reviewedAt: new Date(), paymentId },
    });
  });
}

export function recordPayment(enrolmentId: string, input: z.output<typeof paymentInput>, client: Client = db()) {
  const data = input;
  return client.$transaction(async (tx) => {
    await lockFeeAccount(tx, enrolmentId);
    await assertReferenceAvailable(tx, enrolmentId, data.reference);
    return tx.payment.create({ data: { enrolmentId, ...data } });
  });
}

export function getPendingPaymentRequests() {
  return db().paymentRequest.findMany({
    where: { status: "PENDING" },
    include: { enrolment: { include: { student: true, programme: true } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}
