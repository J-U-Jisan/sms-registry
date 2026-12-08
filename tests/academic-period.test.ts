import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FULL_YEAR_TERM, MAX_TERM_NUMBER, isCurrentEnrolment } from "@/lib/academic-period";
import { termLabel } from "@/lib/format";
import { enrolmentInput, filtersInput, periodInput, registrationInput } from "@/lib/validation";

const academicYear = "2026/27";
const programmeId = "computing";
const identity = { fullName: "Test Student", email: "student@example.test", dateOfBirth: "2005-05-15" };

describe("term numbers", () => {
  for (const term of [1, 2, 3, 4, 6, 12, MAX_TERM_NUMBER]) {
    it(`accepts term ${term} in settings, registration, re-enrolment, and filters`, () => {
      for (const value of [term, String(term)]) {
        assert.equal(periodInput.parse({ academicYear, term: value }).term, term);
        assert.equal(registrationInput.parse({ ...identity, programmeId, academicYear, term: value }).term, term);
        assert.equal(enrolmentInput.parse({ programmeId, academicYear, term: value }).term, term);
        assert.equal(filtersInput.parse({ year: academicYear, term: value }).term, term);
      }
    });
  }

  it("trims form values without changing the term number", () => {
    assert.equal(periodInput.parse({ academicYear, term: "  12  " }).term, 12);
  });

  it("preserves full-year enrolments and defaults only omitted enrolment terms to full year", () => {
    assert.equal(enrolmentInput.parse({ programmeId, academicYear }).term, FULL_YEAR_TERM);
    assert.equal(registrationInput.parse({ ...identity, programmeId, academicYear }).term, FULL_YEAR_TERM);
    assert.equal(periodInput.parse({ academicYear, term: "0" }).term, FULL_YEAR_TERM);
    assert.equal(filtersInput.parse({ term: "0" }).term, FULL_YEAR_TERM);
    assert.equal(filtersInput.parse({}).term, undefined);
    assert.equal(periodInput.safeParse({ academicYear }).success, false);
  });

  it("rejects invalid term values consistently at every input boundary", () => {
    const invalid = [
      -1, -3, 1.5, 3.5, MAX_TERM_NUMBER + 1, Number.MAX_SAFE_INTEGER,
      NaN, Infinity, -Infinity, "", " ", "-1", "3.5", "3x", "1e2", "0x10",
      "SEMESTER_1", "FULL_YEAR", String(MAX_TERM_NUMBER + 1), null, true, false, [], {},
    ];
    for (const term of invalid) {
      const message = `Unexpectedly accepted ${String(term)}`;
      assert.equal(periodInput.safeParse({ academicYear, term }).success, false, message);
      assert.equal(enrolmentInput.safeParse({ programmeId, academicYear, term }).success, false, message);
      assert.equal(registrationInput.safeParse({ ...identity, programmeId, academicYear, term }).success, false, message);
      assert.equal(filtersInput.safeParse({ term }).success, false, message);
    }
  });

  it("keeps term labels numeric, including terms after the second", () => {
    assert.equal(termLabel(FULL_YEAR_TERM), "Full year");
    assert.equal(termLabel(3), "Term 3");
    assert.equal(termLabel(12), "Term 12");
  });

  it("requires consecutive academic years and handles century rollover", () => {
    assert.equal(periodInput.parse({ academicYear: "1999/00", term: 4 }).academicYear, "1999/00");
    for (const year of ["2026/28", "2026", "2026/2027", "1899/00"]) {
      assert.equal(periodInput.safeParse({ academicYear: year, term: 4 }).success, false);
    }
  });
});

describe("current enrolment eligibility", () => {
  const enrolment = { academicYear, term: 3, status: "ENROLLED" };

  it("accepts an active enrolment in term 3 and later terms", () => {
    for (const term of [3, 4, 6, 12, MAX_TERM_NUMBER]) {
      assert.equal(isCurrentEnrolment({ ...enrolment, term }, { academicYear, term }), true);
    }
  });

  it("rejects a different numbered term within the same academic year", () => {
    assert.equal(isCurrentEnrolment(enrolment, { academicYear, term: 4 }), false);
    assert.equal(isCurrentEnrolment({ ...enrolment, term: 12 }, { academicYear, term: 3 }), false);
  });

  it("rejects the same term in a different academic year", () => {
    assert.equal(isCurrentEnrolment(enrolment, { academicYear: "2027/28", term: 3 }), false);
  });

  it("allows full-year enrolments to cover all numbered terms in their academic year", () => {
    const fullYear = { ...enrolment, term: FULL_YEAR_TERM };
    for (const term of [FULL_YEAR_TERM, 1, 2, 3, 12, MAX_TERM_NUMBER]) {
      assert.equal(isCurrentEnrolment(fullYear, { academicYear, term }), true);
    }
    assert.equal(isCurrentEnrolment(fullYear, { academicYear: "2027/28", term: 3 }), false);
  });

  it("does not treat a numbered-term enrolment as a full-year enrolment", () => {
    assert.equal(isCurrentEnrolment(enrolment, { academicYear, term: FULL_YEAR_TERM }), false);
  });

  it("falls back to the active enrolment when no academic period is configured", () => {
    assert.equal(isCurrentEnrolment(enrolment, null), true);
  });

  it("blocks deferred, withdrawn, and completed enrolments with or without configured periods", () => {
    for (const status of ["DEFERRED", "WITHDRAWN", "COMPLETED"]) {
      assert.equal(isCurrentEnrolment({ ...enrolment, status }, { academicYear, term: 3 }), false);
      assert.equal(isCurrentEnrolment({ ...enrolment, status }, null), false);
    }
  });
});
