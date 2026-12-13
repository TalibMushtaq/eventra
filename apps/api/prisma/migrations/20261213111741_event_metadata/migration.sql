-- AlterTable
-- Additive only: existing rows keep every current column and receive the
-- empty gallery default below.
ALTER TABLE "Event"
    ADD COLUMN "coverImageUrl" TEXT,
    ADD COLUMN "description" TEXT,
    ADD COLUMN "galleryImageUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "latitude" DOUBLE PRECISION,
    ADD COLUMN "longitude" DOUBLE PRECISION;

-- Eventra metadata constraints (an extension beyond the original assessment).
ALTER TABLE "Event"
    ADD CONSTRAINT "Event_description_length" CHECK (
        "description" IS NULL OR char_length("description") BETWEEN 1 AND 2000
    ),
    ADD CONSTRAINT "Event_latitude_range" CHECK (
        "latitude" IS NULL OR ("latitude" >= -90 AND "latitude" <= 90)
    ),
    ADD CONSTRAINT "Event_longitude_range" CHECK (
        "longitude" IS NULL OR ("longitude" >= -180 AND "longitude" <= 180)
    ),
    -- Coordinates are published together or not at all.
    ADD CONSTRAINT "Event_coordinates_paired" CHECK (
        ("latitude" IS NULL) = ("longitude" IS NULL)
    ),
    ADD CONSTRAINT "Event_gallery_size" CHECK (
        cardinality("galleryImageUrls") <= 8
    );
