import { requireStaffPage } from "@/lib/session";
import Link from "next/link";
import { ChevronRight, Plus, RotateCcw, Search } from "lucide-react";
import { EmptyState, Field, PageHeader, Panel, StatusBadge, StudentName } from "@/components/ui";
import { statusLabel, termLabel } from "@/lib/format";
import { getProgrammes, getStudents } from "@/lib/registry";
import { EnrolmentStatus } from "@/generated/prisma/enums";
import { filtersInput, paginationInput } from "@/lib/validation";
import { FULL_YEAR_TERM, MAX_TERM_NUMBER } from "@/lib/academic-period";
import { paginationHref } from "@/lib/pagination";
import { PageSizeSelect } from "@/components/page-size-select";

export const metadata = { title: "Students" };

export default async function StudentsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaffPage();
  const query = await searchParams;
  const values = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== ""));
  const parsed = filtersInput.safeParse(values);
  const parsedPagination = paginationInput.safeParse(values);
  const filters = parsed.success ? parsed.data : {};
  const requested = parsedPagination.success ? parsedPagination.data : paginationInput.parse({});
  const [{ students, pagination }, programmes] = await Promise.all([
    getStudents({ ...filters, ...requested }), getProgrammes(),
  ]);
  const pageHref = (page: number) => paginationHref("/staff/students", { ...filters, pageSize: pagination.pageSize }, page);
  const error = !parsed.success ? parsed.error : !parsedPagination.success ? parsedPagination.error : null;

  return (
    <>
      <PageHeader title="Students" description="Find students, update contact details, and manage enrolment history."
        action={<Link href="/staff/students/new" className="button button-primary"><Plus size={16} /> Enrol a student</Link>} />
      <Panel title="Student directory" action={<span className="muted text-xs">{pagination.total} {pagination.total === 1 ? "student" : "students"}</span>}>
        <form className="filters" method="get" action="/staff/students" key={JSON.stringify({ ...filters, pageSize: pagination.pageSize })}>
          <input type="hidden" name="pageSize" value={pagination.pageSize} />
          <Field label="Search" className="search-field">
            <input type="search" name="q" placeholder="Name or student ID" defaultValue={filters.q} />
          </Field>
          <Field label="Programme">
            <select name="programme" defaultValue={filters.programme ?? ""}>
              <option value="">All programmes</option>
              {programmes.map((programme) => <option key={programme.id} value={programme.id}>{programme.code}</option>)}
            </select>
          </Field>
          <Field label="Status">
            <select name="status" defaultValue={filters.status ?? ""}>
              <option value="">All statuses</option>
              {Object.values(EnrolmentStatus).map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}
            </select>
          </Field>
          <Field label="Year">
            <input name="year" defaultValue={filters.year} placeholder="Any year" pattern="[0-9]{4}/[0-9]{2}" />
          </Field>
          <Field label="Term" className="term-filter">
            <input name="term" type="number" min={FULL_YEAR_TERM} max={MAX_TERM_NUMBER} step="1" defaultValue={filters.term} placeholder="Any" />
          </Field>
          <button className="button button-primary" type="submit"><Search size={15} aria-hidden="true" /> Apply filters</button>
          {Object.values(filters).some((value) => value !== undefined) && <Link className="button button-clear" href="/staff/students"><RotateCcw size={15} aria-hidden="true" /> Clear filters</Link>}
        </form>
        {error && <p className="form-error px-5 pb-3" role="alert">{error.issues[0]?.message}</p>}
        {students.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Student</th><th scope="col">Programme</th><th scope="col">Enrolment period</th>
                <th scope="col">Status</th><th scope="col"><span className="sr-only">Open record</span></th></tr></thead>
              <tbody>{students.map((student) => {
                const enrolment = student.enrolments[0];
                return (
                  <tr key={student.id}>
                    <td><Link href={`/staff/students/${student.id}`}><StudentName name={student.fullName} identifier={student.studentId} /></Link></td>
                    <td>{enrolment ? <><strong className="cell-title">{enrolment.programme.code}</strong><small className="cell-subtitle">{enrolment.programme.name}</small></> : "—"}</td>
                    <td>{enrolment ? <><strong className="cell-title">{enrolment.academicYear}</strong><small className="cell-subtitle">{termLabel(enrolment.term)}</small></> : "—"}</td>
                    <td>{enrolment ? <StatusBadge status={enrolment.status} /> : "—"}</td>
                    <td className="align-right"><Link className="text-link" href={`/staff/students/${student.id}`} aria-label={`Open ${student.fullName}'s record`}><ChevronRight size={17} /></Link></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        ) : <EmptyState title="No matching students" description="Adjust your filters or enrol a new student." />}
        <div className="pagination-bar">
          <div className="pagination-summary">
            <p className="muted" aria-live="polite">
              {pagination.total === 0 ? "Showing 0 students" : `Showing ${pagination.from}–${pagination.to} of ${pagination.total} ${pagination.total === 1 ? "student" : "students"}`}
            </p>
            <PageSizeSelect value={pagination.pageSize} pathname="/staff/students" query={{ ...filters, pageSize: pagination.pageSize }} label="Students" />
          </div>
          <nav className="pagination-controls" aria-label="Student pagination">
            {pagination.hasPreviousPage
              ? <Link href={pageHref(pagination.page - 1)} className="button button-secondary" rel="prev">Previous</Link>
              : <button className="button button-secondary" disabled>Previous</button>}
            <span aria-current="page">Page {pagination.page} of {pagination.totalPages}</span>
            {pagination.hasNextPage
              ? <Link href={pageHref(pagination.page + 1)} className="button button-secondary" rel="next">Next</Link>
              : <button className="button button-secondary" disabled>Next</button>}
          </nav>
        </div>
      </Panel>
    </>
  );
}
