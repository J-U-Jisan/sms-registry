import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { RegistryError } from "@/lib/errors";

export const ROLE_COOKIE = "registry_role";
export const STUDENT_COOKIE = "registry_student";

export type Session = { role: "staff" } | { role: "student"; studentId: string | null };

export async function readSession(): Promise<Session> {
  const jar = await cookies();
  if (jar.get(ROLE_COOKIE)?.value === "student") {
    return { role: "student", studentId: jar.get(STUDENT_COOKIE)?.value || null };
  }
  return { role: "staff" };
}

export async function requireStaff() {
  if ((await readSession()).role !== "staff") {
    throw new RegistryError(403, "Switch to the staff workspace to use this action.");
  }
}

export async function requireStudent() {
  const session = await readSession();
  if (session.role !== "student" || !session.studentId) {
    throw new RegistryError(403, "Enter your student ID in the student workspace first.");
  }
  return session.studentId;
}

export async function allowStudentOrStaff(studentId: string) {
  const session = await readSession();
  if (session.role === "student" && session.studentId !== studentId) {
    throw new RegistryError(403, "Open your own student record.");
  }
  return session;
}

export async function requireStaffPage() {
  if ((await readSession()).role !== "staff") redirect("/student");
}
