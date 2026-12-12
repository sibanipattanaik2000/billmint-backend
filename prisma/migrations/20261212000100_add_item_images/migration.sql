
-- Store uploaded item images in PostgreSQL.

CREATE TABLE IF NOT EXISTS "item_images" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "item_images_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "item_images_businessId_idx"
    ON "item_images"("businessId");

CREATE INDEX IF NOT EXISTS "item_images_createdAt_idx"
    ON "item_images"("createdAt");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'item_images_businessId_fkey'
          AND conrelid = 'item_images'::regclass
    ) THEN
        ALTER TABLE "item_images"
        ADD CONSTRAINT "item_images_businessId_fkey"
        FOREIGN KEY ("businessId")
        REFERENCES "businesses"("id")
        ON DELETE CASCADE
        ON UPDATE CASCADE;
    END IF;
END $$;
