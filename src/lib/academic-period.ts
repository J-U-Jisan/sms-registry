// PostgreSQL Int supports any whole term number up to this storage limit.
export const MAX_TERM_NUMBER = 2_147_483_647;
export const FULL_YEAR_TERM = 0;

export type AcademicPeriod = { academicYear: string; term: number };

/** A full-year enrolment covers every numbered term in the same academic year. */
export function isCurrentEnrolment(
  enrolment: AcademicPeriod & { status: string },
  period: AcademicPeriod | null,
) {
  return enrolment.status === "ENROLLED"
    && (period === null || (
      enrolment.academicYear === period.academicYear
      && (enrolment.term === FULL_YEAR_TERM || enrolment.term === period.term)
    ));
}
