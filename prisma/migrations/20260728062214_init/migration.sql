-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaveSlot" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "slotIndex" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SaveSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameSession" (
    "id" TEXT NOT NULL,
    "saveSlotId" TEXT NOT NULL,
    "schemaVersion" INTEGER NOT NULL DEFAULT 1,
    "seed" TEXT NOT NULL,
    "currentDay" INTEGER NOT NULL DEFAULT 0,
    "speed" TEXT NOT NULL DEFAULT 'paused',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GameSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EconomyState" (
    "id" TEXT NOT NULL,
    "gameSessionId" TEXT NOT NULL,
    "inflationRate" DOUBLE PRECISION NOT NULL,
    "interestRate" DOUBLE PRECISION NOT NULL,
    "unemploymentRate" DOUBLE PRECISION NOT NULL,
    "cyclePhase" TEXT NOT NULL,
    "history" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "EconomyState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "gameSessionId" TEXT NOT NULL,
    "isPlayer" BOOLEAN NOT NULL,
    "aiArchetype" TEXT,
    "name" TEXT NOT NULL,
    "industryId" TEXT NOT NULL,
    "cash" DOUBLE PRECISION NOT NULL,
    "brandReputation" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "foundedDay" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventLogEntry" (
    "id" TEXT NOT NULL,
    "gameSessionId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventLogEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "SaveSlot_userId_slotIndex_key" ON "SaveSlot"("userId", "slotIndex");

-- CreateIndex
CREATE UNIQUE INDEX "GameSession_saveSlotId_key" ON "GameSession"("saveSlotId");

-- CreateIndex
CREATE UNIQUE INDEX "EconomyState_gameSessionId_key" ON "EconomyState"("gameSessionId");

-- CreateIndex
CREATE INDEX "EventLogEntry_gameSessionId_day_idx" ON "EventLogEntry"("gameSessionId", "day");

-- AddForeignKey
ALTER TABLE "SaveSlot" ADD CONSTRAINT "SaveSlot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameSession" ADD CONSTRAINT "GameSession_saveSlotId_fkey" FOREIGN KEY ("saveSlotId") REFERENCES "SaveSlot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EconomyState" ADD CONSTRAINT "EconomyState_gameSessionId_fkey" FOREIGN KEY ("gameSessionId") REFERENCES "GameSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Company" ADD CONSTRAINT "Company_gameSessionId_fkey" FOREIGN KEY ("gameSessionId") REFERENCES "GameSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventLogEntry" ADD CONSTRAINT "EventLogEntry_gameSessionId_fkey" FOREIGN KEY ("gameSessionId") REFERENCES "GameSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
