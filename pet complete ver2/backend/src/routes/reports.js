import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma.js';
import { requireAuth } from '../middleware/auth.js';
import {
  buildCsvReport,
  buildPdfReport,
  buildReportFileName,
  buildReportSummary,
  resolveReportPeriod
} from '../services/reportService.js';

const router = Router();

const generateSchema = z.object({
  type: z.enum(['MONTHLY', 'CUSTOM_RANGE']),
  format: z.enum(['CSV', 'PDF']),
  year: z.number().int().optional(),
  month: z.number().int().min(1).max(12).optional(),
  periodStart: z.string().optional(),
  periodEnd: z.string().optional()
});

async function loadReportData(userId, periodStart, periodEnd) {
  const [user, expenses] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.expense.findMany({
      where: {
        userId,
        date: { gte: periodStart, lt: periodEnd }
      },
      orderBy: { date: 'desc' }
    })
  ]);
  return { user, expenses };
}

// List generated report history
router.get('/', requireAuth, async (req, res) => {
  const reports = await prisma.report.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true,
      type: true,
      format: true,
      status: true,
      periodStart: true,
      periodEnd: true,
      fileName: true,
      title: true,
      metadata: true,
      createdAt: true
    }
  });
  return res.json({ reports });
});

// Generate and download report; saves metadata record
router.post('/generate', requireAuth, async (req, res) => {
  let reportRecord = null;
  try {
    const parsed = generateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid report request' });
    }

    const { type, format, year, month, periodStart, periodEnd } = parsed.data;
    if (type === 'MONTHLY' && (year == null || month == null)) {
      return res.status(400).json({ error: 'year and month are required for monthly reports' });
    }
    if (type === 'CUSTOM_RANGE' && (!periodStart || !periodEnd)) {
      return res.status(400).json({ error: 'periodStart and periodEnd are required for custom range reports' });
    }

    const period = resolveReportPeriod({ type, year, month, periodStart, periodEnd });
    const fileName = buildReportFileName({ format, periodStart: period.periodStart });

    reportRecord = await prisma.report.create({
      data: {
        userId: req.user.id,
        type,
        format,
        status: 'PENDING',
        periodStart: period.periodStart,
        periodEnd: period.periodEnd,
        fileName,
        title: period.title
      }
    });

    const { user, expenses } = await loadReportData(req.user.id, period.periodStart, period.periodEnd);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const summary = buildReportSummary({
      expenses,
      user,
      periodStart: period.periodStart,
      periodEnd: period.periodEnd
    });

    const payload = { user, expenses, summary, title: period.title };
    const buffer = format === 'PDF'
      ? await buildPdfReport(payload)
      : buildCsvReport(payload);

    await prisma.report.update({
      where: { id: reportRecord.id },
      data: {
        status: 'READY',
        metadata: summary
      }
    });

    const contentType = format === 'PDF' ? 'application/pdf' : 'text/csv';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('X-Report-Id', reportRecord.id);
    return res.send(buffer);
  } catch (error) {
    console.error('Report generate error:', error);
    if (reportRecord?.id) {
      await prisma.report.update({
        where: { id: reportRecord.id },
        data: { status: 'FAILED', errorMessage: error.message || 'Report generation failed' }
      }).catch(() => {});
    }
    return res.status(500).json({ error: error.message || 'Failed to generate report' });
  }
});

// Re-download a previously generated report by id
router.get('/:id/download', requireAuth, async (req, res) => {
  try {
    const report = await prisma.report.findFirst({
      where: { id: req.params.id, userId: req.user.id }
    });
    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }
    if (report.status === 'FAILED') {
      return res.status(400).json({ error: report.errorMessage || 'Report generation previously failed' });
    }

    const { user, expenses } = await loadReportData(req.user.id, report.periodStart, report.periodEnd);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const summary = buildReportSummary({
      expenses,
      user,
      periodStart: report.periodStart,
      periodEnd: report.periodEnd
    });

    const payload = { user, expenses, summary, title: report.title || 'Expense Report' };
    const buffer = report.format === 'PDF'
      ? await buildPdfReport(payload)
      : buildCsvReport(payload);

    const fileName = report.fileName || buildReportFileName({
      format: report.format,
      periodStart: report.periodStart
    });
    const contentType = report.format === 'PDF' ? 'application/pdf' : 'text/csv';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.send(buffer);
  } catch (error) {
    console.error('Report download error:', error);
    return res.status(500).json({ error: error.message || 'Failed to download report' });
  }
});

export default router;
