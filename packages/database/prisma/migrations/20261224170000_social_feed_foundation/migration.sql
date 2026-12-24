CREATE TYPE "PostAudience" AS ENUM ('PUBLIC', 'FOLLOWERS', 'PRIVATE');

ALTER TABLE "MediaPost"
  ALTER COLUMN "mediaUrl" DROP NOT NULL,
  ALTER COLUMN "publicId" DROP NOT NULL,
  ALTER COLUMN "mediaType" DROP NOT NULL,
  ALTER COLUMN "fileSize" DROP NOT NULL,
  ADD COLUMN "audience" "PostAudience" NOT NULL DEFAULT 'PUBLIC';

CREATE INDEX "MediaPost_audience_createdAt_idx" ON "MediaPost"("audience", "createdAt");

ALTER TABLE "Like"
  ALTER COLUMN "blogId" DROP NOT NULL,
  ADD COLUMN "postId" TEXT,
  ADD COLUMN "commentId" TEXT;

CREATE UNIQUE INDEX "Like_userId_postId_key" ON "Like"("userId", "postId");
CREATE UNIQUE INDEX "Like_userId_commentId_key" ON "Like"("userId", "commentId");

ALTER TABLE "Like"
  ADD CONSTRAINT "Like_postId_fkey"
  FOREIGN KEY ("postId") REFERENCES "MediaPost"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Like"
  ADD CONSTRAINT "Like_commentId_fkey"
  FOREIGN KEY ("commentId") REFERENCES "Comment"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Like"
  ADD CONSTRAINT "Like_exactly_one_target_check"
  CHECK (
    ("blogId" IS NOT NULL AND "postId" IS NULL AND "commentId" IS NULL)
    OR ("blogId" IS NULL AND "postId" IS NOT NULL AND "commentId" IS NULL)
    OR ("blogId" IS NULL AND "postId" IS NULL AND "commentId" IS NOT NULL)
  );
