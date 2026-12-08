import { requireStaffPage } from "@/lib/session";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { EnrolmentStatus } from "@/generated/prisma/enums";
import { ApiForm } from "@/components/api-form";
import { EnrolmentFields, IdentityFields } from "@/components/registry-fields";
import { Badge, EmptyState, Field, PageHeader, Panel, StatusBadge } from "@/components/ui";
import { currency, dateLabel, statusLabel, termLabel } from "@/lib/format";
import { LocalTime } from "@/components/local-time";
import { defaultPeriod, feeBalance, getPeriod, getProgrammes, getStudent } from "@/lib/registry";
import { getTimeZone } from "@/lib/request-timezone";

export const metadata = { title: "Student record" };

export default async function StudentRecordPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaffPage();
  const { id } = await params;
  const [student, programmes, configuredPeriod] = await Promise.all([getStudent(id), getProgrammes(), getPeriod()]);
  if (!student) notFound();
  const timeZone = await getTimeZone();
  const period = configuredPeriod ?? defaultPeriod(timeZone);
  const active = student.enrolments.some(({ status }) => status === "ENROLLED");

  return (
    <>
      <div>
        <Link href="/staff/students" className="back-link">Students</Link>
        <PageHeader title={student.fullName} description={student.studentId} />
      </div>
      <div className="columns">
        <Panel title="Student details">
          <div className="panel-body">
            <ApiForm method="PATCH" endpoint={`/api/students/${id}`} label="Save details" success="Student details saved.">
              <IdentityFields student={student} />
            </ApiForm>
          </div>
        </Panel>
        <Panel title="Re-enrol student" description="Create a new period and fee account for this student.">
          <div className="panel-body">
            {active ? <p className="notice">Complete, defer, or withdraw the active enrolment below to add a new period.</p> : (
              <ApiForm endpoint={`/api/students/${id}/enrolments`} label="Create enrolment" reset
                success="Enrolment and fee charge created." icon={<Plus size={16} />}>
                <EnrolmentFields programmes={programmes} year={period.academicYear} term={period.term} />
              </ApiForm>
            )}
          </div>
        </Panel>
      </div>
      <Panel title="Enrolment history" description={`${student.enrolments.length} ${student.enrolments.length === 1 ? "period" : "periods"} on record`}>
        {!student.enrolments.length && <EmptyState title="No enrolments on record" />}
        {student.enrolments.map((enrolment) => {
          const balance = feeBalance(enrolment, new Date(), timeZone);
          return (
            <article className="record-card" key={enrolment.id}>
              <div className="record-title">
                <div>
                  <h3>{enrolment.programme.name}</h3>
                  <p className="cell-subtitle">{enrolment.programme.code} · {enrolment.academicYear} · {termLabel(enrolment.term)}</p>
                </div>
                <StatusBadge status={enrolment.status} />
              </div>
              <dl className="detail-grid">
                <div><dt>Enrolled on</dt><dd><LocalTime value={enrolment.enrolledAt} format="date" /></dd></div>
                <div><dt>Outstanding</dt><dd>{currency(balance.outstanding.toString())} {balance.overdue && <Badge tone="red">Overdue</Badge>}</dd></div>
                <div><dt>Fee due</dt><dd>{enrolment.feeCharge ? dateLabel(enrolment.feeCharge.dueDate) : "—"}</dd></div>
              </dl>
              <div className="inline-actions">
                <Link href={`/staff/fees/${enrolment.id}`} className="text-link">Fee account </Link>
              </div>
              <details>
                <summary>Change status</summary>
                <ApiForm endpoint={`/api/enrolments/${enrolment.id}`} method="PATCH" label="Save status"
                  success="Enrolment status saved." className="mark-form">
                  <Field label="Enrolment status">
                    <select name="status" defaultValue={enrolment.status}>
                      {Object.values(EnrolmentStatus).map((status) => <option value={status} key={status}>{statusLabel(status)}</option>)}
                    </select>
                  </Field>
                </ApiForm>
              </details>
            </article>
          );
        })}
      </Panel>
    </>
  );
}
