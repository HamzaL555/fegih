DROP INDEX "DailyInfo_day_key";
ALTER TABLE "DailyInfo" ALTER COLUMN "day" DROP NOT NULL;
