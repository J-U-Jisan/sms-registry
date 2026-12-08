import { requireStaffPage } from "@/lib/session";
import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { Badge, EmptyState, Field, PageHeader, Panel } from "@/components/ui";
import { FilterForm, PaginationControls, SelectFilter } from "@/components/list-controls";
import { LocalTime } from "@/components/local-time";
import { listStaffAssessments } from "@/lib/list-queries";
import { readListQuery, staffAssessmentsInput, type SearchParams } from "@/lib/list-validation";
import { getProgrammes } from "@/lib/registry";
import { getTimeZone } from "@/lib/request-timezone";

export const metadata = { title: "Assessments" };

export default async function AssessmentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireStaffPage();
  const { values, error } = readListQuery(staffAssessmentsInput, await searchParams);
  const timeZone = await getTimeZone();
  const [{ rows: assessments, pagination }, programmes] = await Promise.all([
    listStaffAssessments(values, timeZone), getProgrammes(),
  ]);
  const query = { ...values, page: pagination.page };
  const now = new Date();
  return (
    <>
      <PageHeader title="Assessments" description="Set deadlines, review submissions, and enter marks."
        action={<Link href="/staff/assessments/new" className="button button-primary"><Plus size={16} /> New assessment</Link>} />
      <Panel title="Assessment register">
        <FilterForm pathname="/staff/assessments" query={query} error={error}>
          <SelectFilter label="Programme" name="programme" value={values.programme} allLabel="Any programme"
            options={{ general: "All programmes (shared)", ...Object.fromEntries(programmes.map((programme) => [programme.id, programme.code])) }} />
          <Field label="Deadline from"><input type="date" name="deadlineFrom" defaultValue={values.deadlineFrom} /></Field>
          <Field label="Deadline to"><input type="date" name="deadlineTo" defaultValue={values.deadlineTo} /></Field>
        </FilterForm>
        {assessments.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Assessment</th><th scope="col">Programme</th><th scope="col">Deadline</th>
                <th scope="col">Submissions</th><th scope="col">Grades</th><th scope="col"><span className="sr-only">Review assessment</span></th></tr></thead>
              <tbody>{assessments.map((assessment) => (
                <tr key={assessment.id}>
                  <td><Link href={`/staff/assessments/${assessment.id}`}><strong className="cell-title">{assessment.title}</strong>
                    <small className="cell-subtitle">{assessment.module}</small></Link></td>
                  <td>{assessment.programme?.code ?? "All programmes"}</td>
                  <td className="nowrap">
                    <span className="cell-title"><LocalTime value={assessment.deadline} format="date" /></span>
                    <small className="cell-subtitle"><LocalTime value={assessment.deadline} format="time" /></small>
                    {assessment.deadline < now && <Badge tone="gold">Past deadline</Badge>}
                  </td>
                  <td className="tabular">{assessment._count.submissions}</td>
                  <td className="tabular">{assessment._count.grades}</td>
                  <td className="align-right"><Link className="text-link" href={`/staff/assessments/${assessment.id}`} aria-label={`Review ${assessment.title}`}><ChevronRight size={17} /></Link></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <EmptyState title="No matching assessments" description="Adjust your filters or create an assessment." />}
        <PaginationControls pagination={pagination} pathname="/staff/assessments" query={query} label="Staff assessments" />
      </Panel>
    </>
  );
}
