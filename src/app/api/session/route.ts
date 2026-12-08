import { handle, json, jsonInput } from "@/lib/http";
import { ROLE_COOKIE, STUDENT_COOKIE } from "@/lib/session";
import { findPortalStudent, sessionInput } from "@/lib/student-entry";

export function POST(request: Request) {
  return handle(async () => {
    const { role, studentId } = await jsonInput(request, sessionInput);
    let internalStudentId: string | undefined;
    if (role === "student" && studentId) {
      internalStudentId = (await findPortalStudent(studentId)).id;
    }
    const response = json({ role });
    const options = {
      httpOnly: true,
      sameSite: "lax" as const,
      path: "/",
      secure: new URL(request.url).protocol === "https:",
    };
    response.cookies.set(ROLE_COOKIE, role, options);
    response.cookies.set(STUDENT_COOKIE, internalStudentId ?? "", {
      ...options,
      ...(internalStudentId ? {} : { maxAge: 0 }),
    });
    return response;
  });
}
