-- CreateEnum
CREATE TYPE "ItemSource" AS ENUM ('lab', 'rad', 'etc', 'manual');

-- DropForeignKey
ALTER TABLE "Transaction" DROP CONSTRAINT "Transaction_packageId_fkey";

-- DropTable
DROP TABLE "GroupDef";

-- DropTable
DROP TABLE "MappingItem";

-- DropTable
DROP TABLE "Package";

-- CreateTable
CREATE TABLE "ResultTopic" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResultTopic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TopicItem" (
    "id" SERIAL NOT NULL,
    "topicId" INTEGER NOT NULL,
    "source" "ItemSource" NOT NULL,
    "code" TEXT NOT NULL,
    "ser" INTEGER,
    "name" TEXT NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TopicItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportTemplate" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReportTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TemplateTopic" (
    "templateId" INTEGER NOT NULL,
    "topicId" INTEGER NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TemplateTopic_pkey" PRIMARY KEY ("templateId","topicId")
);

-- CreateTable
CREATE TABLE "PreoMap" (
    "preoTxn" INTEGER NOT NULL,
    "preoCode" TEXT NOT NULL,
    "preoName" TEXT NOT NULL,
    "isCheckup" BOOLEAN NOT NULL,
    "templateId" INTEGER,
    "updatedBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PreoMap_pkey" PRIMARY KEY ("preoTxn")
);

-- CreateIndex
CREATE UNIQUE INDEX "ResultTopic_name_key" ON "ResultTopic"("name");

-- CreateIndex
CREATE INDEX "TopicItem_topicId_idx" ON "TopicItem"("topicId");

-- CreateIndex
CREATE UNIQUE INDEX "ReportTemplate_name_key" ON "ReportTemplate"("name");

-- CreateIndex
CREATE INDEX "PreoMap_templateId_idx" ON "PreoMap"("templateId");

-- AddForeignKey
ALTER TABLE "TopicItem" ADD CONSTRAINT "TopicItem_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "ResultTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TemplateTopic" ADD CONSTRAINT "TemplateTopic_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ReportTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TemplateTopic" ADD CONSTRAINT "TemplateTopic_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "ResultTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreoMap" ADD CONSTRAINT "PreoMap_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ReportTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

