import { handle, json, jsonInput } from "@/lib/http";
import { savePeriod } from "@/lib/registry";
import { requireStaff } from "@/lib/session";
import { periodInput } from "@/lib/validation";

export function PUT(request: Request) {
  return handle(async () => {
    await requireStaff();
    return json(await savePeriod(await jsonInput(request, periodInput)));
  });
}
