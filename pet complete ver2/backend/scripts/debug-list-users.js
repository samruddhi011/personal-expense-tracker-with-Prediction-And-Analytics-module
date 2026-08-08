import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const users = await prisma.user.findMany({
  select: { email: true, emailVerified: true },
  orderBy: { createdAt: 'desc' },
  take: 50
});

console.log(users);

await prisma.$disconnect();
