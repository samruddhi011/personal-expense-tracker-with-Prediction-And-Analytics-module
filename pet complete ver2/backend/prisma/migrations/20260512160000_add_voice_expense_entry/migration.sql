-- CreateEnum
CREATE TYPE "ExpenseSource" AS ENUM ('MANUAL', 'VOICE');
CREATE TYPE "CategoryAssignmentSource" AS ENUM ('USER', 'AI', 'DEFAULT');
CREATE TYPE "VoiceSessionStatus" AS ENUM ('RECORDED', 'PARSED', 'AWAITING_CONFIRMATION', 'CONFIRMED', 'FAILED', 'CANCELLED');

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN "source" "ExpenseSource" NOT NULL DEFAULT 'MANUAL';
ALTER TABLE "Expense" ADD COLUMN "voiceSessionId" TEXT;
ALTER TABLE "Expense" ADD COLUMN "aiSuggestedCategory" "Category";
ALTER TABLE "Expense" ADD COLUMN "aiConfidence" DOUBLE PRECISION;
ALTER TABLE "Expense" ADD COLUMN "categorySource" "CategoryAssignmentSource" NOT NULL DEFAULT 'USER';

-- CreateTable
CREATE TABLE "VoiceSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "VoiceSessionStatus" NOT NULL DEFAULT 'RECORDED',
    "transcriptText" TEXT,
    "sttProvider" TEXT,
    "draftAmountCents" INTEGER,
    "draftDescription" TEXT,
    "draftCategory" "Category",
    "draftDate" TIMESTAMP(3),
    "aiConfidence" DOUBLE PRECISION,
    "errorMessage" TEXT,
    "expenseId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VoiceSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Expense_voiceSessionId_key" ON "Expense"("voiceSessionId");
CREATE INDEX "Expense_userId_date_idx" ON "Expense"("userId", "date");
CREATE UNIQUE INDEX "VoiceSession_expenseId_key" ON "VoiceSession"("expenseId");
CREATE INDEX "VoiceSession_userId_createdAt_idx" ON "VoiceSession"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_voiceSessionId_fkey" FOREIGN KEY ("voiceSessionId") REFERENCES "VoiceSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "VoiceSession" ADD CONSTRAINT "VoiceSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
