import { saveGrade } from "@/lib/assessments";
import { handle, json, jsonInput } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { gradeInput } from "@/lib/validation";

export function PUT(request: Request) {
  return handle(async () => {
    await requireStaff();
    return json(await saveGrade(await jsonInput(request, gradeInput)));
  });
}
