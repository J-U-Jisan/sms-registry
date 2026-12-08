import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RegistryError } from "@/lib/errors";
import { findPortalStudent, publicStudentId, sessionInput } from "@/lib/student-entry";

describe("student ID entry", () => {
  it("normalises public IDs and supports sequence numbers beyond four digits", () => {
    assert.equal(publicStudentId.parse(" sms-2026-0001 "), "SMS-2026-0001");
    assert.equal(publicStudentId.parse("SMS-2026-10000"), "SMS-2026-10000");
  });

  it("rejects blank, malformed, and internal database IDs", () => {
    for (const value of ["", " ", "SMS-2026-1", "SMS-26-0001", "cm123internal", "SMS-2026-0001 extra", undefined, {}]) {
      assert.equal(publicStudentId.safeParse(value).success, false);
    }
    assert.equal(sessionInput.safeParse({ role: "student", studentId: "cm123internal" }).success, false);
  });

  it("allows role switching before the student enters an ID, and rejects injected session fields", () => {
    assert.deepEqual(sessionInput.parse({ role: "student" }), { role: "student" });
    assert.deepEqual(sessionInput.parse({ role: "staff" }), { role: "staff" });
    assert.equal(sessionInput.safeParse({ role: "student", studentId: "SMS-2026-0001", internalStudentId: "other" }).success, false);
  });

  it("looks up exactly the public ID and returns the internal identity only after a match", async () => {
    let lookup: unknown;
    const client = { student: { async findUnique(args: unknown) { lookup = args; return { id: "internal-id" }; } } } as unknown as NonNullable<Parameters<typeof findPortalStudent>[1]>;
    assert.deepEqual(await findPortalStudent(" sms-2026-0001 ", client), { id: "internal-id" });
    assert.deepEqual(lookup, { where: { studentId: "SMS-2026-0001" }, select: { id: true } });
  });

  it("reports an unknown ID without choosing a different student", async () => {
    const client = { student: { async findUnique() { return null; } } } as unknown as NonNullable<Parameters<typeof findPortalStudent>[1]>;
    await assert.rejects(findPortalStudent("SMS-2026-9999", client), (error: unknown) => error instanceof RegistryError && error.status === 404);
  });
});
