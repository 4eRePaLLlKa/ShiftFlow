CREATE TABLE "EmployeeProfile" (
  "userId" INTEGER PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "birthday" TEXT,
  "city" TEXT,
  "phone" TEXT,
  "photo" TEXT
);
