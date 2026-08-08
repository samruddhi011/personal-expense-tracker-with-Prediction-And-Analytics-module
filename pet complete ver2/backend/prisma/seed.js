import 'dotenv/config';
import { PrismaClient, Category } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

/** Low / mid / high spread for K-Means cold-start training (amounts in same units as app, e.g. cents) */
const KMEANS_DUMMY_USERS = [
  { email: 'kmseed-low-1@dummy.local', name: 'KM Seed Low 1', monthlyLimit: 18000, avgMonthlyExpense: 13000 },
  { email: 'kmseed-low-2@dummy.local', name: 'KM Seed Low 2', monthlyLimit: 22000, avgMonthlyExpense: 16000 },
  { email: 'kmseed-low-3@dummy.local', name: 'KM Seed Low 3', monthlyLimit: 28000, avgMonthlyExpense: 20000 },
  { email: 'kmseed-mid-1@dummy.local', name: 'KM Seed Mid 1', monthlyLimit: 35000, avgMonthlyExpense: 24000 },
  { email: 'kmseed-mid-2@dummy.local', name: 'KM Seed Mid 2', monthlyLimit: 45000, avgMonthlyExpense: 30000 },
  { email: 'kmseed-mid-3@dummy.local', name: 'KM Seed Mid 3', monthlyLimit: 55000, avgMonthlyExpense: 36000 },
  { email: 'kmseed-mid-4@dummy.local', name: 'KM Seed Mid 4', monthlyLimit: 50000, avgMonthlyExpense: 32000 },
  { email: 'kmseed-upper-1@dummy.local', name: 'KM Seed Upper 1', monthlyLimit: 65000, avgMonthlyExpense: 42000 },
  { email: 'kmseed-upper-2@dummy.local', name: 'KM Seed Upper 2', monthlyLimit: 75000, avgMonthlyExpense: 50000 },
  { email: 'kmseed-upper-3@dummy.local', name: 'KM Seed Upper 3', monthlyLimit: 85000, avgMonthlyExpense: 58000 },
  { email: 'kmseed-high-1@dummy.local', name: 'KM Seed High 1', monthlyLimit: 95000, avgMonthlyExpense: 65000 },
  { email: 'kmseed-high-2@dummy.local', name: 'KM Seed High 2', monthlyLimit: 110000, avgMonthlyExpense: 75000 },
  { email: 'kmseed-high-3@dummy.local', name: 'KM Seed High 3', monthlyLimit: 130000, avgMonthlyExpense: 90000 },
  { email: 'kmseed-low-4@dummy.local', name: 'KM Seed Low 4', monthlyLimit: 20000, avgMonthlyExpense: 15000 },
  { email: 'kmseed-low-5@dummy.local', name: 'KM Seed Low 5', monthlyLimit: 25000, avgMonthlyExpense: 18000 },
  { email: 'kmseed-mid-5@dummy.local', name: 'KM Seed Mid 5', monthlyLimit: 40000, avgMonthlyExpense: 27000 },
  { email: 'kmseed-upper-4@dummy.local', name: 'KM Seed Upper 4', monthlyLimit: 70000, avgMonthlyExpense: 46000 },
  { email: 'kmseed-upper-5@dummy.local', name: 'KM Seed Upper 5', monthlyLimit: 80000, avgMonthlyExpense: 55000 },
  { email: 'kmseed-high-4@dummy.local', name: 'KM Seed High 4', monthlyLimit: 100000, avgMonthlyExpense: 70000 },
  { email: 'kmseed-high-5@dummy.local', name: 'KM Seed High 5', monthlyLimit: 120000, avgMonthlyExpense: 82000 }
];

async function main() {
  const email = 'demo@example.com';
  const existing = await prisma.user.findUnique({ where: { email } });
  if (!existing) {
    const user = await prisma.user.create({
      data: {
        email,
        name: 'Demo User',
        passwordHash: await bcrypt.hash('password123', 10),
        monthlyLimit: 100000
      }
    });
    await prisma.expense.createMany({
      data: [
        { userId: user.id, amountCents: 2500, description: 'Coffee', category: Category.FOOD },
        { userId: user.id, amountCents: 12000, description: 'Groceries', category: Category.FOOD },
        { userId: user.id, amountCents: 3000, description: 'Bus pass', category: Category.TRANSPORT }
      ]
    });
    // eslint-disable-next-line no-console
    console.log('Seeded demo user and expenses.');
  } else {
    // eslint-disable-next-line no-console
    console.log('Demo user already exists.');
  }

  const passwordHash = await bcrypt.hash('KmeansSeed#2026', 10);
  const { count } = await prisma.user.createMany({
    data: KMEANS_DUMMY_USERS.map((u) => ({
      email: u.email,
      name: u.name,
      passwordHash,
      monthlyLimit: u.monthlyLimit,
      avgMonthlyExpense: u.avgMonthlyExpense
    })),
    skipDuplicates: true
  });
  // eslint-disable-next-line no-console
  console.log('K-Means dummy users inserted (skipDuplicates):', count);
}

main().finally(async () => {
  await prisma.$disconnect();
});
