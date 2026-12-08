-- CreateTable
CREATE TABLE "FinalVoteOption" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "sourceVoteId" TEXT,
    "textValue" TEXT,
    "fileUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinalVoteOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinalVote" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "selectedOptionId" TEXT,
    "selectedText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinalVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VotingConfig" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "preliminaryEndsAt" TIMESTAMP(3),
    "finalEndsAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VotingConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FinalVoteOption_categoryId_idx" ON "FinalVoteOption"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "FinalVoteOption_categoryId_sortOrder_key" ON "FinalVoteOption"("categoryId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "FinalVote_userId_categoryId_key" ON "FinalVote"("userId", "categoryId");

-- AddForeignKey
ALTER TABLE "FinalVoteOption" ADD CONSTRAINT "FinalVoteOption_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinalVoteOption" ADD CONSTRAINT "FinalVoteOption_sourceVoteId_fkey" FOREIGN KEY ("sourceVoteId") REFERENCES "Vote"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinalVote" ADD CONSTRAINT "FinalVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinalVote" ADD CONSTRAINT "FinalVote_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinalVote" ADD CONSTRAINT "FinalVote_selectedOptionId_fkey" FOREIGN KEY ("selectedOptionId") REFERENCES "FinalVoteOption"("id") ON DELETE SET NULL ON UPDATE CASCADE;
