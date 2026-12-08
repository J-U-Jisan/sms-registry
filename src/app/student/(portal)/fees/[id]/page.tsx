import Link from "next/link";
import { notFound } from "next/navigation";
import { FeeSummary, PaymentsTable } from "@/components/fee-views";
import { PaymentSubmissionForm, PaymentSubmissions } from "@/components/payment-requests";
import { PageHeader } from "@/components/ui";
import { termLabel } from "@/lib/format";
import { feeBalance, getFeeAccount } from "@/lib/registry";
import { portalStudent } from "@/lib/student-portal";
import { getTimeZone } from "@/lib/request-timezone";

export const metadata = { title: "My fee account" };

export default async function StudentFeeAccountPage({ params }: { params: Promise<{ id: string }> }) {
  const student = await portalStudent();
  const { id } = await params;
  const account = await getFeeAccount(id);
  if (!account?.feeCharge || account.studentId !== student.id) notFound();
  const timeZone = await getTimeZone();
  return (
    <>
      <div>
        <Link href="/student/fees" className="back-link">My fees</Link>
        <PageHeader title={account.programme.name} description={`${account.academicYear} · ${termLabel(account.term)}`} />
      </div>
      <div className="columns">
        <FeeSummary balance={feeBalance(account, new Date(), timeZone)} dueDate={account.feeCharge.dueDate} />
        <PaymentSubmissionForm enrolmentId={account.id} />
      </div>
      <PaymentSubmissions requests={account.paymentRequests} />
      <PaymentsTable payments={account.payments} />
    </>
  );
}
