export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 100;
export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export type PaginationInput = { page: number; pageSize: number };

export function paginationFor(total: number, requested: PaginationInput) {
  const totalPages = Math.max(1, Math.ceil(total / requested.pageSize));
  const page = Math.min(requested.page, totalPages);
  return {
    page,
    pageSize: requested.pageSize,
    total,
    totalPages,
    from: total === 0 ? 0 : (page - 1) * requested.pageSize + 1,
    to: Math.min(page * requested.pageSize, total),
    hasPreviousPage: page > 1,
    hasNextPage: page < totalPages,
  };
}

export function paginationHref(
  pathname: string,
  query: Record<string, string | number | undefined>,
  page: number,
  pageKey = "page",
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  params.set(pageKey, String(page));
  return `${pathname}?${params}`;
}

export function queryHref(pathname: string, query: Record<string, string | number | undefined> = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  return `${pathname}${params.size ? `?${params}` : ""}`;
}

export function pageSizeHref(
  pathname: string, query: Record<string, string | number | undefined>, size: number,
  pageKey = "page", pageSizeKey = "pageSize",
) {
  return paginationHref(pathname, { ...query, [pageSizeKey]: size }, 1, pageKey);
}

export type Pagination = ReturnType<typeof paginationFor>;
