import { requireStaffPage } from "@/lib/session";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { ApiForm } from "@/components/api-form";
import { FeeSummary, PaymentsTable } from "@/components/fee-views";
import { PaymentSubmissions } from "@/components/payment-requests";
import { Field, PageHeader, Panel } from "@/components/ui";
import { termLabel } from "@/lib/format";
import { feeBalance, getFeeAccount } from "@/lib/registry";
import { LocalDateTimeField } from "@/components/local-time";
import { getTimeZone } from "@/lib/request-timezone";

export const metadata = { title: "Fee account" };

export default async function FeeAccountPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaffPage();
  const { id } = await params;
  const account = await getFeeAccount(id);
  if (!account?.feeCharge) notFound();
  const timeZone = await getTimeZone();
  return (
    <>
      <div>
        <Link href="/staff/fees" className="back-link">Fees &amp; payments</Link>
        <PageHeader title={`Fee account · ${account.student.fullName}`}
          description={`${account.programme.code} · ${account.academicYear} · ${termLabel(account.term)}`}
          action={<Link href={`/staff/students/${account.studentId}`} className="button button-secondary">Student record</Link>} />
      </div>
      <div className="columns">
        <FeeSummary balance={feeBalance(account, new Date(), timeZone)} dueDate={account.feeCharge.dueDate} />
        <Panel title="Record verified payment" description="For payments you have already checked. Review matching student submissions below instead of recording them again.">
          <div className="panel-body">
            <ApiForm endpoint={`/api/enrolments/${id}/payments`} label="Record payment" success="Payment recorded." reset icon={<Plus size={16} />}>
              <div className="form-grid">
                <Field label="Amount (GBP)">
                  <input name="amount" type="number" min="0.01" max="9999999999.99" step="0.01" inputMode="decimal" required />
                </Field>
                <Field label="Reference">
                  <input name="reference" maxLength={120} required />
                </Field>
                <LocalDateTimeField label="Payment time" name="paidAt" help="Optional. Defaults to the current time." />
              </div>
            </ApiForm>
          </div>
        </Panel>
      </div>
      <PaymentSubmissions requests={account.paymentRequests} canReview />
      <PaymentsTable payments={account.payments} />
    </>
  );
}
