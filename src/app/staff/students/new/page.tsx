import { requireStaffPage } from "@/lib/session";
import Link from "next/link";
import { UserRoundPlus } from "lucide-react";
import { ApiForm } from "@/components/api-form";
import { EnrolmentFields, IdentityFields } from "@/components/registry-fields";
import { EmptyState, PageHeader, Panel } from "@/components/ui";
import { defaultPeriod, getPeriod, getProgrammes } from "@/lib/registry";
import { getTimeZone } from "@/lib/request-timezone";

export const metadata = { title: "Enrol a student" };

export default async function NewStudentPage() {
  await requireStaffPage();
  const [programmes, configuredPeriod] = await Promise.all([getProgrammes(), getPeriod()]);
  const period = configuredPeriod ?? defaultPeriod(await getTimeZone());
  return (
    <>
      <div>
        <Link className="back-link" href="/staff/students">Students</Link>
        <PageHeader title="Enrol a student" description="Create the student record, first enrolment, and programme fee charge together." />
      </div>
      <Panel title="New student" className="narrow-panel">
        {programmes.length ? (
          <div className="panel-body">
            <ApiForm endpoint="/api/students" label="Create student" redirectById="/staff/students" icon={<UserRoundPlus size={16} />}>
              <fieldset><legend className="mb-2 font-semibold">Student details</legend><IdentityFields /></fieldset>
              <fieldset><legend className="mb-2 font-semibold">First enrolment</legend>
                <EnrolmentFields programmes={programmes} year={period.academicYear} term={period.term} />
              </fieldset>
            </ApiForm>
          </div>
        ) : <EmptyState title="No programmes available" description="Run the demo seed or add a programme to the database to begin enrolment." />}
      </Panel>
    </>
  );
}
