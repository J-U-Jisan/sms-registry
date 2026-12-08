import { handle, json } from "@/lib/http";
import { getEnrolments } from "@/lib/registry";
import { requireStaff } from "@/lib/session";
import { filtersInput } from "@/lib/validation";

export function GET(request: Request) {
  return handle(async () => {
    await requireStaff();
    const entries = [...new URL(request.url).searchParams].filter(([, value]) => value !== "");
    const filters = filtersInput.parse(Object.fromEntries(entries));
    return json(await getEnrolments(filters));
  });
}
