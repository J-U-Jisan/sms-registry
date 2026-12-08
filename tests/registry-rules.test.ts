import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Prisma } from "@/generated/prisma/client";
import { classificationFor } from "@/lib/assessments";
import { feeBalance } from "@/lib/registry";
import { gradeInput, identityInput, paymentInput } from "@/lib/validation";

describe("student identity", () => {
  it("normalises names and email addresses before duplicate checks", () => {
    const identity = identityInput.parse({
      fullName: "  Test Student  ", email: "  STUDENT@EXAMPLE.TEST  ", dateOfBirth: "2004-03-18",
    });
    assert.equal(identity.fullName, "Test Student");
    assert.equal(identity.email, "student@example.test");
  });

  it("rejects invalid calendar dates and future birth dates", () => {
    for (const dateOfBirth of ["2004-02-30", "2999-01-01"]) {
      assert.equal(identityInput.safeParse({
        fullName: "Test Student", email: "student@example.test", dateOfBirth,
      }).success, false);
    }
  });
});

describe("grading", () => {
  it("classifies scores at every grade boundary", () => {
    assert.deepEqual([0, 39, 40, 59, 60, 69, 70, 100].map(classificationFor), [
      "FAIL", "FAIL", "PASS", "PASS", "MERIT", "MERIT", "DISTINCTION", "DISTINCTION",
    ]);
  });

  it("allows zero and validates whole scores from 0 to 100", () => {
    const grade = { assessmentId: "assessment", studentId: "student" };
    assert.equal(gradeInput.parse({ ...grade, score: "0" }).score, 0);
    assert.equal(gradeInput.parse({ ...grade, score: "100" }).score, 100);
    for (const score of [-1, 101, 50.5, "", null]) {
      assert.equal(gradeInput.safeParse({ ...grade, score }).success, false);
    }
  });

  it("keeps visibility optional so creating a grade uses the database's withheld default", () => {
    const grade = { assessmentId: "assessment", studentId: "student", score: 70 };
    assert.equal(gradeInput.parse(grade).published, undefined);
    assert.equal(gradeInput.parse({ ...grade, published: false }).published, false);
    assert.equal(gradeInput.parse({ ...grade, published: true }).published, true);
  });
});

describe("fees and payments", () => {
  const dueDate = new Date("2026-06-01T00:00:00.000Z");
  const feeCharge = { amount: new Prisma.Decimal("145.80"), dueDate };
  const payment = (amount: string) => ({ amount: new Prisma.Decimal(amount) });

  it("calculates partial balances using decimal arithmetic", () => {
    const balance = feeBalance({ feeCharge, payments: [payment("25.35"), payment("0.10"), payment("0.20")] }, dueDate);
    assert.equal(balance.paid.toFixed(2), "25.65");
    assert.equal(balance.outstanding.toFixed(2), "120.15");
  });

  it("marks unpaid balances overdue only after the due date in UTC", () => {
    const data = { feeCharge, payments: [] };
    assert.equal(feeBalance(data, new Date("2026-06-01T23:59:59.999Z")).overdue, false);
    assert.equal(feeBalance(data, new Date("2026-06-02T00:00:00.000Z")).overdue, true);
  });

  it("keeps fully paid and overpaid accounts out of overdue totals", () => {
    const now = new Date("2026-06-03T00:00:00.000Z");
    assert.equal(feeBalance({ feeCharge, payments: [payment("145.80")] }, now).overdue, false);
    const balance = feeBalance({ feeCharge, payments: [payment("150.00")] }, now);
    assert.equal(balance.outstanding.toFixed(2), "0.00");
    assert.equal(balance.overpaid.toFixed(2), "4.20");
    assert.equal(balance.overdue, false);
  });

  it("treats an account without a charge as having no debt", () => {
    const balance = feeBalance({ feeCharge: null, payments: [] }, dueDate);
    assert.equal(balance.outstanding.toFixed(2), "0.00");
    assert.equal(balance.overdue, false);
  });

  it("accepts positive payments with at most two decimal places", () => {
    assert.equal(paymentInput.parse({ amount: "12.34", reference: "TEST" }).amount, "12.34");
    for (const amount of [0, -1, "0.00", "-1.00", "1.234", "", "Infinity"]) {
      assert.equal(paymentInput.safeParse({ amount, reference: "TEST" }).success, false);
    }
  });
});
