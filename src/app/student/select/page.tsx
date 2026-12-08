import { UserRound } from "lucide-react";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { Shell } from "@/components/shell";
import { Field, PageHeader, Panel } from "@/components/ui";
import { db } from "@/lib/db";
import { readSession } from "@/lib/session";

export const metadata = { title: "Enter student ID" };

export default async function ChooseStudentPage() {
  const session = await readSession();
  if (session.role === "staff") redirect("/staff");
  const selected = session.studentId ? await db().student.findUnique({
    where: { id: session.studentId }, select: { fullName: true, studentId: true },
  }) : null;
  return (
    <Shell role="student" student={selected ? { name: selected.fullName, identifier: selected.studentId } : undefined}>
      <PageHeader title="Student portal" description="Enter your student ID to open your enrolments, fees, assessments, and published marks." />
      <Panel title="Enter your student ID" className="narrow-panel">
          <div className="panel-body">
            <ApiForm endpoint="/api/session" label="Open student portal" redirectTo="/student" className="api-form pick-form"
              icon={<UserRound size={16} />}>
              <input type="hidden" name="role" value="student" />
              <Field label="Student ID" help="Use the ID on your student record, for example SMS-2026-0001.">
                <input name="studentId" type="text" defaultValue={selected?.studentId ?? ""}
                  placeholder="SMS-2026-0001" autoComplete="username" autoCapitalize="characters" spellCheck={false}
                  maxLength={28} required />
              </Field>
            </ApiForm>
          </div>
      </Panel>
    </Shell>
  );
}
