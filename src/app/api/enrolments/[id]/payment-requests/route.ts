import { handle, json, jsonInput } from "@/lib/http";
import { submitPaymentRequest } from "@/lib/payments";
import { requireStudent } from "@/lib/session";
import { paymentRequestInput } from "@/lib/validation";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const studentId = await requireStudent();
    const { id } = await params;
    return json(await submitPaymentRequest(id, studentId, await jsonInput(request, paymentRequestInput)), 201);
  });
}
