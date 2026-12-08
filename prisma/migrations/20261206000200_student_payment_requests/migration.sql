CREATE TYPE "PaymentRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "PaymentMethod" AS ENUM ('BANK_TRANSFER', 'MOBILE_MONEY', 'CASH', 'CARD', 'OTHER');

CREATE TABLE "PaymentRequest" (
  "id" TEXT NOT NULL,
  "enrolmentId" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "paidAt" TIMESTAMPTZ(3) NOT NULL,
  "reference" TEXT NOT NULL,
  "method" "PaymentMethod" NOT NULL,
  "note" TEXT,
  "status" "PaymentRequestStatus" NOT NULL DEFAULT 'PENDING',
  "reviewNote" TEXT,
  "reviewedAt" TIMESTAMPTZ(3),
  "paymentId" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PaymentRequest_amount_positive" CHECK ("amount" > 0),
  CONSTRAINT "PaymentRequest_reference_present" CHECK (length(btrim("reference")) > 0),
  CONSTRAINT "PaymentRequest_review_state" CHECK (
    ("status" = 'PENDING' AND "reviewedAt" IS NULL AND "paymentId" IS NULL AND "reviewNote" IS NULL)
    OR ("status" = 'APPROVED' AND "reviewedAt" IS NOT NULL AND "paymentId" IS NOT NULL)
    OR ("status" = 'REJECTED' AND "reviewedAt" IS NOT NULL AND "paymentId" IS NULL AND length(btrim(coalesce("reviewNote", ''))) > 0)
  )
);

CREATE UNIQUE INDEX "PaymentRequest_paymentId_key" ON "PaymentRequest"("paymentId");
CREATE INDEX "PaymentRequest_enrolmentId_createdAt_idx" ON "PaymentRequest"("enrolmentId", "createdAt");
CREATE INDEX "PaymentRequest_status_createdAt_idx" ON "PaymentRequest"("status", "createdAt");

-- A rejected claim may be corrected and resubmitted as a new request.
CREATE UNIQUE INDEX "PaymentRequest_open_reference_key"
  ON "PaymentRequest"("enrolmentId", lower(btrim("reference")))
  WHERE "status" IN ('PENDING', 'APPROVED');

ALTER TABLE "PaymentRequest" ADD CONSTRAINT "PaymentRequest_enrolmentId_fkey"
  FOREIGN KEY ("enrolmentId") REFERENCES "Enrolment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PaymentRequest" ADD CONSTRAINT "PaymentRequest_paymentId_fkey"
  FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
