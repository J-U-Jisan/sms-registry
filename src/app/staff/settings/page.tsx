import { requireStaffPage } from "@/lib/session";
import { ApiForm } from "@/components/api-form";
import { PeriodFields } from "@/components/registry-fields";
import { PageHeader, Panel } from "@/components/ui";
import { defaultPeriod, getPeriod } from "@/lib/registry";
import { getTimeZone } from "@/lib/request-timezone";

export const metadata = { title: "Academic period" };

export default async function AcademicPeriodPage() {
  await requireStaffPage();
  const period = await getPeriod() ?? defaultPeriod(await getTimeZone());
  return (
    <>
      <PageHeader title="Academic period"
        description="Set the default period for new enrolments and the active period for assessment submissions." />
      <Panel title="Current period" className="narrow-panel">
        <div className="panel-body">
          <ApiForm endpoint="/api/period" method="PUT" label="Save academic period" success="Academic period saved.">
            <div className="form-grid"><PeriodFields year={period.academicYear} term={period.term} /></div>
          </ApiForm>
        </div>
      </Panel>
    </>
  );
}
