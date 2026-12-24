CREATE TABLE "ShiftTemplate" (
  "id" SERIAL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "startHour" INTEGER NOT NULL CHECK ("startHour" BETWEEN 0 AND 23),
  "duration" INTEGER NOT NULL CHECK ("duration" IN (8,12))
);
CREATE UNIQUE INDEX "ShiftTemplate_name_key" ON "ShiftTemplate"("name");
INSERT INTO "ShiftTemplate" ("name","startHour","duration") VALUES
('Ранкова',6,8),('Денна',14,8),('Нічна',22,8),
('Денна подовжена',8,12),('Нічна подовжена',20,12);
