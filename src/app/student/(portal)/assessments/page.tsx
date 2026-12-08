import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Badge, EmptyState, PageHeader, Panel } from "@/components/ui";
import { FilterForm, PaginationControls, SelectFilter } from "@/components/list-controls";
import { LocalTime } from "@/components/local-time";
import { listStudentAssessments } from "@/lib/list-queries";
import { readListQuery, studentAssessmentsInput, submissionStatuses, type SearchParams } from "@/lib/list-validation";
import { portalStudent } from "@/lib/student-portal";

export const metadata = { title: "My assessments" };

export default async function StudentAssessmentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const student = await portalStudent();
  const { values, error } = readListQuery(studentAssessmentsInput, await searchParams);
  const { rows: assessments, pagination } = await listStudentAssessments(student.id, values);
  const query = { ...values, page: pagination.page };
  const now = new Date();
  return (
    <>
      <PageHeader title="My assessments" description="Check deadlines and submit your assessment files." />
      <Panel title="Assessments">
        <FilterForm pathname="/student/assessments" query={query} error={error}>
          <SelectFilter label="Submission status" name="submission" value={values.submission} options={submissionStatuses} />
        </FilterForm>
        {assessments.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Assessment</th><th scope="col">Deadline</th><th scope="col">Submission</th><th scope="col"><span className="sr-only">Open assessment</span></th></tr></thead>
              <tbody>{assessments.map((assessment) => {
                const submission = assessment.submissions[0];
                const href = `/student/assessments/${assessment.id}`;
                return (
                  <tr key={assessment.id}>
                    <td><Link href={href}><strong className="cell-title">{assessment.title}</strong>
                      <small className="cell-subtitle">{assessment.module}</small></Link></td>
                    <td className="nowrap"><LocalTime value={assessment.deadline} format="date" /><small className="cell-subtitle"><LocalTime value={assessment.deadline} format="time" /></small></td>
                    <td>{submission ? <Badge tone={submission.isLate ? "gold" : "green"}>{submission.isLate ? "Submitted late" : "Submitted"}</Badge>
                      : <Badge tone={assessment.deadline < now ? "gold" : "neutral"}>{assessment.deadline < now ? "Late submission available" : "Awaiting file"}</Badge>}</td>
                    <td className="align-right"><Link href={href} className="text-link" aria-label={`Open ${assessment.title}`}><ChevronRight size={17} /></Link></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        ) : <EmptyState title="No assessments to display" description="Adjust your filters. Available assessments appear here during a matching active enrolment." />}
        <PaginationControls pagination={pagination} pathname="/student/assessments" query={query} label="Student assessments" />
      </Panel>
    </>
  );
}
