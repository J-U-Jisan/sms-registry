import Link from "next/link";
import { BookOpenCheck, CalendarDays, ClipboardList, Wallet } from "lucide-react";
import { Prisma } from "@/generated/prisma/client";
import { EmptyState, Metric, PageHeader, Panel, StatusBadge } from "@/components/ui";
import { getMarksheet, getStudentAssessments } from "@/lib/assessments";
import { currency, termLabel } from "@/lib/format";
import { LocalTime } from "@/components/local-time";
import { feeBalance, getPeriod, getStudent } from "@/lib/registry";
import { portalStudent } from "@/lib/student-portal";

export const metadata = { title: "Student overview" };

export default async function StudentOverview() {
  const student = await portalStudent();
  const [record, period, assessments, grades] = await Promise.all([
    getStudent(student.id), getPeriod(), getStudentAssessments(student.id), getMarksheet(student.id, true),
  ]);
  const enrolments = record?.enrolments ?? [];
  const outstanding = enrolments.reduce((total, enrolment) => total.plus(feeBalance(enrolment).outstanding), new Prisma.Decimal(0));
  const awaitingFile = assessments.filter(({ canSubmit, submissions }) => canSubmit && !submissions.length).length;

  return (
    <>
      <PageHeader title={`Welcome, ${student.fullName.split(" ")[0]}`} description={student.studentId} />
      {period && <section className="term-banner" aria-label="Current academic period">
        <div>
          <p className="banner-label"><CalendarDays size={15} aria-hidden="true" />Current academic period</p>
          <h2>Academic year {period.academicYear}</h2>
          <span className="banner-term">{termLabel(period.term)}</span>
        </div>
        <Link href="/student/assessments" className="button button-light">View my assessments</Link>
      </section>}

      <div className="metrics metrics-three">
        <Metric label="Outstanding fees" value={currency(outstanding.toString())} icon={<Wallet size={17} />} />
        <Metric label="Assessments awaiting a file" value={awaitingFile} tone="blue" icon={<ClipboardList size={17} />} />
        <Metric label="Published results" value={grades.length} tone="violet" icon={<BookOpenCheck size={17} />} />
      </div>

      <Panel title="My enrolments" action={<Link href="/student/fees" className="text-link">View my fees</Link>}>
        {enrolments.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Programme</th><th scope="col">Academic period</th><th scope="col">Enrolled on</th><th scope="col">Status</th></tr></thead>
              <tbody>{enrolments.map((enrolment) => (
                <tr key={enrolment.id}>
                  <td><strong className="cell-title">{enrolment.programme.name}</strong><small className="cell-subtitle">{enrolment.programme.code}</small></td>
                  <td><strong className="cell-title">{enrolment.academicYear}</strong><small className="cell-subtitle">{termLabel(enrolment.term)}</small></td>
                  <td><LocalTime value={enrolment.enrolledAt} format="date" /></td><td><StatusBadge status={enrolment.status} /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <EmptyState title="No enrolments on record" />}
      </Panel>
    </>
  );
}
