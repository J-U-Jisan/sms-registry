import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Prisma } from "@/generated/prisma/client";
import { listAssessmentRoster, listPaymentVerification, listStaffAssessments, listStaffMarksheet, listStudentAssessments, listStudentMarksheet } from "@/lib/list-queries";
import { assessmentRosterInput, feeAccountQuery, feeReviewQuery, feeSectionQueries, readListQuery, staffAssessmentsInput, staffMarksheetInput, studentAssessmentsInput, studentMarksheetInput } from "@/lib/list-validation";
import { paginationHref, queryHref } from "@/lib/pagination";

describe("list filter validation and navigation", () => {
  it("validates classifications, submission states and visibility values", () => {
    assert.equal(studentMarksheetInput.safeParse({ classification: "UNKNOWN" }).success, false);
    assert.equal(studentAssessmentsInput.safeParse({ submission: "APPROVED" }).success, false);
    assert.equal(staffMarksheetInput.safeParse({ state: "false" }).success, false);
    assert.equal(assessmentRosterInput.parse({ result: "ungraded" }).result, "ungraded");
    assert.equal(staffMarksheetInput.parse({ student: " Ada ", assessment: " Final " }).student, "Ada");
  });

  it("rejects invalid and reversed deadline ranges", () => {
    assert.equal(staffAssessmentsInput.safeParse({ deadlineFrom: "2026-02-30" }).success, false);
    assert.equal(staffAssessmentsInput.safeParse({ deadlineFrom: "2026-12-09", deadlineTo: "2026-12-08" }).success, false);
    assert.equal(staffAssessmentsInput.safeParse({ deadlineFrom: "2026-12-08", deadlineTo: "2026-12-08" }).success, true);
  });

  it("ignores empty form fields and reports malformed or duplicate query values", () => {
    const parsed = readListQuery(studentAssessmentsInput, { submission: "", pageSize: "25" });
    assert.deepEqual(parsed.values, { page: 1, pageSize: 25 });
    for (const page of ["0", "1.5", ["1", "2"]]) {
      const invalid = readListQuery(studentAssessmentsInput, { page });
      assert.ok(invalid.error);
      assert.equal(invalid.values.page, 1);
    }
  });

  it("keeps fee-section filters and page positions independent", () => {
    const parsed = feeSectionQueries({
      reviewPage: "3", reviewPageSize: "25", reviewStudent: " Ada ",
      accountsPage: "2", accountsPageSize: "50", accountStudent: "Bob", programme: "science", feeStatus: "settled",
    });
    const review = feeReviewQuery(parsed.review.values);
    const accounts = feeAccountQuery(parsed.accounts.values);
    const url = new URL(paginationHref("/staff/fees", { ...review, ...accounts }, 4, "reviewPage"), "http://localhost");
    assert.equal(url.searchParams.get("reviewPage"), "4");
    assert.equal(url.searchParams.get("accountsPage"), "2");
    assert.equal(url.searchParams.get("accountStudent"), "Bob");
    assert.equal(url.searchParams.get("reviewStudent"), "Ada");
    assert.equal(url.searchParams.has("page"), false);
    const clearedReview = new URL(queryHref("/staff/fees", accounts), "http://localhost");
    assert.equal(clearedReview.searchParams.has("reviewPage"), false);
    assert.equal(clearedReview.searchParams.get("feeStatus"), "settled");
  });

  it("keeps a valid fee section when the other section is invalid, and supports existing overdue links", () => {
    const parsed = feeSectionQueries({ reviewPage: "-2", accountsPage: "4", overdue: "1" });
    assert.ok(parsed.review.error);
    assert.equal(parsed.accounts.error, undefined);
    assert.equal(parsed.accounts.values.page, 4);
    assert.equal(parsed.accounts.values.status, "overdue");
  });
});

function database(total = 23, activeTerm = 3) {
  type Args = { where?: unknown; orderBy?: unknown; take?: number; skip?: number; include?: unknown };
  const calls: { count?: Args; rows?: Args; isolation?: string } = {};
  const records = Array.from({ length: total }, (_, i) => ({ id: `row-${i + 1}`, programmeId: "science", submissions: [] }));
  const delegate = {
    async count(args: Args) { calls.count = args; return total; },
    async findMany(args: Args) { calls.rows = args; return records.slice(args.skip ?? 0, (args.skip ?? 0) + (args.take ?? total)); },
  };
  const tx = {
    assessment: delegate, grade: delegate, student: delegate, paymentRequest: delegate,
    appConfig: { async findMany() { return [{ key: "currentAcademicYear", value: "2026/27" }, { key: "currentTerm", value: "3" }]; } },
    enrolment: { async findFirst() { return { status: "ENROLLED", academicYear: "2026/27", term: activeTerm, programmeId: "science" }; } },
  };
  const client = {
    async $transaction(action: (transaction: typeof tx) => Promise<unknown>, options: { isolationLevel: string }) {
      calls.isolation = options.isolationLevel;
      return action(tx);
    },
  } as unknown as NonNullable<Parameters<typeof listStudentAssessments>[2]>;
  return { client, calls };
}

