-- CreateTable
CREATE TABLE "apdoroti_įvykiai" (
    "įvykio_id" TEXT NOT NULL,
    "tipas" TEXT NOT NULL,
    "apdorota" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "apdoroti_įvykiai_pkey" PRIMARY KEY ("įvykio_id")
);
