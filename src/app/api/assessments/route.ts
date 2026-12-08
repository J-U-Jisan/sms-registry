import { createAssessment, getAssessments, getStudentAssessments } from "@/lib/assessments";
import { handle, json, jsonInput } from "@/lib/http";
import { readSession, requireStaff, requireStudent } from "@/lib/session";
import { assessmentInput } from "@/lib/validation";

export function GET() {
  return handle(async () => {
    const session = await readSession();
    if (session.role === "staff") return json(await getAssessments());
    return json(await getStudentAssessments(await requireStudent()));
  });
}

export function POST(request: Request) {
  return handle(async () => {
    await requireStaff();
    return json(await createAssessment(await jsonInput(request, assessmentInput)), 201);
  });
}