describe("bounded list queries", () => {
  it("paginates every requested list with a consistent count and stable ordering", async () => {
    for (const read of [
      (client: ReturnType<typeof database>["client"]) => listStudentAssessments("student", { page: 3 }, client),
      (client: ReturnType<typeof database>["client"]) => listStudentMarksheet("student", true, { page: 3 }, client),
      (client: ReturnType<typeof database>["client"]) => listStaffAssessments({ page: 3 }, "UTC", client),
      (client: ReturnType<typeof database>["client"]) => listAssessmentRoster("assessment", "science", { page: 3 }, client),
      (client: ReturnType<typeof database>["client"]) => listStaffMarksheet({ page: 3 }, client),
      (client: ReturnType<typeof database>["client"]) => listPaymentVerification({ page: 3 }, client),
    ]) {
      const { client, calls } = database();
      const result = await read(client);
      assert.deepEqual(result.rows.map(({ id }) => id), ["row-21", "row-22", "row-23"]);
      assert.equal(result.pagination.total, 23);
      assert.equal(calls.rows?.take, 10);
      assert.equal(calls.rows?.skip, 20);
      assert.strictEqual(calls.count?.where, calls.rows?.where);
      assert.equal(calls.isolation, Prisma.TransactionIsolationLevel.RepeatableRead);
      assert.deepEqual((calls.rows?.orderBy as unknown[]).at(-1), { id: "asc" });
    }
  });

  it("keeps submission status scoped to the current student", async () => {
    const { client, calls } = database();
    await listStudentAssessments("own-student", { submission: "pending" }, client);
    assert.deepEqual((calls.rows?.where as Prisma.AssessmentWhereInput).submissions, {
      none: { studentId: "own-student", assessmentId: undefined },
    });
    await listStudentAssessments("own-student", { submission: "late" }, client);
    assert.deepEqual((calls.rows?.where as Prisma.AssessmentWhereInput).submissions, {
      some: { studentId: "own-student", assessmentId: undefined, isLate: true },
    });
  });

  it("preserves the current-term visibility rule and previously submitted assessment history", async () => {
    const { client, calls } = database(23, 1);
    await listStudentAssessments("own-student", {}, client);
    assert.deepEqual((calls.rows?.where as Prisma.AssessmentWhereInput).OR, [{ submissions: { some: { studentId: "own-student" } } }]);
  });

  it("forces published results and ownership in the student marksheet query", async () => {
    const { client, calls } = database();
    await listStudentMarksheet("own-student", true, { module: "Programming", classification: "MERIT" }, client);
    assert.deepEqual(calls.rows?.where, {
      studentId: "own-student", published: true, classification: "MERIT", assessment: { module: "Programming" },
    });
  });

  it("uses the assessment ID when filtering awaiting marks and submissions", async () => {
    const { client, calls } = database();
    await listAssessmentRoster("assessment-A", "science", { student: "Ada", submission: "on_time", result: "ungraded" }, client);
    const where = calls.rows?.where as Prisma.StudentWhereInput;
    assert.deepEqual(where.grades, { none: { assessmentId: "assessment-A" } });
    assert.deepEqual(where.submissions, { some: { studentId: undefined, assessmentId: "assessment-A", isLate: false } });
    assert.deepEqual(where.enrolments, { some: { programmeId: "science" } });
  });

  it("converts local deadline filters into UTC boundaries and keeps shared assessments selectable", async () => {
    const { client, calls } = database();
    await listStaffAssessments({ programme: "general", deadlineFrom: "2026-12-08", deadlineTo: "2026-12-08" }, "Asia/Dhaka", client);
    const where = calls.rows?.where as Prisma.AssessmentWhereInput;
    assert.equal(where.programmeId, null);
    assert.deepEqual(where.deadline, { gte: new Date("2026-12-07T18:00:00Z"), lt: new Date("2026-12-08T18:00:00Z") });
  });

  it("filters withheld results as false and restricts verification to pending requests", async () => {
    const { client, calls } = database();
    await listStaffMarksheet({ student: "Ada", assessment: "Exam", classification: "PASS", state: "withheld" }, client);
    assert.equal((calls.rows?.where as Prisma.GradeWhereInput).published, false);
    await listPaymentVerification({ student: "Ada" }, client);
    assert.deepEqual(calls.rows?.where, { status: "PENDING", enrolment: { student: { fullName: { contains: "Ada", mode: "insensitive" } } } });
  });
});
