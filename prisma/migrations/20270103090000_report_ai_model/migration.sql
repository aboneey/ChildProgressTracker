-- Which AI model wrote the draft a report started from. Null for a draft the app wrote by its own rules.
ALTER TABLE "ProgressReport" ADD COLUMN "aiModel" TEXT;
