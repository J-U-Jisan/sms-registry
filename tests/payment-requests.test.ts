import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Prisma } from "@/generated/prisma/client";
import type { PaymentRequest } from "@/generated/prisma/client";
import { RegistryError } from "@/lib/errors";
import { recordPayment, reviewPaymentRequest, submitPaymentRequest } from "@/lib/payments";
import { feeBalance } from "@/lib/registry";
import { paymentRequestInput, paymentReviewInput } from "@/lib/validation";

const input = { amount: "125.50", reference: "BANK-123", method: "BANK_TRANSFER" as const, paidAt: "2026-01-02T12:00:00Z" };
const parsed = () => paymentRequestInput.parse(input);

describe("student payment input", () => {
  it("requires payment details and normalises references and notes", () => {
    const data = paymentRequestInput.parse({ ...input, reference: " BANK-123 ", note: " Bank deposit " });
    assert.equal(data.reference, "BANK-123");
    assert.equal(data.note, "Bank deposit");
    assert.equal(data.paidAt.toISOString(), input.paidAt.replace("Z", ".000Z"));
  });

  it("requires a payment date and a supported method", () => {
    assert.equal(paymentRequestInput.safeParse({ ...input, paidAt: undefined }).success, false);
    for (const method of [undefined, "UNKNOWN", "", null]) {
      assert.equal(paymentRequestInput.safeParse({ ...input, method }).success, false);
    }
  });

  it("rejects future payment dates, zero or negative amounts, and excessive precision", () => {
    assert.equal(paymentRequestInput.safeParse({ ...input, paidAt: "2999-01-01T00:00:00Z" }).success, false);
    for (const amount of ["0", "0.00", "-1.00", "1.234", "NaN", "Infinity"]) {
      assert.equal(paymentRequestInput.safeParse({ ...input, amount }).success, false);
    }
  });

  it("does not accept student-supplied approval, ownership, or ledger fields", () => {
    for (const extra of [{ status: "APPROVED" }, { studentId: "another-student" }, { enrolmentId: "another-account" }, { paymentId: "existing-payment" }, { reviewedAt: "2026-01-02T12:00:00Z" }]) {
      assert.equal(paymentRequestInput.safeParse({ ...input, ...extra }).success, false);
    }
  });

  it("requires a visible reason for rejection and limits review notes", () => {
    for (const reviewNote of [undefined, "", "   "]) {
      assert.equal(paymentReviewInput.safeParse({ status: "REJECTED", reviewNote }).success, false);
    }
    assert.deepEqual(paymentReviewInput.parse({ status: "REJECTED", reviewNote: " Reference not found " }), {
      status: "REJECTED", reviewNote: "Reference not found",
    });
    assert.equal(paymentReviewInput.safeParse({ status: "APPROVED" }).success, true);
    assert.equal(paymentReviewInput.safeParse({ status: "PENDING" }).success, false);
    assert.equal(paymentReviewInput.safeParse({ status: "REJECTED", reviewNote: "x".repeat(501) }).success, false);
  });
});

function accountFixture({ owner = "student", hasCharge = true, duplicate = false, missingRequest = false } = {}) {
  const now = new Date("2026-01-03T12:00:00Z");
  const request: PaymentRequest = {
    id: "request", enrolmentId: "account", ...parsed(), amount: new Prisma.Decimal(input.amount),
    note: null, status: "PENDING", reviewNote: null, reviewedAt: null, paymentId: null,
    createdAt: now, updatedAt: now,
  };
  const payments: Array<{ id: string; enrolmentId: string; reference: string; paidAt?: Date; amount: Prisma.Decimal }> = [];
  const calls = { locks: 0, createdRequests: 0, createdPayments: 0, updatedRequests: 0, lastReview: null as Record<string, unknown> | null };
  const tx = {
    async $queryRaw(parts: TemplateStringsArray) {
      if (parts.join("").includes('FROM "Enrolment"')) {
        calls.locks++;
        return owner ? [{ id: "account", studentId: owner }] : [];
      }
      return duplicate ? [{ id: "duplicate" }] : [];
    },
    feeCharge: { async findUnique() { return hasCharge ? { amount: new Prisma.Decimal("500.00") } : null; } },
    paymentRequest: {
      async create({ data }: { data: Record<string, unknown> }) {
        calls.createdRequests++;
        Object.assign(request, data);
        return { ...request };
      },
      async findUnique() { return missingRequest ? null : { enrolmentId: request.enrolmentId }; },
      async findUniqueOrThrow() { return { ...request }; },
      async update({ data }: { data: Record<string, unknown> }) {
        calls.updatedRequests++;
        calls.lastReview = data;
        Object.assign(request, data);
        return { ...request };
      },
    },
    payment: {
      async create({ data }: { data: { enrolmentId: string; amount: Prisma.Decimal | string; reference: string; paidAt?: Date } }) {
        calls.createdPayments++;
        const payment = { ...data, id: `payment-${calls.createdPayments}`, amount: new Prisma.Decimal(data.amount) };
        payments.push(payment);
        return payment;
      },
    },
  };
  const client = { $transaction: async (action: (transaction: typeof tx) => Promise<unknown>) => action(tx) } as unknown as NonNullable<Parameters<typeof submitPaymentRequest>[3]>;
  const balance = () => feeBalance({
    feeCharge: { amount: new Prisma.Decimal("500.00"), dueDate: new Date("2026-01-01T00:00:00Z") }, payments,
  }, now);
  return { client, calls, request, payments, balance };
}

