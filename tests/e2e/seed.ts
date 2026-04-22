import { PrismaClient } from "../../src/generated/prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";

async function seed() {
  const adapter = new PrismaLibSql({
    url: process.env.DATABASE_URL ?? "file:./prisma/test.db",
  });
  const db = new PrismaClient({ adapter });

  // Upsert test user so seed is idempotent
  await db.user.upsert({
    where: { email: "test@papertrade.dev" },
    update: { balance: 10000 },
    create: {
      id: "test-user-id",
      email: "test@papertrade.dev",
      name: "Test User",
      balance: 10000,
    },
  });

  // Clean up any leftover test data from prior runs
  await db.portfolio.deleteMany({ where: { userId: "test-user-id" } });
  await db.transaction.deleteMany({ where: { userId: "test-user-id" } });

  await db.$disconnect();
  console.log("✅ Test DB seeded");
}

seed().catch((e) => { console.error(e); process.exit(1); });
