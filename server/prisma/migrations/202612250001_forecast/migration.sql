CREATE TABLE "HourlyOrder" (
  "demo" BOOLEAN NOT NULL DEFAULT false,
  "date" TEXT NOT NULL,
  "hour" INTEGER NOT NULL CHECK ("hour" BETWEEN 0 AND 23),
  "orders" INTEGER NOT NULL CHECK ("orders" >= 0),
  PRIMARY KEY ("demo", "date", "hour")
);
CREATE TABLE "ForecastSetting" (
  "id" INTEGER PRIMARY KEY DEFAULT 1,
  "productivity" INTEGER NOT NULL DEFAULT 10 CHECK ("productivity" > 0)
);
