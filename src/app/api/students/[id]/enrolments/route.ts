import { handle, json, jsonInput } from "@/lib/http";
import { reenrolStudent } from "@/lib/registry";
import { requireStaff } from "@/lib/session";
import { enrolmentInput } from "@/lib/validation";
import { getTimeZone } from "@/lib/request-timezone";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireStaff();
    const { id } = await params;
    return json(await reenrolStudent(id, await jsonInput(request, enrolmentInput), await getTimeZone()), 201);
  });
}
