import { FeeAccountsTable, TotalFees } from "@/components/fee-views";
import { PageHeader, Panel } from "@/components/ui";
import { getFeeAccounts } from "@/lib/registry";
import { portalStudent } from "@/lib/student-portal";
import { getTimeZone } from "@/lib/request-timezone";

export const metadata = { title: "My fees" };

export default async function StudentFeesPage() {
  const student = await portalStudent();
  const accounts = await getFeeAccounts({ studentId: student.id, timeZone: await getTimeZone() });
  return (
    <>
      <PageHeader title="My fees" description="Open a fee account to report a payment and track staff verification." />
      <TotalFees accounts={accounts} />
      <Panel title="My fee accounts" description="Select an account to view its statement, submit payment details, and see review decisions.">
        <FeeAccountsTable accounts={accounts} view="student" />
      </Panel>
    </>
  );
}
