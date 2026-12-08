import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Prisma } from "@/generated/prisma/client";
import { calendarToday, dateTimeFormValue, deadlineRange, localDateInput, localDateTimeInput, localDateTimeToUtc, localDayStart, validTimeZone } from "@/lib/dates";
import { dateInput, dateLabel } from "@/lib/format";
import { feeBalance } from "@/lib/registry";
import { assessmentInput, paymentRequestInput } from "@/lib/validation";

describe("local timestamps and UTC storage", () => {
  it("round-trips a Dhaka input to UTC without applying the offset twice", () => {
    const value = "2026-12-08T00:30";
    const utc = localDateTimeToUtc(value, "Asia/Dhaka");
    assert.equal(utc, "2026-12-07T18:30:00.000Z");
    assert.equal(localDateTimeInput(new Date(utc), "Asia/Dhaka"), value);
    assert.equal(localDateTimeInput(new Date(utc), "America/Los_Angeles"), "2026-12-07T10:30");
  });

  it("handles negative, half-hour, and quarter-hour offsets across date boundaries", () => {
    for (const [zone, expected] of [
      ["America/Los_Angeles", "2026-12-08T08:30:00.000Z"],
      ["Asia/Kolkata", "2026-12-07T19:00:00.000Z"],
      ["Asia/Kathmandu", "2026-12-07T18:45:00.000Z"],
      ["Pacific/Kiritimati", "2026-12-07T10:30:00.000Z"],
    ]) assert.equal(localDateTimeToUtc("2026-12-08T00:30", zone), expected);
  });

  it("uses the correct seasonal offset", () => {
    assert.equal(localDateTimeToUtc("2026-01-01T12:00", "America/New_York"), "2026-01-01T17:00:00.000Z");
    assert.equal(localDateTimeToUtc("2026-07-01T12:00", "America/New_York"), "2026-07-01T16:00:00.000Z");
  });

  it("rejects nonexistent spring times and chooses the earlier repeated autumn time", () => {
    assert.throws(() => localDateTimeToUtc("2026-03-08T02:30", "America/New_York"), /clocks change/);
    assert.equal(localDateTimeToUtc("2026-11-01T01:30", "America/New_York"), "2026-11-01T05:30:00.000Z");
  });

  it("preserves an unchanged edit's seconds, milliseconds and later repeated-hour occurrence", () => {
    const original = "2026-11-01T06:30:42.123Z";
    assert.equal(dateTimeFormValue("2026-11-01T01:30", "America/New_York", original), original);
    assert.equal(dateTimeFormValue("2026-11-01T03:30", "America/New_York", original), "2026-11-01T08:30:00.000Z");
  });

  it("rejects invalid dates, times and timezone values", () => {
    for (const value of ["", "2026-02-30T12:00", "2026-12-08T24:00", "2026-12-08T12:60", "2026-12-08T12:00Z"]) {
      assert.throws(() => localDateTimeToUtc(value, "Asia/Dhaka"));
    }
    for (const zone of [undefined, "", "Unknown/Place", "x".repeat(200), {}]) assert.equal(validTimeZone(zone), null);
    assert.equal(validTimeZone("Asia/Dhaka"), "Asia/Dhaka");
  });

  it("accepts explicit offsets at API boundaries and stores the same instant", () => {
    const deadline = assessmentInput.parse({ title: "Test", module: "Test", deadline: "2026-12-08T00:30:00+06:00" }).deadline;
    assert.equal(deadline.toISOString(), "2026-12-07T18:30:00.000Z");
    const payment = paymentRequestInput.parse({ amount: "5", method: "CASH", reference: "TEST", paidAt: "2026-01-02T00:30:00+06:00" });
    assert.equal(payment.paidAt.toISOString(), "2026-01-01T18:30:00.000Z");
    assert.equal(assessmentInput.safeParse({ title: "Test", module: "Test", deadline: "2026-12-08T00:30:00" }).success, false);
  });
});

describe("local calendar day boundaries", () => {
  it("includes a whole local deadline date using an exclusive next-day boundary", () => {
    const range = deadlineRange("2026-12-08", "2026-12-08", "Asia/Dhaka");
    assert.equal(range.gte?.toISOString(), "2026-12-07T18:00:00.000Z");
    assert.equal(range.lt?.toISOString(), "2026-12-08T18:00:00.000Z");
  });

  it("covers 23-hour and 25-hour days when clocks change", () => {
    for (const [date, hours] of [["2026-03-08", 23], ["2026-11-01", 25]] as const) {
      const range = deadlineRange(date, date, "America/New_York");
      assert.equal((range.lt!.getTime() - range.gte!.getTime()) / 3_600_000, hours);
    }
  });

  it("handles skipped midnights, open ranges, and invalid calendar dates", () => {
    assert.equal(localDayStart("2026-09-06", "America/Santiago").toISOString(), "2026-09-06T04:00:00.000Z");
    assert.deepEqual(deadlineRange(undefined, undefined, "Asia/Dhaka"), {});
    assert.equal(deadlineRange("2026-12-08", undefined, "Asia/Dhaka").lt, undefined);
    assert.throws(() => localDayStart("2026-02-30", "UTC"));
  });

  it("keeps birth dates and due dates on their original calendar date", () => {
    const due = new Date("2026-12-08T00:00:00Z");
    assert.equal(dateInput(due), "2026-12-08");
    assert.equal(dateLabel(due), "8 Dec 2026");
    assert.equal(localDateInput(due, "America/Los_Angeles"), "2026-12-07");
  });

  it("changes overdue status at local midnight while retaining the due calendar date", () => {
    const account = { feeCharge: { amount: new Prisma.Decimal("100"), dueDate: new Date("2026-12-08") }, payments: [] };
    assert.equal(feeBalance(account, new Date("2026-12-08T17:59:59.999Z"), "Asia/Dhaka").overdue, false);
    assert.equal(feeBalance(account, new Date("2026-12-08T18:00:00Z"), "Asia/Dhaka").overdue, true);
    assert.equal(feeBalance(account, new Date("2026-12-08T18:00:00Z"), "America/Los_Angeles").overdue, false);
    assert.equal(calendarToday(new Date("2026-12-08T18:00:00Z"), "Asia/Dhaka").toISOString(), "2026-12-09T00:00:00.000Z");
  });
});
