import { handle, json, jsonInput } from "@/lib/http";
import { reviewPaymentRequest } from "@/lib/payments";
import { requireStaff } from "@/lib/session";
import { paymentReviewInput } from "@/lib/validation";

export function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireStaff();
    const { id } = await params;
    return json(await reviewPaymentRequest(id, await jsonInput(request, paymentReviewInput)));
  });
}
