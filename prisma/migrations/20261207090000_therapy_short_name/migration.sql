-- The label shown on the service chips in the children list, for example "OT" or "Behaviour".
-- Optional: the full name is shown when it is blank.
ALTER TABLE "Therapy" ADD COLUMN "shortName" TEXT;

-- Short names are unique ignoring case where present, and cannot be blank or padded.
CREATE UNIQUE INDEX "Therapy_shortName_lower_key" ON "Therapy" (lower("shortName")) WHERE "shortName" IS NOT NULL;
ALTER TABLE "Therapy" ADD CONSTRAINT "Therapy_shortName_clean" CHECK ("shortName" IS NULL OR ("shortName" = btrim("shortName") AND "shortName" <> ''));

-- The seeded therapies get the chip labels from the directory mockup. The seed only adds missing rows,
-- so existing databases are filled in here. An administrator's own value is never overwritten.
UPDATE "Therapy" AS t
SET "shortName" = v."shortName"
FROM (VALUES
    ('occupational-therapy', 'OT'),
    ('behaviour-therapy', 'Behaviour'),
    ('speech-therapy', 'Speech'),
    ('autism-therapy', 'Autism'),
    ('adl-training', 'ADL')
) AS v("key", "shortName")
WHERE t."key" = v."key" AND t."shortName" IS NULL;
