import { handle, json, jsonInput } from "@/lib/http";
import { getStudents, registerStudent } from "@/lib/registry";
import { requireStaff } from "@/lib/session";
import { studentListInput, registrationInputFor } from "@/lib/validation";
import { getTimeZone } from "@/lib/request-timezone";

export function GET(request: Request) {
  return handle(async () => {
    await requireStaff();
    const entries = [...new URL(request.url).searchParams].filter(([, value]) => value !== "");
    const query = studentListInput.parse(Object.fromEntries(entries));
    return json(await getStudents(query));
  });
}

export function POST(request: Request) {
  return handle(async () => {
    await requireStaff();
    const timeZone = await getTimeZone();
    const { fullName, email, dateOfBirth, ...enrolment } = await jsonInput(request, registrationInputFor(timeZone));
    return json(await registerStudent({ fullName, email, dateOfBirth }, enrolment, timeZone), 201);
  });
}
