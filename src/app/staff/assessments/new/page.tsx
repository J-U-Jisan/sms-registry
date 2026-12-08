import { requireStaffPage } from "@/lib/session";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ApiForm } from "@/components/api-form";
import { AssessmentFields } from "@/components/registry-fields";
import { PageHeader, Panel } from "@/components/ui";
import { getProgrammes } from "@/lib/registry";

export const metadata = { title: "New assessment" };

export default async function NewAssessmentPage() {
  await requireStaffPage();
  const programmes = await getProgrammes();
  return (
    <>
      <div>
        <Link className="back-link" href="/staff/assessments">Assessments</Link>
        <PageHeader title="New assessment" description="Choose a programme or make the assessment available across programmes." />
      </div>
      <Panel title="Assessment details" className="narrow-panel">
        <div className="panel-body">
          <ApiForm endpoint="/api/assessments" label="Create assessment" redirectById="/staff/assessments" icon={<Plus size={16} />}>
            <AssessmentFields programmes={programmes} />
          </ApiForm>
        </div>
      </Panel>
    </>
  );
}
