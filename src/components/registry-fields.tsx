import { Field } from "@/components/ui";
import { dateInput } from "@/lib/format";
import { BirthDateInput, LocalDateTimeField } from "@/components/local-time";
import { FULL_YEAR_TERM, MAX_TERM_NUMBER } from "@/lib/academic-period";

type Programme = { id: string; name: string; code: string };

export function ProgrammeField({ programmes, value, optional = false }: {
  programmes: Programme[];
  value?: string;
  optional?: boolean;
}) {
  return (
    <Field label="Programme">
      <select name="programmeId" defaultValue={value ?? ""} required={!optional}>
        <option value="">{optional ? "All programmes" : "Choose a programme"}</option>
        {programmes.map((programme) => (
          <option key={programme.id} value={programme.id}>{programme.name} ({programme.code})</option>
        ))}
      </select>
    </Field>
  );
}

export function PeriodFields({ year, term }: { year: string; term: number }) {
  return (
    <>
      <Field label="Academic year">
        <input name="academicYear" defaultValue={year} placeholder="2026/27"
          pattern="[0-9]{4}/[0-9]{2}" title="Use a year such as 2026/27" required />
      </Field>
      <Field label="Term number" help="Use 0 for full year, or enter 1, 2, 3, or any later term number.">
        <input name="term" type="number" min={FULL_YEAR_TERM} max={MAX_TERM_NUMBER} step="1" defaultValue={term} required />
      </Field>
    </>
  );
}

export function IdentityFields({ student }: {
  student?: { fullName: string; email: string; dateOfBirth: Date };
}) {
  return (
    <div className="form-grid">
      <Field label="Full name">
        <input name="fullName" autoComplete="name" maxLength={160} defaultValue={student?.fullName} required />
      </Field>
      <Field label="Email">
        <input name="email" type="email" autoComplete="email" maxLength={254} defaultValue={student?.email} required />
      </Field>
      <Field label="Date of birth">
        <BirthDateInput value={student && dateInput(student.dateOfBirth)} />
      </Field>
    </div>
  );
}

export function EnrolmentFields({ programmes, year, term }: {
  programmes: Programme[];
  year: string;
  term: number;
}) {
  return (
    <div className="form-grid">
      <ProgrammeField programmes={programmes} />
      <PeriodFields year={year} term={term} />
      <Field label="Fee due date" help="Optional. Defaults to 30 days from enrolment.">
        <input type="date" name="dueDate" />
      </Field>
    </div>
  );
}

export function AssessmentFields({ programmes, assessment }: {
  programmes: Programme[];
  assessment?: { title: string; module: string; deadline: Date; programmeId: string | null };
}) {
  return (
    <div className="form-grid">
      <Field label="Assessment title">
        <input name="title" maxLength={160} defaultValue={assessment?.title} required />
      </Field>
      <Field label="Module">
        <input name="module" maxLength={120} defaultValue={assessment?.module} required />
      </Field>
      <LocalDateTimeField label="Deadline" name="deadline" instant={assessment?.deadline} required />
      <ProgrammeField programmes={programmes} optional value={assessment?.programmeId ?? undefined} />
    </div>
  );
}
