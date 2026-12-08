import { z } from "zod";
import { EnrolmentStatus, PaymentMethod } from "@/generated/prisma/enums";
import { localDateInput } from "@/lib/dates";
import { FULL_YEAR_TERM, MAX_TERM_NUMBER } from "@/lib/academic-period";
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "@/lib/pagination";

const text = (name: string, max: number) =>
  z.string({ error: `Enter ${name}.` }).trim().min(1, `Enter ${name}.`)
    .max(max, `Use at most ${max} characters for ${name}.`);
export const recordId = z.string().trim().min(1).max(128);

const integerInput = z.union([
  z.number(),
  z.string().trim().regex(/^\d+$/).transform(Number),
]);

const academicYear = z.string().trim().regex(/^\d{4}\/\d{2}$/, "Use an academic year such as 2026/27.")
  .refine((value) => {
    const [start, end] = value.split("/").map(Number);
    return start >= 1900 && end === (start + 1) % 100;
  }, "Enter two consecutive years, such as 2026/27.");

const term = integerInput.pipe(
  z.number().int("Enter a whole term number.")
    .min(FULL_YEAR_TERM, "Use 0 for full year or a positive term number.")
    .max(MAX_TERM_NUMBER, "Enter a valid whole term number."),
);
const dateOnly = z.iso.date({ error: "Enter a valid calendar date." });
const asDate = (value: string) => new Date(value);
const instant = z.iso.datetime({ offset: true, error: "Enter a date and time with a time zone." })
  .transform(asDate);

export const periodInput = z.object({ academicYear, term });

export const identityInputFor = (timeZone = "UTC") => z.object({
  fullName: text("the student's full name", 160),
  email: z.string().trim().toLowerCase().pipe(
    z.email({ error: "Enter a valid email address." }).max(254),
  ),
  dateOfBirth: dateOnly.refine((value) => value <= localDateInput(new Date(), timeZone), "Enter a birth date in the past.")
    .transform(asDate),
});
export const identityInput = identityInputFor();

export const enrolmentInput = periodInput.extend({
  programmeId: recordId,
  term: term.default(FULL_YEAR_TERM),
  dueDate: dateOnly.transform(asDate).optional(),
});

export const registrationInputFor = (timeZone = "UTC") => identityInputFor(timeZone).extend(enrolmentInput.shape);
export const registrationInput = registrationInputFor();
export const statusInput = z.object({ status: z.enum(EnrolmentStatus) });

export const filtersInput = z.object({
  q: z.string().trim().max(160).optional(),
  programme: recordId.optional(),
  status: z.enum(EnrolmentStatus).optional(),
  year: academicYear.optional(),
  term: term.optional(),
});

export const paginationInput = z.object({
  page: integerInput.pipe(z.number().int().min(1).max(Number.MAX_SAFE_INTEGER)).default(1),
  pageSize: integerInput.pipe(z.number().int().min(1).max(MAX_PAGE_SIZE)).default(DEFAULT_PAGE_SIZE),
});

export const studentListInput = filtersInput.extend(paginationInput.shape);

export const paymentInput = z.object({
  amount: z.union([z.string().trim(), z.number().transform(String)])
    .pipe(z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/, "Enter an amount with up to two decimal places."))
    .refine((amount) => Number(amount) > 0, "Enter an amount greater than zero."),
  reference: text("a payment reference", 120),
  paidAt: instant.optional(),
});

export const paymentRequestInput = paymentInput.extend({
  paidAt: instant.refine((value) => value <= new Date(), "The payment time cannot be in the future."),
  method: z.enum(PaymentMethod),
  note: z.string().trim().max(1000).optional(),
}).strict();

export const paymentReviewInput = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: z.string().trim().max(500).optional(),
}).strict().refine((value) => value.status !== "REJECTED" || Boolean(value.reviewNote), {
  path: ["reviewNote"], message: "Give the student a reason for rejecting this payment.",
});

export const assessmentInput = z.object({
  title: text("an assessment title", 160),
  module: text("a module", 120),
  deadline: instant,
  programmeId: recordId.optional().nullable().transform((id) => id ?? null),
});

export const gradeInput = z.object({
  assessmentId: recordId,
  studentId: recordId,
  score: integerInput.pipe(z.number().int().min(0, "Enter a score from 0 to 100.")
    .max(100, "Enter a score from 0 to 100.")),
  published: z.boolean().optional(),
});

export type IdentityInput = z.output<typeof identityInput>;
export type EnrolmentInput = z.output<typeof enrolmentInput>;
export type AssessmentInput = z.output<typeof assessmentInput>;
export type GradeInput = z.output<typeof gradeInput>;
export type PaymentRequestInput = z.output<typeof paymentRequestInput>;
export type PaymentReviewInput = z.output<typeof paymentReviewInput>;
