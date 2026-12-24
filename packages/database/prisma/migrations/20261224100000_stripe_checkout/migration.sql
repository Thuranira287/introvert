ALTER TABLE "User"
ADD COLUMN "stripeSubscriptionId" TEXT;

CREATE UNIQUE INDEX "User_stripeSubscriptionId_key" ON "User"("stripeSubscriptionId");

ALTER TABLE "PremiumPayment"
ALTER COLUMN "stripePaymentIntentId" DROP NOT NULL,
ADD COLUMN "stripeInvoiceId" TEXT,
ADD COLUMN "stripeSubscriptionId" TEXT;

CREATE UNIQUE INDEX "PremiumPayment_stripeInvoiceId_key" ON "PremiumPayment"("stripeInvoiceId");
