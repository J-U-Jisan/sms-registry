import Link from "next/link";
import { ChevronRight, CirclePoundSterling, Receipt, Wallet } from "lucide-react";
import { Prisma } from "@/generated/prisma/client";
import { Badge, EmptyState, Metric, Panel, StudentName } from "@/components/ui";
import { currency, dateLabel, termLabel } from "@/lib/format";
import type { feeBalance, getFeeAccounts } from "@/lib/registry";
import { LocalTime } from "@/components/local-time";

type FeeAccountRow = Awaited<ReturnType<typeof getFeeAccounts>>[number];

export function TotalFees({ accounts = [], totals }: { accounts?: FeeAccountRow[]; totals?: { charged: string; paid: string; outstanding: string } }) {
  const sum = (field: "charged" | "paid" | "outstanding") =>
    totals?.[field] ?? accounts.reduce((total, account) => total.plus(account.balance[field]), new Prisma.Decimal(0)).toString();

  return (
    <div className="metrics metrics-three">
      <Metric label="Total charged" value={currency(sum("charged"))} icon={<Receipt size={17} />} />
      <Metric label="Total received" value={currency(sum("paid"))} tone="blue" icon={<Wallet size={17} />} />
      <Metric label="Total outstanding" value={currency(sum("outstanding"))} tone="gold" icon={<CirclePoundSterling size={17} />} />
    </div>
  );
}

export function FeeAccountsTable({ accounts, view }: {
  accounts: FeeAccountRow[];
  view: "staff" | "student";
}) {
  if (!accounts.length) return <EmptyState title="No fee accounts in this view" />;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr>
          {view === "staff" && <th scope="col">Student</th>}
          <th scope="col">Programme and period</th><th scope="col">Due date</th><th scope="col">Status</th>
          <th scope="col" className="align-right">Outstanding</th><th scope="col"><span className="sr-only">Open account</span></th>
        </tr></thead>
        <tbody>{accounts.map((account) => {
          const href = `/${view}/fees/${account.id}`;
          const settled = account.balance.outstanding.isZero();
          return (
            <tr key={account.id}>
              {view === "staff" && <td><Link href={href}><StudentName name={account.student.fullName} identifier={account.student.studentId} /></Link></td>}
              <td><Link href={href}><strong className="cell-title">{account.programme.code}</strong>
                <small className="cell-subtitle">{account.academicYear} · {termLabel(account.term)}</small></Link></td>
              <td className="nowrap">{account.feeCharge ? dateLabel(account.feeCharge.dueDate) : "—"}</td>
              <td>{account.balance.overdue ? <Badge tone="red">Overdue</Badge> : settled ? <Badge tone="green">Settled</Badge> : <Badge tone="gold">Due</Badge>}</td>
              <td className="align-right nowrap tabular"><strong>{currency(account.balance.outstanding.toString())}</strong></td>
              <td className="align-right"><Link href={href} className="text-link" aria-label={`View ${account.programme.code} ${account.academicYear} fee account for ${account.student.fullName}`}><ChevronRight size={17} /></Link></td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

export function FeeSummary({ balance, dueDate }: {
  balance: ReturnType<typeof feeBalance>;
  dueDate: Date;
}) {
  return (
    <Panel title="Fee statement" action={balance.overdue ? <Badge tone="red">Overdue</Badge> : undefined}>
      <div className="panel-body">
        <dl className="detail-grid">
          <div><dt>Charged</dt><dd>{currency(balance.charged.toString())}</dd></div>
          <div><dt>Confirmed paid</dt><dd>{currency(balance.paid.toString())}</dd></div>
          <div><dt>Outstanding</dt><dd>{currency(balance.outstanding.toString())}</dd></div>
          <div><dt>Due date</dt><dd>{dateLabel(dueDate)}</dd></div>
          {balance.overpaid.gt(0) && <div><dt>Overpayment</dt><dd>{currency(balance.overpaid.toString())}</dd></div>}
        </dl>
      </div>
    </Panel>
  );
}

export function PaymentsTable({ payments }: {
  payments: { id: string; reference: string; paidAt: Date; amount: { toString: () => string } }[];
}) {
  return (
    <Panel title="Confirmed payment history">
      {payments.length ? (
        <div className="table-wrap">
          <table>
            <thead><tr><th scope="col">Reference</th><th scope="col">Payment date</th><th scope="col" className="align-right">Amount</th></tr></thead>
            <tbody>{payments.map((payment) => (
              <tr key={payment.id}>
                <td><strong>{payment.reference}</strong></td>
                <td><LocalTime value={payment.paidAt} /></td>
                <td className="align-right tabular">{currency(payment.amount.toString())}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <EmptyState title="No payments recorded" />}
    </Panel>
  );
}
