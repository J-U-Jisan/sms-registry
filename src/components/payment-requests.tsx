import Link from "next/link";
import type { ReactNode } from "react";
import type { PaymentRequest } from "@/generated/prisma/client";
import { ApiForm } from "@/components/api-form";
import { Badge, EmptyState, Field, Panel, StudentName } from "@/components/ui";
import { currency, termLabel } from "@/lib/format";
import { LocalDateTimeField, LocalTime } from "@/components/local-time";
import { paymentMethodLabels } from "@/lib/payment-methods";
import type { getPendingPaymentRequests } from "@/lib/payments";

export function PaymentSubmissionForm({ enrolmentId }: { enrolmentId: string }) {
  return (
    <Panel title="Submit payment details" description="Report a payment you have already made. Your balance changes after staff approve it.">
      <div className="panel-body">
        <ApiForm endpoint={`/api/enrolments/${enrolmentId}/payment-requests`} label="Submit for verification"
          success="Payment submitted. It is pending staff verification and has not changed your balance." reset>
          <div className="form-grid">
            <Field label="Amount paid (GBP)">
              <input name="amount" type="number" min="0.01" max="9999999999.99" step="0.01" inputMode="decimal" required />
            </Field>
            <Field label="Payment method">
              <select name="method" defaultValue="BANK_TRANSFER" required>
                {Object.entries(paymentMethodLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </Field>
            <Field label="Transaction reference" help="Use the bank transaction ID or receipt number so staff can verify the payment.">
              <input name="reference" maxLength={120} required />
            </Field>
            <LocalDateTimeField label="Payment date and time" name="paidAt" instant={new Date()} required />
            <Field label="Note for staff" help="Optional. Add any details that will help staff find the payment.">
              <input name="note" maxLength={1000} />
            </Field>
          </div>
        </ApiForm>
      </div>
    </Panel>
  );
}

export function PaymentSubmissions({ requests, canReview = false }: {
  requests: PaymentRequest[];
  canReview?: boolean;
}) {
  return (
    <Panel title="Payment submissions" description={canReview
      ? "Check the transaction before approving it. Rejected submissions must include a reason for the student."
      : "Track staff decisions here. Pending or rejected submissions do not reduce your balance."}>
      {requests.length ? requests.map((request) => (
        <article key={request.id} id={`payment-request-${request.id}`} className="record-card">
          <div className="record-title">
            <h3>{currency(request.amount.toString())} · {request.reference}</h3>
            <Badge tone={request.status === "APPROVED" ? "green" : request.status === "REJECTED" ? "red" : "gold"}>
              {request.status === "PENDING" ? "Pending verification" : request.status === "APPROVED" ? "Approved" : "Rejected"}
            </Badge>
          </div>
          <dl className="detail-grid">
            <div><dt>Method</dt><dd>{paymentMethodLabels[request.method]}</dd></div>
            <div><dt>Payment time</dt><dd><LocalTime value={request.paidAt} /></dd></div>
            <div><dt>Submitted</dt><dd><LocalTime value={request.createdAt} /></dd></div>
            {request.reviewedAt && <div><dt>Reviewed</dt><dd><LocalTime value={request.reviewedAt} /></dd></div>}
          </dl>
          {request.note && <p><strong>Student note:</strong> {request.note}</p>}
          {request.reviewNote && <p className="notice"><strong>Staff response:</strong> {request.reviewNote}</p>}
          {canReview && request.status === "PENDING" && (
            <div className="payment-review-actions">
              <ApiForm endpoint={`/api/payment-requests/${request.id}/review`} method="PATCH" label="Approve payment"
                success="Payment approved and applied to the fee account.">
                <input type="hidden" name="status" value="APPROVED" />
              </ApiForm>
              <details>
                <summary>Reject payment</summary>
                <ApiForm endpoint={`/api/payment-requests/${request.id}/review`} method="PATCH" label="Reject payment"
                  buttonClass="button button-secondary" success="Payment rejected. The student can see your reason.">
                  <input type="hidden" name="status" value="REJECTED" />
                  <Field label="Reason for rejection">
                    <input name="reviewNote" maxLength={500} required />
                  </Field>
                </ApiForm>
              </details>
            </div>
          )}
        </article>
      )) : <EmptyState title="No payment submissions" description="Student-reported payments and their review status appear here." />}
    </Panel>
  );
}

export function PendingPaymentRequests({ requests, total = requests.length, controls, footer }: {
  requests: Awaited<ReturnType<typeof getPendingPaymentRequests>>;
  total?: number; controls?: ReactNode; footer?: ReactNode;
}) {
  return (
    <section id="payment-review">
      <Panel title="Payments awaiting verification" description="Student submissions appear here until staff approve or reject them."
        action={<Badge tone="gold">{total} pending</Badge>}>
        {controls}
        {requests.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Student</th><th scope="col">Reference and period</th><th scope="col">Method</th>
                <th scope="col" className="align-right">Amount</th><th scope="col">Review</th></tr></thead>
              <tbody>{requests.map((request) => (
                <tr key={request.id}>
                  <td><StudentName name={request.enrolment.student.fullName} identifier={request.enrolment.student.studentId} /></td>
                  <td><strong>{request.reference}</strong><small className="cell-subtitle">
                    {request.enrolment.programme.code} · {request.enrolment.academicYear} · {termLabel(request.enrolment.term)}
                  </small></td>
                  <td>{paymentMethodLabels[request.method]}</td>
                  <td className="align-right nowrap tabular">{currency(request.amount.toString())}</td>
                  <td><Link href={`/staff/fees/${request.enrolmentId}#payment-request-${request.id}`} className="text-link">Review payment</Link></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <EmptyState title="No payments awaiting verification" />}
        {footer}
      </Panel>
    </section>
  );
}
