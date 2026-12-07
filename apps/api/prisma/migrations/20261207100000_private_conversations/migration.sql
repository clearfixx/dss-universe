CREATE TABLE "private_conversations" (
  "id" UUID NOT NULL,
  "participantLowId" TEXT NOT NULL,
  "participantHighId" TEXT NOT NULL,
  "lastSequence" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "private_conversations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "private_conversations_ordered_pair_check" CHECK ("participantLowId" < "participantHighId"),
  CONSTRAINT "private_conversations_sequence_check" CHECK ("lastSequence" >= 0)
);

CREATE UNIQUE INDEX "private_conversations_pair_key" ON "private_conversations"("participantLowId", "participantHighId");
CREATE INDEX "private_conversations_recent_idx" ON "private_conversations"("updatedAt", "id");
ALTER TABLE "private_conversations" ADD CONSTRAINT "private_conversations_participantLowId_fkey" FOREIGN KEY ("participantLowId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "private_conversations" ADD CONSTRAINT "private_conversations_participantHighId_fkey" FOREIGN KEY ("participantHighId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "private_conversation_states" (
  "conversationId" UUID NOT NULL,
  "userId" TEXT NOT NULL,
  "deletedThroughSequence" INTEGER NOT NULL DEFAULT 0,
  "lastReadSequence" INTEGER NOT NULL DEFAULT 0,
  "muted" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "private_conversation_states_pkey" PRIMARY KEY ("conversationId", "userId"),
  CONSTRAINT "private_conversation_states_cursors_check" CHECK ("deletedThroughSequence" >= 0 AND "lastReadSequence" >= 0)
);

CREATE INDEX "private_conversation_states_owner_idx" ON "private_conversation_states"("userId", "updatedAt", "conversationId");
ALTER TABLE "private_conversation_states" ADD CONSTRAINT "private_conversation_states_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "private_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "private_conversation_states" ADD CONSTRAINT "private_conversation_states_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "private_messages" (
  "id" UUID NOT NULL,
  "conversationId" UUID NOT NULL,
  "sequence" INTEGER NOT NULL,
  "senderId" TEXT NOT NULL,
  "body" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "purgedAt" TIMESTAMP(3),
  CONSTRAINT "private_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "private_messages_sequence_check" CHECK ("sequence" > 0)
);

CREATE UNIQUE INDEX "private_messages_conversation_sequence_key" ON "private_messages"("conversationId", "sequence");
CREATE INDEX "private_messages_conversation_time_idx" ON "private_messages"("conversationId", "createdAt", "id");
ALTER TABLE "private_messages" ADD CONSTRAINT "private_messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "private_conversations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "private_messages" ADD CONSTRAINT "private_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "private_message_reports" (
  "id" UUID NOT NULL,
  "messageId" UUID NOT NULL,
  "reporterId" TEXT NOT NULL,
  "category" "ContentReportCategory" NOT NULL,
  "reason" VARCHAR(1000) NOT NULL,
  "status" "ContentReportStatus" NOT NULL DEFAULT 'OPEN',
  "reviewedById" TEXT,
  "reviewNote" VARCHAR(1000),
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "private_message_reports_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "private_message_reports_message_reporter_key" ON "private_message_reports"("messageId", "reporterId");
CREATE INDEX "private_message_reports_review_queue_idx" ON "private_message_reports"("status", "createdAt", "id");
ALTER TABLE "private_message_reports" ADD CONSTRAINT "private_message_reports_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "private_messages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "private_message_reports" ADD CONSTRAINT "private_message_reports_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "private_message_reports" ADD CONSTRAINT "private_message_reports_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
