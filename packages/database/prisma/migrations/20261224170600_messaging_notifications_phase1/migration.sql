ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'FRIEND_REQUEST';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'FRIEND_REQUEST_ACCEPTED';

ALTER TABLE "Message"
  ADD COLUMN "isDelivered" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "deliveredAt" TIMESTAMP(3);

UPDATE "Message"
SET "isDelivered" = true,
    "deliveredAt" = "createdAt";

ALTER TABLE "Notification"
  ADD COLUMN "actorId" TEXT;

ALTER TABLE "Notification"
  ADD CONSTRAINT "Notification_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Notification_userId_createdAt_idx"
  ON "Notification"("userId", "createdAt");
