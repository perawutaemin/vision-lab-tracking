-- Per-user "clear notifications"
ALTER TABLE "User" ADD COLUMN "notificationsClearedAt" TIMESTAMP(3);
