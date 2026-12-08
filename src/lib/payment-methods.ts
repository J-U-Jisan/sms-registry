import type { PaymentMethod } from "@/generated/prisma/enums";

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  BANK_TRANSFER: "Bank transfer",
  MOBILE_MONEY: "Mobile money",
  CASH: "Cash",
  CARD: "Card",
  OTHER: "Other",
};
