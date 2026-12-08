import { handle, json, jsonInput } from "@/lib/http";
import { changeEnrolmentStatus } from "@/lib/registry";
import { requireStaff } from "@/lib/session";
import { statusInput } from "@/lib/validation";

export function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireStaff();
    const { id } = await params;
    const { status } = await jsonInput(request, statusInput);
    return json(await changeEnrolmentStatus(id, status));
  });
}
