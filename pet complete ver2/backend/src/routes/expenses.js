import { Router } from 'express';
import { prisma } from '../prisma.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function getCurrentMonthBounds() {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0));
  return { start, end: nextMonth };
}

async function getMonthlyTotals(userId) {
  const { start, end } = getCurrentMonthBounds();
  const aggregate = await prisma.expense.aggregate({
    _sum: { amountCents: true },
    where: { userId, date: { gte: start, lt: end } }
  });
  return aggregate._sum.amountCents ?? 0;
}

// Create expense
router.post('/', requireAuth, async (req, res) => {
  const { amountCents, description, category, date } = req.body || {};
  if (!Number.isInteger(amountCents) || amountCents <= 0 || !description || !category) {
    return res.status(400).json({ error: 'Invalid payload' });
  }
  const created = await prisma.expense.create({
    data: {
      userId: req.user.id,
      amountCents,
      description,
      category,
      date: date ? new Date(date) : undefined
    }
  });
  const monthTotal = await getMonthlyTotals(req.user.id);
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  const exceeded = user?.monthlyLimit != null ? monthTotal > user.monthlyLimit : false;
  return res.status(201).json({ expense: created, monthTotalCents: monthTotal, exceeded });
});

// List expenses (current month by default)
router.get('/', requireAuth, async (req, res) => {
  const { start, end } = getCurrentMonthBounds();
  const expenses = await prisma.expense.findMany({
    where: {
      userId: req.user.id,
      date: { gte: start, lt: end }
    },
    orderBy: { date: 'desc' }
  });
  return res.json({ expenses });
});

// Summary: totals by category + month total + limit status
router.get('/summary', requireAuth, async (req, res) => {
  const { start, end } = getCurrentMonthBounds();
  const grouped = await prisma.expense.groupBy({
    by: ['category'],
    _sum: { amountCents: true },
    where: { userId: req.user.id, date: { gte: start, lt: end } }
  });
  const monthTotal = grouped.reduce((acc, g) => acc + (g._sum.amountCents ?? 0), 0);
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  const limitCents = user?.monthlyLimit ?? null;
  const exceeded = limitCents != null ? monthTotal > limitCents : false;
  const categories = Object.fromEntries(
    grouped.map(g => [g.category, g._sum.amountCents ?? 0])
  );
  return res.json({
    monthTotalCents: monthTotal,
    monthlyLimitCents: limitCents,
    exceeded,
    categories
  });
});

// Delete expense
router.delete('/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  const exp = await prisma.expense.findUnique({ where: { id } });
  if (!exp || exp.userId !== req.user.id) {
    return res.status(404).json({ error: 'Not found' });
  }
  await prisma.expense.delete({ where: { id } });
  const monthTotal = await getMonthlyTotals(req.user.id);
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  const exceeded = user?.monthlyLimit != null ? monthTotal > user.monthlyLimit : false;
  return res.json({ ok: true, monthTotalCents: monthTotal, exceeded });
});

export default router;



