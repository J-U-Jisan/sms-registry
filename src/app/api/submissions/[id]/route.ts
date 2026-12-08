import { deleteSubmission } from "@/lib/assessments";
import { handle, json } from "@/lib/http";
import { requireStaff } from "@/lib/session";

export function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireStaff();
    const { id } = await params;
    await deleteSubmission(id);
    return json({ removed: true });
  });
}
