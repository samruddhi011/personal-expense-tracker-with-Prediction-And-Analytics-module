import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { parseVoiceTranscript } from '../services/voiceParseService.js';

const router = Router();

const VALID_CATEGORIES = [
  'FOOD', 'TRANSPORT', 'RENT', 'ENTERTAINMENT', 'UTILITIES', 'HEALTH', 'SHOPPING', 'OTHER'
];

const transcriptSchema = z.object({
  transcriptText: z.string().min(3, 'Transcript is too short'),
  sttProvider: z.string().optional()
});

const confirmSchema = z.object({
  amountCents: z.number().int().positive(),
  description: z.string().min(1),
  category: z.enum(VALID_CATEGORIES),
  date: z.string().optional()
});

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

// Create session from browser speech transcript and parse draft fields
router.post('/sessions', requireAuth, async (req, res) => {
  try {
    const parsed = transcriptSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid transcript' });
    }

    const { transcriptText, sttProvider } = parsed.data;
    const draft = parseVoiceTranscript(transcriptText);

    const session = await prisma.voiceSession.create({
      data: {
        userId: req.user.id,
        transcriptText,
        sttProvider: sttProvider || 'browser-web-speech',
        status: draft.draftAmountCents ? 'AWAITING_CONFIRMATION' : 'PARSED',
        draftAmountCents: draft.draftAmountCents,
        draftDescription: draft.draftDescription,
        draftCategory: draft.draftCategory,
        draftDate: new Date(),
        aiConfidence: draft.aiConfidence,
        errorMessage: draft.error || null
      }
    });

    return res.status(201).json({ session, parseWarning: draft.error || null });
  } catch (error) {
    console.error('Voice session create error:', error);
    return res.status(500).json({ error: error.message || 'Failed to process voice entry' });
  }
});

router.get('/sessions/:id', requireAuth, async (req, res) => {
  const session = await prisma.voiceSession.findFirst({
    where: { id: req.params.id, userId: req.user.id }
  });
  if (!session) {
    return res.status(404).json({ error: 'Voice session not found' });
  }
  return res.json({ session });
});

// Confirm parsed voice draft and create expense
router.post('/sessions/:id/confirm', requireAuth, async (req, res) => {
  try {
    const session = await prisma.voiceSession.findFirst({
      where: { id: req.params.id, userId: req.user.id }
    });
    if (!session) {
      return res.status(404).json({ error: 'Voice session not found' });
    }
    if (session.status === 'CONFIRMED') {
      return res.status(400).json({ error: 'Voice session already confirmed' });
    }

    const body = confirmSchema.safeParse(req.body || {});
    if (!body.success) {
      return res.status(400).json({ error: body.error.issues[0]?.message || 'Invalid confirmation payload' });
    }

    const { amountCents, description, category, date } = body.data;
    const aiCategory = session.draftCategory;
    const categorySource = category === aiCategory ? 'AI' : 'USER';

    const expense = await prisma.$transaction(async (tx) => {
      const created = await tx.expense.create({
        data: {
          userId: req.user.id,
          amountCents,
          description: String(description).trim(),
          category,
          date: date ? new Date(date) : session.draftDate || new Date(),
          source: 'VOICE',
          voiceSessionId: session.id,
          aiSuggestedCategory: aiCategory,
          aiConfidence: session.aiConfidence,
          categorySource
        }
      });

      await tx.voiceSession.update({
        where: { id: session.id },
        data: {
          status: 'CONFIRMED',
          expenseId: created.id
        }
      });

      return created;
    });

    const monthTotal = await getMonthlyTotals(req.user.id);
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const exceeded = user?.monthlyLimit != null ? monthTotal > user.monthlyLimit : false;

    return res.status(201).json({
      expense,
      monthTotalCents: monthTotal,
      exceeded,
      source: 'VOICE'
    });
  } catch (error) {
    console.error('Voice confirm error:', error);
    return res.status(500).json({ error: error.message || 'Failed to confirm voice expense' });
  }
});

export default router;
