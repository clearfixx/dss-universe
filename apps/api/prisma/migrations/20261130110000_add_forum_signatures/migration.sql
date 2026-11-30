-- Forum signatures, the platform switch and the per-member ban.
CREATE TABLE "forum_signatures" (
  "userId" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "forum_signatures_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE "forum_signature_settings" (
  "id" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL,
  "updatedById" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "forum_signature_settings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "forum_signature_bans" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "issuedById" TEXT NOT NULL,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "revokedById" TEXT,

  CONSTRAINT "forum_signature_bans_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "forum_signature_bans_userId_revokedAt_idx"
  ON "forum_signature_bans" ("userId", "revokedAt");

ALTER TABLE "forum_signatures"
  ADD CONSTRAINT "forum_signatures_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "forum_signature_bans"
  ADD CONSTRAINT "forum_signature_bans_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
