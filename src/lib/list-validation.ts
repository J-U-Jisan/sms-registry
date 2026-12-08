import { z } from "zod";
import { Classification } from "@/generated/prisma/enums";
import { paginationInput, recordId } from "@/lib/validation";

const search = z.string().trim().max(160).optional();
export const submissionStatuses = {
  pending: "Not submitted", on_time: "Submitted on time", late: "Submitted late",
} as const;
export const feeStatuses = { due: "Due", overdue: "Overdue", settled: "Settled" } as const;
export const visibilityStatuses = { published: "Published", withheld: "Withheld" } as const;

const submission = z.enum(["pending", "on_time", "late"]).optional();
const classification = z.enum(Classification).optional();

export const studentMarksheetInput = paginationInput.extend({ module: search, classification });
export const studentAssessmentsInput = paginationInput.extend({ submission });
export const staffAssessmentsInput = paginationInput.extend({
  programme: recordId.optional(),
  deadlineFrom: z.iso.date().optional(),
  deadlineTo: z.iso.date().optional(),
}).refine(({ deadlineFrom, deadlineTo }) => !deadlineFrom || !deadlineTo || deadlineFrom <= deadlineTo, {
  path: ["deadlineTo"], message: "The end date must be on or after the start date.",
});
export const assessmentRosterInput = paginationInput.extend({
  student: search, submission,
  result: z.enum(["ungraded", ...Object.values(Classification)]).optional(),
});
export const staffMarksheetInput = paginationInput.extend({
  student: search, assessment: search, classification,
  state: z.enum(["published", "withheld"]).optional(),
});
export const feeAccountsInput = paginationInput.extend({
  student: search, programme: recordId.optional(), status: z.enum(["due", "overdue", "settled"]).optional(),
});
export const paymentVerificationInput = paginationInput.extend({ student: search });

export type SearchParams = Record<string, string | string[] | undefined>;
export type ListQuery = Record<string, string | number | undefined>;

export function cleanQuery(query: SearchParams) {
  return Object.fromEntries(Object.entries(query).filter(([, value]) => value !== "" && value !== undefined));
}

export function readListQuery<T extends z.ZodType>(schema: T, query: SearchParams) {
  const parsed = schema.safeParse(cleanQuery(query));
  return parsed.success ? { values: parsed.data as z.output<T>, error: undefined }
    : { values: schema.parse({}) as z.output<T>, error: parsed.error.issues[0]?.message };
}

/** Each fees section owns its query parameters, leaving the other section intact. */
export function feeSectionQueries(query: SearchParams) {
  return {
    review: readListQuery(paymentVerificationInput, {
      page: query.reviewPage, pageSize: query.reviewPageSize, student: query.reviewStudent,
    }),
    accounts: readListQuery(feeAccountsInput, {
      page: query.accountsPage, pageSize: query.accountsPageSize, student: query.accountStudent,
      programme: query.programme,
      status: query.feeStatus || (query.overdue === "1" ? "overdue" : undefined),
    }),
  };
}

export function feeReviewQuery(values: z.output<typeof paymentVerificationInput>): ListQuery {
  return { reviewPage: values.page, reviewPageSize: values.pageSize, reviewStudent: values.student };
}
export function feeAccountQuery(values: z.output<typeof feeAccountsInput>): ListQuery {
  return {
    accountsPage: values.page, accountsPageSize: values.pageSize, accountStudent: values.student,
    programme: values.programme, feeStatus: values.status,
  };
}
