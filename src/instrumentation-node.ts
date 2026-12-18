import { schedulerEnabled, schedulerIntervalMs } from "@/backend/campusbridge/config";
import { getDb } from "@/backend/campusbridge/db";
import { startBackgroundScheduler } from "@/backend/campusbridge/scheduler";

if (schedulerEnabled()) {
  startBackgroundScheduler(getDb, schedulerIntervalMs());
}
