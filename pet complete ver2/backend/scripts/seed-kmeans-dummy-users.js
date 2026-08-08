/**
 * Optional: seeds legacy @coldstart.test dummies using User.avgMonthlyExpense (no Expense rows required).
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const DATASET = [
  [18000, 13000],
  [20000, 15000],
  [22000, 16000],
  [25000, 18000],
  [28000, 20000],
  [35000, 24000],
  [40000, 27000],
  [45000, 30000],
  [50000, 32000],
  [55000, 36000],
  [65000, 42000],
  [70000, 46000],
  [75000, 50000],
  [80000, 55000],
  [85000, 58000],
  [95000, 65000],
  [100000, 70000],
  [110000, 75000],
  [120000, 82000],
  [130000, 90000]
];

async function main() {
  const passwordHash = await bcrypt.hash('KmeansTest#1', 10);
  let created = 0;
  let skipped = 0;

  for (let i = 0; i < DATASET.length; i++) {
    const [monthlyLimit, avgMonthlyExpense] = DATASET[i];
    const email = `kmeans-dummy-${i + 1}@coldstart.test`;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      skipped++;
      continue;
    }

    await prisma.user.create({
      data: {
        email,
        name: `K-Means Dummy ${i + 1}`,
        passwordHash,
        monthlyLimit,
        avgMonthlyExpense
      }
    });
    created++;
  }

  console.log('[seed-kmeans-dummy-users] done', { created, skipped, total: DATASET.length });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
