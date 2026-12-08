import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Upload } from "lucide-react";
import { ApiForm } from "@/components/api-form";
import { Badge, Field, PageHeader, Panel } from "@/components/ui";
import { getStudentAssessment } from "@/lib/assessments";
import { LocalTime } from "@/components/local-time";
import { portalStudent } from "@/lib/student-portal";

export const metadata = { title: "Assessment details" };

export default async function StudentAssessmentPage({ params }: { params: Promise<{ id: string }> }) {
  const student = await portalStudent();
  const { id } = await params;
  const assessment = await getStudentAssessment(student.id, id);
  if (!assessment) notFound();
  const submission = assessment.submissions[0];
  const pastDeadline = new Date() > assessment.deadline;
  const canUpload = assessment.canSubmit && (!submission || !pastDeadline);
  return (
    <>
      <div>
        <Link href="/student/assessments" className="back-link">My assessments</Link>
        <PageHeader title={assessment.title} description={assessment.module} />
      </div>
      <Panel title="Assessment submission" description={<>Due <LocalTime value={assessment.deadline} /></>} className="narrow-panel">
        <div className="panel-body">
          {submission && (
            <div className="notice">
              <div className="inline-actions">
                <a href={`/api/submissions/${submission.id}/file`} className="text-link break-all"><Download size={14} />{submission.originalName}</a>
                <Badge tone={submission.isLate ? "gold" : "green"}>{submission.isLate ? "Submitted late" : "Submitted on time"}</Badge>
              </div>
              <small>Received <LocalTime value={submission.submittedAt} /></small>
            </div>
          )}
          {canUpload ? (
            <ApiForm endpoint={`/api/assessments/${id}/submissions`} label={submission ? "Replace submission" : "Submit file"} multipart reset
              success="Submission received." icon={<Upload size={16} />}>
              <Field label={submission ? "Replacement file" : "Assessment file"}
                help={pastDeadline ? "PDF or DOCX, up to 10 MB. This submission will be marked late." : "PDF or DOCX, up to 10 MB. You can replace the file before the deadline."}>
                <input type="file" name="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required />
              </Field>
            </ApiForm>
          ) : (
            <p className="muted">{!assessment.canSubmit
              ? "A matching active enrolment in the current academic period is required to submit."
              : "The deadline has passed. The submitted file is on record."}</p>
          )}
        </div>
      </Panel>
    </>
  );
}
