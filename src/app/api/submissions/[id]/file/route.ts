import { db } from "@/lib/db";
import { RegistryError } from "@/lib/errors";
import { handle } from "@/lib/http";
import { allowStudentOrStaff } from "@/lib/session";
import { loadFile } from "@/lib/storage";

export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    const submission = await db().submission.findUnique({ where: { id } });
    if (!submission) throw new RegistryError(404, "Submission not found.");
    await allowStudentOrStaff(submission.studentId);
    const bytes = await loadFile(submission.filePath);
    const name = encodeURIComponent(submission.originalName.toWellFormed()).replace(/['()*]/g, (char) =>
      "%" + char.charCodeAt(0).toString(16).toUpperCase(),
    );
    return new Response(bytes, {
      headers: {
        "Content-Type": submission.mimeType,
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": `attachment; filename*=UTF-8''${name}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  });
}
