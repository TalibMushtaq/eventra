-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED', 'CANCELLED');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Event" (
    "id" UUID NOT NULL,
    "eventCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "venue" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "ticketPriceMinor" INTEGER NOT NULL,
    "capacity" INTEGER NOT NULL,
    "seatsAvailable" INTEGER NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Booking" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "ticketCount" INTEGER NOT NULL,
    "unitPriceMinor" INTEGER NOT NULL,
    "totalPriceMinor" BIGINT NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
    "bookedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMPTZ(3),

    CONSTRAINT "Booking_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Event_eventCode_key" ON "Event"("eventCode");

-- CreateIndex
CREATE INDEX "Booking_userId_bookedAt_id_idx" ON "Booking"("userId", "bookedAt" DESC, "id");

-- CreateIndex
CREATE INDEX "Booking_eventId_status_idx" ON "Booking"("eventId", "status");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Canonical storage checks from db-design.md
ALTER TABLE "User"
    ADD CONSTRAINT "User_name_not_blank" CHECK (btrim("name") <> ''),
    ADD CONSTRAINT "User_email_canonical" CHECK ("email" = lower(btrim("email")));

ALTER TABLE "Session"
    ADD CONSTRAINT "Session_expiry_after_creation" CHECK ("expiresAt" > "createdAt");

ALTER TABLE "Event"
    ADD CONSTRAINT "Event_eventCode_canonical" CHECK ("eventCode" = upper(btrim("eventCode")) AND btrim("eventCode") <> ''),
    ADD CONSTRAINT "Event_name_not_blank" CHECK (btrim("name") <> ''),
    ADD CONSTRAINT "Event_venue_not_blank" CHECK (btrim("venue") <> ''),
    ADD CONSTRAINT "Event_category_not_blank" CHECK (btrim("category") <> ''),
    ADD CONSTRAINT "Event_ticketPriceMinor_nonnegative" CHECK ("ticketPriceMinor" >= 0),
    ADD CONSTRAINT "Event_availability_within_capacity" CHECK ("seatsAvailable" >= 0 AND "seatsAvailable" <= "capacity");

ALTER TABLE "Booking"
    ADD CONSTRAINT "Booking_ticketCount_positive" CHECK ("ticketCount" > 0),
    ADD CONSTRAINT "Booking_unitPriceMinor_nonnegative" CHECK ("unitPriceMinor" >= 0),
    ADD CONSTRAINT "Booking_totalPriceMatches" CHECK ("totalPriceMinor" = ("unitPriceMinor"::bigint * "ticketCount")),
    ADD CONSTRAINT "Booking_status_timestamps" CHECK (
        ("status" = 'CONFIRMED' AND "cancelledAt" IS NULL)
        OR ("status" = 'CANCELLED' AND "cancelledAt" IS NOT NULL AND "cancelledAt" >= "bookedAt")
    );

-- Active events are discovered by start time; archived rows stay out of the index.
CREATE INDEX "Event_startsAt_id_active_idx" ON "Event"("startsAt", "id") WHERE "deletedAt" IS NULL;
