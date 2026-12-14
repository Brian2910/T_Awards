-- AlterTable
ALTER TABLE "VotingConfig" ADD COLUMN "finalOptionsPublishedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "FinalVoteOption" ADD COLUMN "proposalCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "FinalVoteOption" ADD COLUMN "isManual" BOOLEAN NOT NULL DEFAULT false;
