import { Shell } from "@/components/shell";
import { portalStudent } from "@/lib/student-portal";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const student = await portalStudent();
  return <Shell role="student" student={{ name: student.fullName, identifier: student.studentId }}>{children}</Shell>;
}
