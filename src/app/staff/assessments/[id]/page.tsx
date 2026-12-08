import { requireStaffPage } from "@/lib/session";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Trash2 } from "lucide-react";
import { ApiForm } from "@/components/api-form";
import { AssessmentFields } from "@/components/registry-fields";
import { Badge, ClassificationBadge, EmptyState, Field, PageHeader, Panel, StudentName } from "@/components/ui";
import { getAssessmentSummary } from "@/lib/assessments";
import { FilterForm, PaginationControls, SelectFilter, classificationOptions } from "@/components/list-controls";
import { LocalTime } from "@/components/local-time";
import { listAssessmentRoster } from "@/lib/list-queries";
import { assessmentRosterInput, readListQuery, submissionStatuses, type SearchParams } from "@/lib/list-validation";
import { getProgrammes } from "@/lib/registry";

export const metadata = { title: "Assessment record" };

export default async function AssessmentRecordPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<SearchParams>;
}) {
  await requireStaffPage();
  const { id } = await params;
  const assessment = await getAssessmentSummary(id);
  if (!assessment) notFound();
  const { values, error } = readListQuery(assessmentRosterInput, await searchParams);
  const [programmes, { rows: roster, pagination }] = await Promise.all([
    getProgrammes(), listAssessmentRoster(id, assessment.programmeId, values),
  ]);
  const hasHistory = Boolean(assessment._count.submissions || assessment._count.grades);
  const query = { ...values, page: pagination.page };
  const pathname = `/staff/assessments/${id}`;

  return (
    <>
      <div>
        <Link className="back-link" href="/staff/assessments">Assessments</Link>
        <PageHeader title={assessment.title} description={`${assessment.module} · ${assessment.programme?.name ?? "All programmes"}`} />
      </div>
      <Panel title="Assessment details" description={<>Due <LocalTime value={assessment.deadline} /></>}>
        <div className="panel-body">
          <details>
            <summary>Edit assessment</summary>
            <ApiForm method="PATCH" endpoint={`/api/assessments/${id}`} label="Save assessment" success="Assessment updated.">
              <AssessmentFields programmes={programmes} assessment={assessment} />
            </ApiForm>
          </details>
          {!hasHistory && <ApiForm endpoint={`/api/assessments/${id}`} method="DELETE" label="Delete assessment"
            redirectTo="/staff/assessments" buttonClass="button button-danger button-small" icon={<Trash2 size={14} />}
            confirmMessage={`Delete “${assessment.title}”? This will permanently remove the assessment.`} />}
        </div>
      </Panel>
      <Panel title="Submissions and grades" description="Enter a score and choose when to release each result. Exam grades can be entered directly.">
        <FilterForm pathname={pathname} query={query} error={error}>
          <Field label="Student name" className="search-field"><input type="search" name="student" defaultValue={values.student} /></Field>
          <SelectFilter label="Submission status" name="submission" value={values.submission} options={submissionStatuses} />
          <SelectFilter label="Result" name="result" value={values.result} options={{ ungraded: "Awaiting mark", ...classificationOptions }} />
        </FilterForm>
        {roster.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Student</th><th scope="col">Submission</th><th scope="col">Result</th><th scope="col">Record mark</th></tr></thead>
              <tbody>{roster.map((student) => {
                const submission = student.submissions[0];
                const grade = student.grades[0];
                return (
                  <tr key={student.id}>
                    <td><Link href={`/staff/students/${student.id}`}>
                      <StudentName name={student.fullName} identifier={student.studentId} />
                    </Link></td>
                    <td>
                      {submission ? <>
                        <a className="text-link break-all" href={`/api/submissions/${submission.id}/file`}><Download size={13} />{submission.originalName}</a>
                        <small className="cell-subtitle"><LocalTime value={submission.submittedAt} /></small>
                        <div className="inline-actions mt-1">
                          <Badge tone={submission.isLate ? "gold" : "green"}>{submission.isLate ? "Late" : "On time"}</Badge>
                          <ApiForm endpoint={`/api/submissions/${submission.id}`} method="DELETE" label="Remove file"
                            buttonClass="button button-danger button-small" confirmMessage={`Remove the submission from ${student.fullName}?`} />
                        </div>
                      </> : <span className="muted">Awaiting file</span>}
                    </td>
                    <td>{grade ? <>
                      <div className="inline-actions"><strong className="tabular">{grade.score}/100</strong><ClassificationBadge classification={grade.classification} /></div>
                      <div className="mt-1"><Badge tone={grade.published ? "green" : "neutral"}>{grade.published ? "Published" : "Withheld"}</Badge></div>
                    </> : <span className="muted">Awaiting mark</span>}</td>
                    <td>
                      <ApiForm key={grade?.updatedAt.toISOString() ?? "new"} className="mark-form"
                        method="PUT" endpoint="/api/grades" label="Save"
                        buttonClass="button button-primary button-small" success="Mark saved." booleanFields={["published"]}>
                        <input type="hidden" name="assessmentId" value={id} />
                        <input type="hidden" name="studentId" value={student.id} />
                        <Field label="Score" className="score-field">
                          <input name="score" type="number" min="0" max="100" step="1" defaultValue={grade?.score} required />
                        </Field>
                        <Field label="Visibility">
                          <select name="published" defaultValue={String(grade?.published ?? false)}>
                            <option value="false">Withheld</option><option value="true">Published</option>
                          </select>
                        </Field>
                      </ApiForm>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        ) : <EmptyState title="No students in this assessment roster" />}
        <PaginationControls pagination={pagination} pathname={pathname} query={query} label="Assessment roster" />
      </Panel>
    </>
  );
}
