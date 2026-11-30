-- Birthdays (day and month only, shown with consent) and the online record.
ALTER TABLE "users"
  ADD COLUMN "birthDay" INTEGER,
  ADD COLUMN "birthMonth" INTEGER,
  ADD COLUMN "showBirthday" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "users" ADD CONSTRAINT "users_birthday_check" CHECK (
  ("birthDay" IS NULL AND "birthMonth" IS NULL)
  OR (
    "birthDay" IS NOT NULL
    AND "birthMonth" IS NOT NULL
    AND "birthMonth" BETWEEN 1 AND 12
    AND "birthDay" BETWEEN 1 AND 31
  )
);

CREATE INDEX "users_birthMonth_birthDay_idx"
  ON "users" ("birthMonth", "birthDay");

CREATE TABLE "presence_records" (
  "id" TEXT NOT NULL,
  "count" INTEGER NOT NULL,
  "reachedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "presence_records_pkey" PRIMARY KEY ("id")
);
