import { requireStaffPage } from "@/lib/session";
import Link from "next/link";
import { Badge, ClassificationBadge, EmptyState, Field, PageHeader, Panel, StudentName } from "@/components/ui";
import { FilterForm, PaginationControls, SelectFilter, classificationOptions } from "@/components/list-controls";
import { LocalTime } from "@/components/local-time";
import { listStaffMarksheet } from "@/lib/list-queries";
import { readListQuery, staffMarksheetInput, visibilityStatuses, type SearchParams } from "@/lib/list-validation";

export const metadata = { title: "Marksheet" };

export default async function MarksheetPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireStaffPage();
  const { values, error } = readListQuery(staffMarksheetInput, await searchParams);
  const { rows: grades, pagination } = await listStaffMarksheet(values);
  const query = { ...values, page: pagination.page };

  return (
    <>
      <PageHeader title="Marksheet" description="Review marks and publication status across assessments." />
      <Panel title="Recorded results">
        <FilterForm pathname="/staff/marksheet" query={query} error={error}>
          <Field label="Student name" className="search-field"><input type="search" name="student" defaultValue={values.student} /></Field>
          <Field label="Assessment name" className="search-field"><input type="search" name="assessment" defaultValue={values.assessment} /></Field>
          <SelectFilter label="Result" name="classification" value={values.classification} options={classificationOptions} />
          <SelectFilter label="Visibility" name="state" value={values.state} options={visibilityStatuses} />
        </FilterForm>
        {grades.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Student</th><th scope="col">Assessment</th><th scope="col">Score</th><th scope="col">Classification</th>
                <th scope="col">Visibility</th><th scope="col">Updated</th><th scope="col"><span className="sr-only">Edit mark</span></th></tr></thead>
              <tbody>{grades.map((grade) => (
                <tr key={grade.id}>
                  <td><Link href={`/staff/students/${grade.studentId}`}><StudentName name={grade.student.fullName} identifier={grade.student.studentId} /></Link></td>
                  <td><strong className="cell-title">{grade.assessment.title}</strong><small className="cell-subtitle">{grade.assessment.module}</small></td>
                  <td className="tabular"><strong>{grade.score}/100</strong></td>
                  <td><ClassificationBadge classification={grade.classification} /></td>
                  <td><Badge tone={grade.published ? "green" : "neutral"}>{grade.published ? "Published" : "Withheld"}</Badge></td>
                  <td className="nowrap"><LocalTime value={grade.updatedAt} /></td>
                  <td><Link href={`/staff/assessments/${grade.assessmentId}`} className="text-link nowrap">Edit mark</Link></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <EmptyState title="No recorded marks in this view" />}
        <PaginationControls pagination={pagination} pathname="/staff/marksheet" query={query} label="Staff marksheet" />
      </Panel>
    </>
  );
}
