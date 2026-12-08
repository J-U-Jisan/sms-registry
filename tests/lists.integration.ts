import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getStudentAssessment } from "@/lib/assessments";
import { getStudentModules, listAssessmentRoster, listFeeAccounts, listPaymentVerification, listStaffAssessments, listStaffMarksheet, listStudentAssessments, listStudentMarksheet } from "@/lib/list-queries";
import { findPortalStudent } from "@/lib/student-entry";
import { createListFixture, removeListFixture } from "./helpers/list-fixture";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) throw new Error("Set TEST_DATABASE_URL to a migrated test database before running list integration tests.");
const client = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
let fixture: Awaited<ReturnType<typeof createListFixture>>;
const now = new Date("2026-12-08T18:00:00Z");

describe("paginated and filtered registry lists in PostgreSQL", { concurrency: false }, () => {
  before(async () => { fixture = await createListFixture(client); });
  after(async () => {
    try { if (fixture) await removeListFixture(client, fixture); }
    finally { await client.$disconnect(); }
  });

  it("paginates fee accounts while calculating decimal totals across all matches", async () => {
    const result = await listFeeAccounts({ student: fixture.prefix, pageSize: 5 }, "Asia/Dhaka", client, now);
    assert.equal(result.rows.length, 5);
    assert.equal(result.pagination.total, 23);
    assert.equal(result.totals.charged, "2300");
    const paid = fixture.accounts.reduce((sum, row) => sum + Number(row.amountPaid), 0);
    const outstanding = fixture.accounts.reduce((sum, row) => sum + Math.max(0, 100 - Number(row.amountPaid)), 0);
    assert.equal(Number(result.totals.paid), paid);
    assert.equal(Number(result.totals.outstanding), outstanding);
    assert.ok(Number(result.totals.outstanding) > result.rows.reduce((sum, row) => sum + Number(row.balance.outstanding), 0));
  });

  it("applies fee status before pagination and keeps page navigation disjoint", async () => {
    const first = await listFeeAccounts({ student: fixture.prefix, status: "overdue", pageSize: 5 }, "Asia/Dhaka", client, now);
    const last = await listFeeAccounts({ student: fixture.prefix, status: "overdue", pageSize: 5, page: 9999 }, "Asia/Dhaka", client, now);
    assert.equal(first.pagination.total, 9);
    assert.equal(last.pagination.page, 2);
    assert.equal(last.rows.length, 4);
    assert.ok(last.rows.every((row) => row.balance.overdue && !first.rows.some(({ id }) => id === row.id)));
    assert.equal(last.totals.outstanding, first.totals.outstanding);
  });

  it("keeps due, overdue and settled filters consistent with local calendar dates", async () => {
    const [due, settled, utcOverdue] = await Promise.all([
      listFeeAccounts({ student: fixture.prefix, status: "due" }, "Asia/Dhaka", client, now),
      listFeeAccounts({ student: fixture.prefix, status: "settled" }, "Asia/Dhaka", client, now),
      listFeeAccounts({ student: fixture.prefix, status: "overdue" }, "UTC", client, now),
    ]);
    assert.equal(due.pagination.total, 5);
    assert.equal(settled.pagination.total, 9);
    assert.equal(utcOverdue.pagination.total, 0);
    assert.equal(Number(settled.totals.outstanding), 0);
  });

  it("combines student name, programme and fee status and treats SQL text as search text", async () => {
    const result = await listFeeAccounts({ student: fixture.students[0].fullName.toLowerCase(), programme: fixture.programme.id, status: "overdue" }, "Asia/Dhaka", client, now);
    assert.equal(result.pagination.total, 1);
    assert.equal(result.rows[0].studentId, fixture.students[0].id);
    assert.equal(result.rows[0].balance.outstanding.toString(), "100");
    assert.equal((await listFeeAccounts({ student: "' OR TRUE --" }, "UTC", client, now)).pagination.total, 0);
  });

  it("paginates pending verification requests and excludes approved and rejected requests", async () => {
    const result = await listPaymentVerification({ student: fixture.prefix, page: 3, pageSize: 5 }, client);
    assert.equal(result.pagination.total, 13);
    assert.equal(result.rows.length, 3);
    assert.ok(result.rows.every(({ status }) => status === "PENDING"));
    const own = await listPaymentVerification({ student: fixture.students[0].fullName.toLowerCase() }, client);
    assert.equal(own.pagination.total, 1);
    assert.equal(own.rows[0].reference, "QUEUE-0");
  });

  it("filters assessment deadlines at exact local-day UTC boundaries", async () => {
    const result = await listStaffAssessments({ programme: fixture.programme.id, deadlineFrom: "2026-12-08", deadlineTo: "2026-12-08" }, "Asia/Dhaka", client);
    assert.deepEqual(new Set(result.rows.map(({ id }) => id)), new Set([fixture.assessments[1].id, fixture.assessments[2].id]));
    assert.equal(result.pagination.total, 2);
  });

  it("paginates programme assessments and supports the shared-programme filter", async () => {
    const result = await listStaffAssessments({ programme: fixture.programme.id, pageSize: 5, page: 3 }, "UTC", client);
    assert.equal(result.pagination.total, 12);
    assert.equal(result.rows.length, 2);
    const shared = await listStaffAssessments({ programme: "general", pageSize: 100 }, "UTC", client);
    assert.ok(shared.rows.some(({ id }) => id === fixture.assessments[13].id));
    assert.ok(shared.rows.every(({ programmeId }) => programmeId === null));
  });

  it("paginates only the student's published marks and combines module and classification filters", async () => {
    const student = fixture.students[0];
    const page = await listStudentMarksheet(student.id, true, { pageSize: 3, page: 3 }, client);
    assert.equal(page.pagination.total, 8);
    assert.equal(page.rows.length, 2);
    assert.ok(page.rows.every((row) => row.studentId === student.id && row.published));
    const filtered = await listStudentMarksheet(student.id, true, { module: fixture.assessments[0].module, classification: "FAIL" }, client);
    assert.equal(filtered.pagination.total, 1);
    assert.equal(filtered.rows[0].assessmentId, fixture.assessments[0].id);
    assert.equal((await getStudentModules(student.id, client)).length, 3);
  });

  it("scopes assessment submission filters to the current student", async () => {
    const studentId = fixture.students[0].id;
    const pending = await listStudentAssessments(studentId, { submission: "pending", pageSize: 100 }, client);
    assert.ok(pending.rows.some(({ id }) => id === fixture.assessments[2].id));
    assert.ok(pending.rows.every(({ submissions }) => submissions.length === 0));
    const late = await listStudentAssessments(studentId, { submission: "late" }, client);
    const onTime = await listStudentAssessments(studentId, { submission: "on_time" }, client);
    assert.deepEqual(late.rows.map(({ id }) => id), [fixture.assessments[1].id]);
    assert.deepEqual(onTime.rows.map(({ id }) => id), [fixture.assessments[0].id]);
  });

  it("opens an assessment beyond page one directly and enforces programme access", async () => {
    const studentId = fixture.students[0].id;
    const first = await listStudentAssessments(studentId, { pageSize: 1 }, client);
    assert.notEqual(first.rows[0].id, fixture.assessments[0].id);
    assert.equal((await getStudentAssessment(studentId, fixture.assessments[0].id, client))?.id, fixture.assessments[0].id);
    assert.equal(await getStudentAssessment(fixture.students[22].id, fixture.assessments[0].id, client), null);
  });

  it("retains submitted history when enrolment is no longer current", async () => {
    const studentId = fixture.students[0].id;
    await client.enrolment.update({ where: { id: fixture.accounts[0].id }, data: { status: "COMPLETED" } });
    try {
      const result = await listStudentAssessments(studentId, {}, client);
      assert.equal(result.pagination.total, 2);
      assert.ok(result.rows.every(({ canSubmit }) => !canSubmit));
      assert.equal(await getStudentAssessment(studentId, fixture.assessments[2].id, client), null);
    } finally {
      await client.enrolment.update({ where: { id: fixture.accounts[0].id }, data: { status: "ENROLLED" } });
    }
  });

  it("paginates the roster and combines student, submission and result filters", async () => {
    const assessmentId = fixture.assessments[0].id;
    const page = await listAssessmentRoster(assessmentId, fixture.programme.id, { page: 3 }, client);
    assert.equal(page.pagination.total, 22);
    assert.equal(page.rows.length, 2);
    const filtered = await listAssessmentRoster(assessmentId, fixture.programme.id, { student: fixture.students[1].fullName.toLowerCase(), submission: "late", result: "PASS" }, client);
    assert.equal(filtered.pagination.total, 1);
    assert.equal(filtered.rows[0].id, fixture.students[1].id);
    assert.equal((await listAssessmentRoster(assessmentId, fixture.programme.id, { result: "ungraded" }, client)).pagination.total, 1);
  });

  it("combines all staff marksheet filters, including withheld visibility", async () => {
    const result = await listStaffMarksheet({
      student: fixture.students[1].fullName.toLowerCase(), assessment: fixture.assessments[0].title.toLowerCase(), classification: "PASS", state: "withheld",
    }, client);
    assert.equal(result.pagination.total, 1);
    assert.equal(result.rows[0].studentId, fixture.students[1].id);
    assert.equal(result.rows[0].published, false);
  });

  it("resolves a valid public student ID in the database and rejects an unknown ID", async () => {
    assert.deepEqual(await findPortalStudent(` ${fixture.students[0].studentId.toLowerCase()} `, client), { id: fixture.students[0].id });
    await assert.rejects(findPortalStudent("SMS-0000-0000", client));
  });
});
