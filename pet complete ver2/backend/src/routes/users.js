import { Router } from 'express';
import { prisma } from '../prisma.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Get current user profile
router.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { id: true, email: true, name: true, monthlyLimit: true }
  });
  return res.json({ user });
});

// Update monthly limit (in cents)
router.put('/me/limit', requireAuth, async (req, res) => {
  const { monthlyLimitCents } = req.body || {};
  if (monthlyLimitCents != null && (!Number.isInteger(monthlyLimitCents) || monthlyLimitCents < 0)) {
    return res.status(400).json({ error: 'monthlyLimitCents must be a non-negative integer' });
  }
  const updated = await prisma.user.update({
    where: { id: req.user.id },
    data: { monthlyLimit: monthlyLimitCents ?? null },
    select: { id: true, email: true, name: true, monthlyLimit: true }
  });
  return res.json({ user: updated });
});

export default router;



