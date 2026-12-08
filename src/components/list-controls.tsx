import Link from "next/link";
import type { ReactNode } from "react";
import { RotateCcw, Search } from "lucide-react";
import { Classification } from "@/generated/prisma/enums";
import { Field } from "@/components/ui";
import { paginationHref, queryHref, type Pagination } from "@/lib/pagination";
import { PageSizeSelect } from "@/components/page-size-select";
import { statusLabel } from "@/lib/format";
import type { ListQuery } from "@/lib/list-validation";

export function FilterForm({ pathname, query, keep = {}, children, error, pageSizeKey = "pageSize" }: {
  pathname: string; query: ListQuery; keep?: ListQuery; children: ReactNode; error?: string; pageSizeKey?: string;
}) {
  return <>
    <form className="filters" method="get" action={pathname} key={JSON.stringify(query)}>
      {Object.entries(keep).map(([key, value]) => value !== undefined && value !== ""
        ? <input type="hidden" name={key} value={value} key={key} /> : null)}
      {query[pageSizeKey] !== undefined && keep[pageSizeKey] === undefined
        && <input type="hidden" name={pageSizeKey} value={query[pageSizeKey]} />}
      {children}
      <button className="button button-primary" type="submit"><Search size={15} aria-hidden="true" /> Apply filters</button>
      <Link className="button button-clear" href={queryHref(pathname, keep)}><RotateCcw size={15} aria-hidden="true" /> Clear filters</Link>
    </form>
    {error && <p className="form-error px-5 pb-3" role="alert">{error}</p>}
  </>;
}

export function SelectFilter({ label, name, value, options, allLabel = "All" }: {
  label: string; name: string; value?: string; options: Record<string, string>; allLabel?: string;
}) {
  return <Field label={label}><select name={name} defaultValue={value ?? ""}>
    <option value="">{allLabel}</option>
    {Object.entries(options).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
  </select></Field>;
}

export const classificationOptions = Object.fromEntries(Object.values(Classification).map((value) => [value, statusLabel(value)]));

export function PaginationControls({ pagination, pathname, query, label, pageKey = "page", pageSizeKey = "pageSize" }: {
  pagination: Pagination; pathname: string; query: ListQuery; label: string; pageKey?: string; pageSizeKey?: string;
}) {
  const href = (page: number) => paginationHref(pathname, query, page, pageKey);
  return <div className="pagination-bar">
    <div className="pagination-summary">
      <p className="muted" aria-live="polite">{pagination.total === 0 ? "Showing 0 records" : `Showing ${pagination.from}–${pagination.to} of ${pagination.total} records`}</p>
      <PageSizeSelect value={pagination.pageSize} pathname={pathname} query={query} label={label} pageKey={pageKey} pageSizeKey={pageSizeKey} />
    </div>
    <nav className="pagination-controls" aria-label={`${label} pagination`}>
      {pagination.hasPreviousPage ? <Link href={href(pagination.page - 1)} className="button button-secondary" rel="prev">Previous</Link>
        : <button className="button button-secondary" disabled>Previous</button>}
      <span aria-current="page">Page {pagination.page} of {pagination.totalPages}</span>
      {pagination.hasNextPage ? <Link href={href(pagination.page + 1)} className="button button-secondary" rel="next">Next</Link>
        : <button className="button button-secondary" disabled>Next</button>}
    </nav>
  </div>;
}
