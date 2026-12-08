import { requireStaffPage } from "@/lib/session";
import { FeeAccountsTable, TotalFees } from "@/components/fee-views";
import { PendingPaymentRequests } from "@/components/payment-requests";
import { Field, PageHeader, Panel } from "@/components/ui";
import { FilterForm, PaginationControls, SelectFilter } from "@/components/list-controls";
import { listFeeAccounts, listPaymentVerification } from "@/lib/list-queries";
import { feeAccountQuery, feeReviewQuery, feeSectionQueries, feeStatuses, type SearchParams } from "@/lib/list-validation";
import { getProgrammes } from "@/lib/registry";
import { getTimeZone } from "@/lib/request-timezone";

export const metadata = { title: "Fees & payments" };

export default async function FeesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireStaffPage();
  const sections = feeSectionQueries(await searchParams);
  const timeZone = await getTimeZone();
  const [accounts, pending, programmes] = await Promise.all([
    listFeeAccounts(sections.accounts.values, timeZone), listPaymentVerification(sections.review.values), getProgrammes(),
  ]);
  const reviewQuery = feeReviewQuery({ ...sections.review.values, page: pending.pagination.page });
  const accountQuery = feeAccountQuery({ ...sections.accounts.values, page: accounts.pagination.page });
  const query = { ...reviewQuery, ...accountQuery };
  const pathname = "/staff/fees";
  return (
    <>
      <PageHeader title="Fees & payments" description="Verify student payment submissions, record confirmed payments, and follow up on overdue balances." />
      <TotalFees totals={accounts.totals} />
      <PendingPaymentRequests requests={pending.rows} total={pending.pagination.total}
        controls={<FilterForm pathname={pathname} query={query} keep={accountQuery} error={sections.review.error} pageSizeKey="reviewPageSize">
          <Field label="Student name" className="search-field"><input type="search" name="reviewStudent" defaultValue={sections.review.values.student} /></Field>
        </FilterForm>}
        footer={<PaginationControls pagination={pending.pagination} pathname={pathname} query={query} label="Payment verification" pageKey="reviewPage" pageSizeKey="reviewPageSize" />} />
      <Panel title="Fee accounts" description="Totals above cover all accounts matching these filters.">
        <FilterForm pathname={pathname} query={query} keep={reviewQuery} error={sections.accounts.error} pageSizeKey="accountsPageSize">
          <Field label="Student name" className="search-field"><input type="search" name="accountStudent" defaultValue={sections.accounts.values.student} /></Field>
          <SelectFilter label="Programme" name="programme" value={sections.accounts.values.programme} allLabel="All programmes"
            options={Object.fromEntries(programmes.map((programme) => [programme.id, programme.code]))} />
          <SelectFilter label="Status" name="feeStatus" value={sections.accounts.values.status} options={feeStatuses} />
        </FilterForm>
        <FeeAccountsTable accounts={accounts.rows} view="staff" />
        <PaginationControls pagination={accounts.pagination} pathname={pathname} query={query} label="Fee accounts" pageKey="accountsPage" pageSizeKey="accountsPageSize" />
      </Panel>
    </>
  );
}
