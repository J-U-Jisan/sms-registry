import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { zipSync, strToU8 } from "fflate";
import { readUpload } from "@/lib/storage";

function upload(name: string, bytes: Uint8Array) {
  const form = new FormData();
  form.set("file", new File([Buffer.from(bytes)], name));
  return new Request("http://localhost/api/assessments/test/submissions", { method: "POST", body: form });
}

describe("assessment uploads", () => {
  it("accepts PDF uploads and preserves their original filename", async () => {
    const file = await readUpload(upload("assignment.pdf", strToU8("%PDF-1.4\nTest\n%%EOF")));
    assert.equal(file.extension, "pdf");
    assert.equal(file.mimeType, "application/pdf");
    assert.equal(file.originalName, "assignment.pdf");
  });

  it("accepts DOCX packages containing the Word document entries", async () => {
    const bytes = zipSync({ "[Content_Types].xml": strToU8("<Types/>"), "word/document.xml": strToU8("<document/>") });
    const file = await readUpload(upload("assignment.docx", bytes));
    assert.equal(file.extension, "docx");
  });

  it("rejects empty files, renamed scripts, and ZIPs without a Word document", async () => {
    await assert.rejects(readUpload(upload("empty.pdf", new Uint8Array())), /Choose a PDF or DOCX/);
    await assert.rejects(readUpload(upload("script.pdf", strToU8("<script/>"))), /valid PDF or DOCX/);
    await assert.rejects(readUpload(upload("archive.docx", zipSync({ "test.txt": strToU8("hello") }))), /valid PDF or DOCX/);
  });

  it("rejects oversized uploads before buffering their body", async () => {
    const request = upload("large.pdf", strToU8("%PDF-1.4"));
    request.headers.set("content-length", String(11 * 1024 * 1024));
    await assert.rejects(readUpload(request), /10 MB or less/);
  });
});
