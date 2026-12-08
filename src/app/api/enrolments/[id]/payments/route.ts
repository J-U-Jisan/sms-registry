import { RegistryError } from "@/lib/errors";
import { handle, json, jsonInput } from "@/lib/http";
import { feeBalance, getFeeAccount, recordPayment } from "@/lib/registry";
import { allowStudentOrStaff, requireStaff } from "@/lib/session";
import { paymentInput } from "@/lib/validation";
import { getTimeZone } from "@/lib/request-timezone";

type Context = { params: Promise<{ id: string }> };

export function GET(_request: Request, { params }: Context) {
  return handle(async () => {
    const { id } = await params;
    const account = await getFeeAccount(id);
    if (!account) throw new RegistryError(404, "Fee account not found.");
    await allowStudentOrStaff(account.studentId);
    return json({ ...account, balance: feeBalance(account, new Date(), await getTimeZone()) });
  });
}

export function POST(request: Request, { params }: Context) {
  return handle(async () => {
    await requireStaff();
    const { id } = await params;
    return json(await recordPayment(id, await jsonInput(request, paymentInput)), 201);
  });
}
