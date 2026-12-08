import { submitAssessment } from "@/lib/assessments";
import { handle, json } from "@/lib/http";
import { requireStudent } from "@/lib/session";
import { readUpload } from "@/lib/storage";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const studentId = await requireStudent();
    const { id } = await params;
    const submission = await submitAssessment(id, studentId, await readUpload(request));
    return json({ id: submission.id, originalName: submission.originalName, isLate: submission.isLate,
      submittedAt: submission.submittedAt }, 201);
  });
}
