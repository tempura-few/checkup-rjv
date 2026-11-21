-- CreateTable
CREATE TABLE "EkgImage" (
    "id" TEXT NOT NULL,
    "dataUrl" TEXT NOT NULL,
    "fileName" TEXT,
    "mimeType" TEXT,
    "hash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EkgImage_pkey" PRIMARY KEY ("id")
);
