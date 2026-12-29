ALTER TABLE "ForecastSetting" ADD COLUMN "config" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "ShiftTemplate" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true, ADD COLUMN "archived" BOOLEAN NOT NULL DEFAULT false;
DROP INDEX "ShiftTemplate_name_key";
CREATE UNIQUE INDEX "current_shift_name" ON "ShiftTemplate" (lower("name")) WHERE NOT "archived";
