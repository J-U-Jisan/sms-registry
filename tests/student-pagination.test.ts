import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Prisma } from "@/generated/prisma/client";
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, pageSizeHref, paginationFor, paginationHref } from "@/lib/pagination";
import { getStudents } from "@/lib/registry";
import { paginationInput, studentListInput } from "@/lib/validation";

describe("student pagination input", () => {
  it("defaults to the first page with ten students", () => {
    assert.deepEqual(paginationInput.parse({}), { page: 1, pageSize: DEFAULT_PAGE_SIZE });
  });

  it("accepts whole numeric query parameters and a bounded page size", () => {
    assert.deepEqual(paginationInput.parse({ page: " 3 ", pageSize: "25" }), { page: 3, pageSize: 25 });
    assert.equal(paginationInput.parse({ pageSize: MAX_PAGE_SIZE }).pageSize, MAX_PAGE_SIZE);
    assert.equal(paginationInput.parse({ pageSize: 1 }).pageSize, 1);
  });

  it("rejects non-positive, fractional, malformed, and unsafe page numbers", () => {
    for (const page of [0, -1, 1.5, "0", "-1", "2.5", "2x", "1e2", "", null, true, [], NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      assert.equal(paginationInput.safeParse({ page }).success, false, `Accepted ${String(page)}`);
    }
  });

  it("rejects page sizes that could bypass the database limit", () => {
    for (const pageSize of [0, -1, 1.5, MAX_PAGE_SIZE + 1, "101", "", null, false, {}, Infinity]) {
      assert.equal(paginationInput.safeParse({ pageSize }).success, false, `Accepted ${String(pageSize)}`);
    }
  });

  it("parses filters and pagination together without losing a full-year term", () => {
    assert.deepEqual(studentListInput.parse({ q: " Aisha ", term: "0", page: "2", pageSize: "25" }), {
      q: "Aisha", term: 0, page: 2, pageSize: 25,
    });
  });
});

describe("student pagination metadata and links", () => {
  it("reports the final partial page with accurate ranges and navigation", () => {
    assert.deepEqual(paginationFor(23, { page: 3, pageSize: 10 }), {
      page: 3, pageSize: 10, total: 23, totalPages: 3, from: 21, to: 23,
      hasPreviousPage: true, hasNextPage: false,
    });
  });

  it("does not create an extra page when the total is an exact multiple", () => {
    const result = paginationFor(20, { page: 2, pageSize: 10 });
    assert.equal(result.totalPages, 2);
    assert.equal(result.to, 20);
    assert.equal(result.hasNextPage, false);
  });

  it("represents an empty result as page one with no navigation or invalid range", () => {
    assert.deepEqual(paginationFor(0, { page: 9, pageSize: 10 }), {
      page: 1, pageSize: 10, total: 0, totalPages: 1, from: 0, to: 0,
      hasPreviousPage: false, hasNextPage: false,
    });
  });

  it("clamps stale or excessively high pages to the last available page", () => {
    const result = paginationFor(23, { page: Number.MAX_SAFE_INTEGER, pageSize: 10 });
    assert.equal(result.page, 3);
    assert.equal(result.from, 21);
  });

  it("preserves all filters and the page size in navigation links", () => {
    const query = { q: "Ada & Bob + 李", programme: "computing", status: "ENROLLED", year: "2026/27", term: 0, pageSize: 25 };
    const url = new URL(paginationHref("/staff/students", query, 3), "http://localhost");
    assert.equal(url.pathname, "/staff/students");
    for (const [key, value] of Object.entries(query)) assert.equal(url.searchParams.get(key), String(value));
    assert.equal(url.searchParams.get("page"), "3");
  });

  it("replaces the old page and omits empty or undefined filter parameters", () => {
    const url = new URL(paginationHref("/staff/students", { page: 9, q: "", programme: undefined, term: 0 }, 1), "http://localhost");
    assert.deepEqual([...url.searchParams], [["page", "1"], ["term", "0"]]);
  });

  it("changing the footer page size resets to page one and preserves the applied filters", () => {
    const query = { page: 3, pageSize: 10, q: "Ada & Bob", programme: "science", term: 0 };
    const url = new URL(pageSizeHref("/staff/students", query, 25), "http://localhost");
    assert.equal(url.searchParams.get("page"), "1");
    assert.equal(url.searchParams.get("pageSize"), "25");
    assert.equal(url.searchParams.get("q"), query.q);
    assert.equal(url.searchParams.get("programme"), "science");
    assert.equal(url.searchParams.get("term"), "0");
  });

  it("changing the verification page size leaves fee account pagination and filters intact", () => {
    const query = { reviewPage: 3, reviewPageSize: 10, reviewStudent: "Ada", accountsPage: 2, accountsPageSize: 50, feeStatus: "settled" };
    const url = new URL(pageSizeHref("/staff/fees", query, 25, "reviewPage", "reviewPageSize"), "http://localhost");
    assert.equal(url.searchParams.get("reviewPage"), "1");
    assert.equal(url.searchParams.get("reviewPageSize"), "25");
    assert.equal(url.searchParams.get("reviewStudent"), "Ada");
    assert.equal(url.searchParams.get("accountsPage"), "2");
    assert.equal(url.searchParams.get("accountsPageSize"), "50");
    assert.equal(url.searchParams.get("feeStatus"), "settled");
    assert.equal(url.searchParams.has("page"), false);
    assert.equal(url.searchParams.has("pageSize"), false);
  });

  it("changing the account page size leaves verification pagination intact", () => {
    const query = { reviewPage: 2, reviewPageSize: 25, accountsPage: 3, accountsPageSize: 10, accountStudent: "Bob" };
    const url = new URL(pageSizeHref("/staff/fees", query, 50, "accountsPage", "accountsPageSize"), "http://localhost");
    assert.equal(url.searchParams.get("accountsPage"), "1");
    assert.equal(url.searchParams.get("accountsPageSize"), "50");
    assert.equal(url.searchParams.get("accountStudent"), "Bob");
    assert.equal(url.searchParams.get("reviewPage"), "2");
    assert.equal(url.searchParams.get("reviewPageSize"), "25");
  });
});

function directory(total: number) {
  const records = Array.from({ length: total }, (_, i) => ({ id: `student-${i + 1}` }));
  const calls: {
    count?: { where?: Prisma.StudentWhereInput };
    list?: Prisma.StudentFindManyArgs;
    options?: { isolationLevel?: string };
    transactions: number;
  } = { transactions: 0 };
  const student = {
    async count(args: { where?: Prisma.StudentWhereInput }) {
      calls.count = args;
      return total;
    },
    async findMany(args: Prisma.StudentFindManyArgs) {
      calls.list = args;
      const start = args.skip ?? 0;
      return records.slice(start, start + (args.take ?? total));
    },
  };
  const client = {
    async $transaction(read: (tx: { student: typeof student }) => Promise<unknown>, options?: { isolationLevel?: string }) {
      calls.transactions++;
      calls.options = options;
      return read({ student });
    },
  } as unknown as NonNullable<Parameters<typeof getStudents>[1]>;
  return { client, calls };
}

describe("paginated student database queries", () => {
  it("fetches only the first ten rows by default while counting all matches", async () => {
    const { client, calls } = directory(23);
    const result = await getStudents({}, client);
    assert.deepEqual(result.students.map(({ id }) => id), Array.from({ length: 10 }, (_, i) => `student-${i + 1}`));
    assert.equal(result.pagination.total, 23);
    assert.equal(result.pagination.hasPreviousPage, false);
    assert.equal(result.pagination.hasNextPage, true);
    assert.equal(calls.list?.take, 10);
    assert.equal(calls.list?.skip, 0);
  });

  it("returns the next page without repeating students from the first page", async () => {
    const { client, calls } = directory(23);
    const first = await getStudents({ page: 1 }, client);
    const second = await getStudents({ page: 2 }, client);
    assert.equal(second.students.length, 10);
    assert.equal(second.students[0].id, "student-11");
    assert.equal(second.students.at(-1)?.id, "student-20");
    assert.ok(second.students.every(({ id }) => !first.students.some((student) => student.id === id)));
    assert.equal(calls.list?.skip, 10);
  });

  it("fetches the final partial page for an out-of-range request", async () => {
    const { client, calls } = directory(23);
    const result = await getStudents({ page: Number.MAX_SAFE_INTEGER }, client);
    assert.deepEqual(result.students.map(({ id }) => id), ["student-21", "student-22", "student-23"]);
    assert.equal(result.pagination.page, 3);
    assert.equal(result.pagination.hasNextPage, false);
    assert.equal(calls.list?.skip, 20);
  });

  it("handles an empty filtered result without a negative or unbounded offset", async () => {
    const { client, calls } = directory(0);
    const result = await getStudents({ q: "missing", page: 5 }, client);
    assert.deepEqual(result.students, []);
    assert.equal(result.pagination.total, 0);
    assert.equal(result.pagination.page, 1);
    assert.equal(calls.list?.skip, 0);
    assert.equal(calls.list?.take, DEFAULT_PAGE_SIZE);
  });

  it("applies exactly the same search and enrolment filters to the count and displayed rows", async () => {
    const { client, calls } = directory(5);
    await getStudents({ q: "Aisha", programme: "computing", status: "COMPLETED", year: "2026/27", term: 0, pageSize: 2 }, client);
    assert.strictEqual(calls.count?.where, calls.list?.where);
    assert.deepEqual(calls.list?.where, {
      OR: [{ fullName: { contains: "Aisha", mode: "insensitive" } }, { studentId: { contains: "Aisha", mode: "insensitive" } }],
      enrolments: { some: { programmeId: "computing", status: "COMPLETED", academicYear: "2026/27", term: 0 } },
    });
    assert.deepEqual(calls.list?.include?.enrolments && typeof calls.list.include.enrolments === "object" && calls.list.include.enrolments.where, {
      programmeId: "computing", status: "COMPLETED", academicYear: "2026/27", term: 0,
    });
  });

  it("uses a unique ordering and one consistent database snapshot", async () => {
    const { client, calls } = directory(12);
    await getStudents({ page: 2 }, client);
    assert.deepEqual(calls.list?.orderBy, [{ fullName: "asc" }, { id: "asc" }]);
    assert.equal(calls.transactions, 1);
    assert.equal(calls.options?.isolationLevel, Prisma.TransactionIsolationLevel.RepeatableRead);
  });

  it("rejects invalid pagination before running a database query", async () => {
    const { client, calls } = directory(12);
    await assert.rejects(getStudents({ page: 0 }, client));
    await assert.rejects(getStudents({ pageSize: MAX_PAGE_SIZE + 1 }, client));
    assert.equal(calls.transactions, 0);
  });
});
