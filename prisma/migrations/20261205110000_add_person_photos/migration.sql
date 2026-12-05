CREATE TABLE "PersonPhoto" (
  "personId" INTEGER NOT NULL,
  "version" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "content" BYTEA NOT NULL,
  CONSTRAINT "PersonPhoto_pkey" PRIMARY KEY ("personId"),
  CONSTRAINT "PersonPhoto_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
