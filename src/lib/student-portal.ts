import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { readSession } from "@/lib/session";

export const portalStudent = cache(async () => {
  const session = await readSession();
  if (session.role === "staff") redirect("/staff");
  if (!session.studentId) redirect("/student/select");
  const student = await db().student.findUnique({
    where: { id: session.studentId },
    select: { id: true, studentId: true, fullName: true },
  });
  if (!student) redirect("/student/select");
  return student;
});