const isError = (status: number) => (error: unknown) => error instanceof RegistryError && error.status === status;

describe("student payment submission and review", () => {
  it("creates a pending submission without changing the paid amount, debt, or overdue flag", async () => {
    const fixture = accountFixture();
    const result = await submitPaymentRequest("account", "student", parsed(), fixture.client);
    assert.equal(result.status, "PENDING");
    assert.equal(fixture.calls.createdPayments, 0);
    assert.equal(fixture.balance().paid.toFixed(2), "0.00");
    assert.equal(fixture.balance().outstanding.toFixed(2), "500.00");
    assert.equal(fixture.balance().overdue, true);
  });

  it("does not let students submit to another student's account", async () => {
    const fixture = accountFixture({ owner: "someone-else" });
    await assert.rejects(submitPaymentRequest("account", "student", parsed(), fixture.client), isError(404));
    assert.equal(fixture.calls.createdRequests, 0);
    assert.equal(fixture.calls.createdPayments, 0);
  });

  it("requires an existing fee account and charge", async () => {
    for (const config of [{ owner: "" }, { hasCharge: false }]) {
      const fixture = accountFixture(config);
      await assert.rejects(submitPaymentRequest("account", "student", parsed(), fixture.client), isError(404));
      assert.equal(fixture.calls.createdRequests, 0);
    }
  });

  it("rejects references already used by a payment or pending submission", async () => {
    const fixture = accountFixture({ duplicate: true });
    await assert.rejects(submitPaymentRequest("account", "student", parsed(), fixture.client), isError(409));
    assert.equal(fixture.calls.createdRequests, 0);
  });

  it("approval posts the submitted payment details exactly once and updates the balance", async () => {
    const fixture = accountFixture();
    const result = await reviewPaymentRequest("request", { status: "APPROVED" }, fixture.client);
    assert.equal(result.status, "APPROVED");
    assert.equal(result.paymentId, fixture.payments[0].id);
    assert.ok(result.reviewedAt instanceof Date);
    assert.equal(fixture.calls.createdPayments, 1);
    assert.equal(fixture.payments[0].reference, input.reference);
    assert.equal(fixture.payments[0].paidAt?.toISOString(), parsed().paidAt.toISOString());
    assert.equal(fixture.balance().paid.toFixed(2), "125.50");
    assert.equal(fixture.balance().outstanding.toFixed(2), "374.50");
    await assert.rejects(reviewPaymentRequest("request", { status: "APPROVED" }, fixture.client), isError(409));
    assert.equal(fixture.calls.createdPayments, 1);
  });

  it("rejection preserves the balance and records the reason visible to the student", async () => {
    const fixture = accountFixture();
    const result = await reviewPaymentRequest("request", { status: "REJECTED", reviewNote: "Transaction not found" }, fixture.client);
    assert.equal(result.status, "REJECTED");
    assert.equal(result.reviewNote, "Transaction not found");
    assert.ok(result.reviewedAt instanceof Date);
    assert.equal(result.paymentId, null);
    assert.equal(fixture.calls.createdPayments, 0);
    assert.equal(fixture.balance().outstanding.toFixed(2), "500.00");
    await assert.rejects(reviewPaymentRequest("request", { status: "APPROVED" }, fixture.client), isError(409));
  });

  it("does not post a payment when approval finds a duplicate reference", async () => {
    const fixture = accountFixture({ duplicate: true });
    await assert.rejects(reviewPaymentRequest("request", { status: "APPROVED" }, fixture.client), isError(409));
    assert.equal(fixture.request.status, "PENDING");
    assert.equal(fixture.calls.createdPayments, 0);
    assert.equal(fixture.calls.updatedRequests, 0);
  });

  it("returns not-found for a missing submission", async () => {
    const fixture = accountFixture({ missingRequest: true });
    await assert.rejects(reviewPaymentRequest("missing", { status: "APPROVED" }, fixture.client), isError(404));
    assert.equal(fixture.calls.createdPayments, 0);
  });

  it("blocks manual recording of a reference that is already awaiting review", async () => {
    const fixture = accountFixture({ duplicate: true });
    await assert.rejects(recordPayment("account", { amount: "125.50", reference: input.reference }, fixture.client), isError(409));
    assert.equal(fixture.calls.createdPayments, 0);
  });

  it("continues to allow staff to record a verified payment directly", async () => {
    const fixture = accountFixture();
    await recordPayment("account", { amount: "25.00", reference: "VERIFIED-1", paidAt: parsed().paidAt }, fixture.client);
    assert.equal(fixture.calls.createdRequests, 0);
    assert.equal(fixture.calls.createdPayments, 1);
    assert.equal(fixture.balance().paid.toFixed(2), "25.00");
    assert.equal(fixture.payments[0].paidAt?.toISOString(), parsed().paidAt.toISOString());
  });
});
