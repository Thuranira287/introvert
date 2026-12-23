CREATE TYPE "MediaType" AS ENUM ('IMAGE', 'VIDEO');

ALTER TABLE "Profile"
ADD COLUMN "phone" TEXT,
ADD COLUMN "phonePublic" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "websiteUrl" TEXT;

CREATE TABLE "MediaPost" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "caption" VARCHAR(500),
    "mediaUrl" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "mediaType" "MediaType" NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MediaPost_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MediaPost_userId_createdAt_idx" ON "MediaPost"("userId", "createdAt");

ALTER TABLE "MediaPost"
ADD CONSTRAINT "MediaPost_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
