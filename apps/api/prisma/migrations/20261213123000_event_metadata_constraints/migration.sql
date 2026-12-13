-- Tighten the metadata checks added by the previous migration.
--
-- Applied as its own migration because editing an already-applied migration
-- changes its checksum on every environment that ran it.
ALTER TABLE "Event" DROP CONSTRAINT "Event_description_length";

ALTER TABLE "Event"
    ADD CONSTRAINT "Event_description_length" CHECK (
        "description" IS NULL
        OR (btrim("description") <> '' AND char_length("description") <= 2000)
    ),
    ADD CONSTRAINT "Event_coverImageUrl_length" CHECK (
        "coverImageUrl" IS NULL OR char_length("coverImageUrl") <= 2048
    );
