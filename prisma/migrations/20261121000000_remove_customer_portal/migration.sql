-- DropIndex
DROP INDEX "Customer_publicId_key";

-- DropIndex
DROP INDEX "Transaction_publicId_key";

-- AlterTable
ALTER TABLE "Customer" DROP COLUMN "publicId";

-- AlterTable
ALTER TABLE "Transaction" DROP COLUMN "publicId";

-- DropTable
DROP TABLE "OtpChallenge";

