import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const email = 'samruddhipatil042@gmail.com';
const password = 'StrongPass@123';

const passwordHash = await bcrypt.hash(password, 10);

await prisma.user.update({
  where: { email },
  data: {
    passwordHash,
    emailVerified: true
  }
});

console.log(`Reset successful for ${email}`);
console.log(`Use password: ${password}`);

await prisma.$disconnect();
