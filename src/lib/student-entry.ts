import { z } from "zod";
import { db } from "@/lib/db";
import { RegistryError } from "@/lib/errors";

export const publicStudentId = z.string({ error: "Enter your student ID." }).trim().toUpperCase()
  .regex(/^SMS-\d{4}-\d{4,19}$/, "Enter a valid student ID, such as SMS-2026-0001.");

export const sessionInput = z.object({
  role: z.enum(["staff", "student"]), studentId: publicStudentId.optional(),
}).strict();

export async function findPortalStudent(value: string, client: Pick<ReturnType<typeof db>, "student"> = db()) {
  const studentId = publicStudentId.parse(value);
  const student = await client.student.findUnique({ where: { studentId }, select: { id: true } });
  if (!student) throw new RegistryError(404, "No student was found with that ID. Check it and try again.");
  return student;
}
