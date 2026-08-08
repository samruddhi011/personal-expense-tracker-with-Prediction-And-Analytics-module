-- Add fields to enforce email verification before login.
ALTER TABLE "User"
ADD COLUMN "emailVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "emailVerificationCode" TEXT,
ADD COLUMN "emailVerificationExpiry" TIMESTAMP(3);
