import { getMarksheet } from "@/lib/assessments";
import { RegistryError } from "@/lib/errors";
import { handle, json } from "@/lib/http";
import { db } from "@/lib/db";
import { allowStudentOrStaff } from "@/lib/session";

export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    const session = await allowStudentOrStaff(id);
    const student = await db().student.findUnique({ where: { id }, select: { id: true } });
    if (!student) throw new RegistryError(404, "Student not found.");
    return json(await getMarksheet(id, session.role === "student"));
  });
}
