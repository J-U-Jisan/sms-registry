import { deleteAssessment, getAssessment, getStudentAssessment, updateAssessment } from "@/lib/assessments";
import { RegistryError } from "@/lib/errors";
import { handle, json, jsonInput } from "@/lib/http";
import { readSession, requireStaff, requireStudent } from "@/lib/session";
import { assessmentInput } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export function GET(_request: Request, { params }: Context) {
  return handle(async () => {
    const { id } = await params;
    const session = await readSession();
    const assessment = session.role === "staff"
      ? await getAssessment(id)
      : await getStudentAssessment(await requireStudent(), id);
    if (!assessment) throw new RegistryError(404, "Assessment not found.");
    return json(assessment);
  });
}

export function PATCH(request: Request, { params }: Context) {
  return handle(async () => {
    await requireStaff();
    const { id } = await params;
    return json(await updateAssessment(id, await jsonInput(request, assessmentInput)));
  });
}

export function DELETE(_request: Request, { params }: Context) {
  return handle(async () => {
    await requireStaff();
    const { id } = await params;
    await deleteAssessment(id);
    return json({ removed: true });
  });
}
