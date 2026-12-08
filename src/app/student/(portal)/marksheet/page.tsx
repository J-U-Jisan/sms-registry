import { ClassificationBadge, EmptyState, PageHeader, Panel } from "@/components/ui";
import { FilterForm, PaginationControls, SelectFilter, classificationOptions } from "@/components/list-controls";
import { getStudentModules, listStudentMarksheet } from "@/lib/list-queries";
import { readListQuery, studentMarksheetInput, type SearchParams } from "@/lib/list-validation";
import { portalStudent } from "@/lib/student-portal";

export const metadata = { title: "My marksheet" };

export default async function StudentMarksheetPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const student = await portalStudent();
  const { values, error } = readListQuery(studentMarksheetInput, await searchParams);
  const [{ rows: grades, pagination }, modules] = await Promise.all([
    listStudentMarksheet(student.id, true, values), getStudentModules(student.id),
  ]);
  const query = { ...values, page: pagination.page };
  const moduleOptions = Object.fromEntries([...new Set([...modules, ...(values.module ? [values.module] : [])])].map((module) => [module, module]));
  return (
    <>
      <PageHeader title="My marksheet" description="Results released by registry staff." />
      <Panel title="Published results">
        <FilterForm pathname="/student/marksheet" query={query} error={error}>
          <SelectFilter label="Module" name="module" value={values.module} options={moduleOptions} allLabel="All modules" />
          <SelectFilter label="Classification" name="classification" value={values.classification} options={classificationOptions} />
        </FilterForm>
        {grades.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Assessment</th><th scope="col">Module</th><th scope="col">Score</th><th scope="col">Classification</th></tr></thead>
              <tbody>{grades.map((grade) => (
                <tr key={grade.id}>
                  <td><strong className="cell-title">{grade.assessment.title}</strong></td>
                  <td>{grade.assessment.module}</td>
                  <td className="tabular"><strong>{grade.score}/100</strong></td>
                  <td><ClassificationBadge classification={grade.classification} /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <EmptyState title="No matching published results" description="Adjust your filters, or check again after staff release your results." />}
        <PaginationControls pagination={pagination} pathname="/student/marksheet" query={query} label="Published results" />
      </Panel>
    </>
  );
}
