import { requireStaffPage } from "@/lib/session";
import Link from "next/link";
import { CalendarDays, CirclePoundSterling, ClipboardList, FileCheck2, Plus, UsersRound } from "lucide-react";
import { EmptyState, Metric, PageHeader, Panel, StudentName } from "@/components/ui";
import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { currency, dateLabel, termLabel } from "@/lib/format";
import { LocalTime } from "@/components/local-time";
import { getTimeZone } from "@/lib/request-timezone";
import { getFeeAccounts, getPeriod } from "@/lib/registry";

export default async function StaffOverview() {
  await requireStaffPage();
  const timeZone = await getTimeZone();
  const now = new Date();
  const dbClient = db();
  const [period, enrolled, students, overdue, open, published, upcoming, pendingPayments] = await Promise.all([
    getPeriod(),
    dbClient.enrolment.count({ where: { status: "ENROLLED" } }),
    dbClient.student.count(),
    getFeeAccounts({ overdueOnly: true, timeZone }),
    dbClient.assessment.count({ where: { deadline: { gte: now } } }),
    dbClient.grade.count({ where: { published: true } }),
    dbClient.assessment.findMany({
      where: { deadline: { gte: now } },
      orderBy: { deadline: "asc" },
      take: 4,
    }),
    dbClient.paymentRequest.count({ where: { status: "PENDING" } }),
  ]);
  const outstanding = overdue.reduce((sum, account) => sum.plus(account.balance.outstanding),
    new Prisma.Decimal(0));

  return (
    <>
      <PageHeader title="Registry overview"
        description="Manage enrolments, fees, assessments, and student results." />
      {pendingPayments > 0 && <p className="notice"><Link href="/staff/fees#payment-review" className="text-link">
        {pendingPayments} {pendingPayments === 1 ? "payment is" : "payments are"} awaiting staff verification
      </Link></p>}
      <section className="term-banner" aria-label="Current academic period">
        <div>
          <p className="banner-label"><CalendarDays size={15} aria-hidden="true" />Current academic period</p>
          <h2>{period ? `Academic year ${period.academicYear}` : "Choose the current period"}</h2>
          {period && <span className="banner-term">{termLabel(period.term)}</span>}
        </div>
        {period ? <Link href="/staff/students/new" className="button button-light"><Plus size={16} /> Enrol a student</Link>
          : <Link href="/staff/settings" className="button button-light">Set academic period</Link>}
      </section>

      <div className="metrics">
        <Metric label="Active enrolments" value={enrolled} caption={`${students} student records`} icon={<UsersRound size={18} />} />
        <Metric label="Overdue fees" value={currency(outstanding.toString())} tone="red"
          caption={`${overdue.length} ${overdue.length === 1 ? "account" : "accounts"} past due`} icon={<CirclePoundSterling size={18} />} />
        <Metric label="Open assessments" value={open} tone="blue" icon={<ClipboardList size={18} />} />
        <Metric label="Published results" value={published} tone="violet" icon={<FileCheck2 size={18} />} />
      </div>

      <div className="columns overview-columns">
        <Panel title="Overdue fee accounts" action={<Link href="/staff/fees?overdue=1" className="text-link">View all</Link>}>
          {overdue.length ? (
            <div className="table-wrap">
              <table>
                <thead><tr><th scope="col">Student</th><th scope="col">Due date</th><th scope="col" className="align-right">Outstanding</th></tr></thead>
                <tbody>{overdue.slice(0, 5).map((account) => (
                  <tr key={account.id}>
                    <td><Link href={`/staff/fees/${account.id}`}>
                      <StudentName name={account.student.fullName} identifier={account.student.studentId} />
                    </Link></td>
                    <td className="nowrap">{account.feeCharge && dateLabel(account.feeCharge.dueDate)}</td>
                    <td className="align-right nowrap tabular negative"><strong>{currency(account.balance.outstanding.toString())}</strong></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <EmptyState title="No overdue accounts" description="Accounts with an unpaid balance past their due date appear here." />}
        </Panel>
        <Panel title="Upcoming deadlines" action={<Link href="/staff/assessments" className="text-link">View all</Link>}>
          {upcoming.length ? (
            <ul className="item-list">
              {upcoming.map((assessment) => (
                <li key={assessment.id}>
                  <Link className="list-row list-link" href={`/staff/assessments/${assessment.id}`}>
                    <span className="list-main">
                      <LocalTime value={assessment.deadline} format="tile" />
                      <span><strong className="cell-title">{assessment.title}</strong><small className="cell-subtitle">{assessment.module}</small></span>
                    </span>
                    <span className="muted nowrap text-xs"><LocalTime value={assessment.deadline} format="time" /></span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No upcoming deadlines" />}
        </Panel>
      </div>
    </>
  );
}
