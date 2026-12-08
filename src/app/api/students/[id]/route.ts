import { RegistryError } from "@/lib/errors";
import { handle, json, jsonInput } from "@/lib/http";
import { getStudent, updateIdentity } from "@/lib/registry";
import { allowStudentOrStaff, requireStaff } from "@/lib/session";
import { identityInputFor } from "@/lib/validation";
import { getTimeZone } from "@/lib/request-timezone";

type Context = { params: Promise<{ id: string }> };

export function GET(_request: Request, { params }: Context) {
  return handle(async () => {
    const { id } = await params;
    await allowStudentOrStaff(id);
    const student = await getStudent(id);
    if (!student) throw new RegistryError(404, "Student not found.");
    return json(student);
  });
}

export function PATCH(request: Request, { params }: Context) {
  return handle(async () => {
    await requireStaff();
    const { id } = await params;
    return json(await updateIdentity(id, await jsonInput(request, identityInputFor(await getTimeZone()).partial())));
  });
}
