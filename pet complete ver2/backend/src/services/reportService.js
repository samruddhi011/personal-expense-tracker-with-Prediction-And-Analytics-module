import PDFDocument from 'pdfkit';

export function getMonthBounds(year, monthIndex) {
  const start = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0));
  const end = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0));
  return { start, end };
}

export function resolveReportPeriod({ type, year, month, periodStart, periodEnd }) {
  if (type === 'MONTHLY') {
    const y = Number(year);
    const m = Number(month) - 1;
    if (!Number.isInteger(y) || !Number.isInteger(m) || m < 0 || m > 11) {
      throw new Error('Invalid year or month for monthly report');
    }
    const bounds = getMonthBounds(y, m);
    return {
      periodStart: bounds.start,
      periodEnd: bounds.end,
      title: `Monthly Report ${y}-${String(month).padStart(2, '0')}`
    };
  }

  const startRaw = new Date(periodStart);
  const endRaw = new Date(periodEnd);
  if (Number.isNaN(startRaw.getTime()) || Number.isNaN(endRaw.getTime())) {
    throw new Error('Invalid custom date range');
  }
  const start = new Date(Date.UTC(startRaw.getUTCFullYear(), startRaw.getUTCMonth(), startRaw.getUTCDate(), 0, 0, 0));
  const end = new Date(Date.UTC(endRaw.getUTCFullYear(), endRaw.getUTCMonth(), endRaw.getUTCDate() + 1, 0, 0, 0));
  if (start >= end) {
    throw new Error('Invalid custom date range');
  }
  const endLabel = new Date(Date.UTC(endRaw.getUTCFullYear(), endRaw.getUTCMonth(), endRaw.getUTCDate(), 0, 0, 0));
  return {
    periodStart: start,
    periodEnd: end,
    title: `Expense Report ${formatDate(start)} to ${formatDate(endLabel)}`
  };
}

export function formatInr(cents) {
  return `₹${(cents / 100).toFixed(2)}`;
}

export function formatDate(date) {
  return new Date(date).toISOString().slice(0, 10);
}

function escapeCsv(value) {
  const text = String(value ?? '');
  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildReportSummary({ expenses, user, periodStart, periodEnd }) {
  const categories = {};
  let totalCents = 0;
  const bySource = { MANUAL: 0, VOICE: 0 };

  for (const expense of expenses) {
    totalCents += expense.amountCents;
    categories[expense.category] = (categories[expense.category] || 0) + expense.amountCents;
    const source = expense.source || 'MANUAL';
    bySource[source] = (bySource[source] || 0) + expense.amountCents;
  }

  const limitCents = user?.monthlyLimit ?? null;
  const exceeded = limitCents != null ? totalCents > limitCents : false;

  return {
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    expenseCount: expenses.length,
    totalCents,
    totalFormatted: formatInr(totalCents),
    monthlyLimitCents: limitCents,
    monthlyLimitFormatted: limitCents != null ? formatInr(limitCents) : null,
    exceeded,
    categories,
    bySource,
    generatedAt: new Date().toISOString()
  };
}

export function buildCsvReport({ user, expenses, summary, title }) {
  const lines = [];
  lines.push('Expense Tracker Report');
  lines.push(`Title,${escapeCsv(title)}`);
  lines.push(`User,${escapeCsv(user.name)}`);
  lines.push(`Email,${escapeCsv(user.email)}`);
  lines.push(`Period Start,${formatDate(summary.periodStart)}`);
  lines.push(`Period End,${formatDate(summary.periodEnd)}`);
  lines.push(`Total Expenses,${summary.expenseCount}`);
  lines.push(`Total Amount,${summary.totalFormatted}`);
  if (summary.monthlyLimitFormatted) {
    lines.push(`Monthly Limit,${summary.monthlyLimitFormatted}`);
    lines.push(`Limit Exceeded,${summary.exceeded ? 'Yes' : 'No'}`);
  }
  lines.push('');
  lines.push('Category Breakdown');
  lines.push('Category,Amount');
  for (const [category, cents] of Object.entries(summary.categories).sort((a, b) => b[1] - a[1])) {
    lines.push(`${category},${formatInr(cents)}`);
  }
  lines.push('');
  lines.push('Expenses');
  lines.push('Date,Description,Category,Source,Amount');
  for (const e of expenses) {
    lines.push([
      formatDate(e.date),
      escapeCsv(e.description),
      e.category,
      e.source || 'MANUAL',
      formatInr(e.amountCents)
    ].join(','));
  }
  return Buffer.from(lines.join('\n'), 'utf8');
}

export function buildPdfReport({ user, expenses, summary, title }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(20).text('Expense Tracker Report', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(12).text(title, { align: 'center' });
    doc.moveDown(1);

    doc.fontSize(11);
    doc.text(`User: ${user.name}`);
    doc.text(`Email: ${user.email}`);
    doc.text(`Period: ${formatDate(summary.periodStart)} to ${formatDate(summary.periodEnd)}`);
    doc.text(`Generated: ${new Date(summary.generatedAt).toLocaleString()}`);
    doc.moveDown(0.5);

    doc.font('Helvetica-Bold').text('Summary');
    doc.font('Helvetica');
    doc.text(`Total expenses: ${summary.expenseCount}`);
    doc.text(`Total amount: ${summary.totalFormatted}`);
    if (summary.monthlyLimitFormatted) {
      doc.text(`Monthly limit: ${summary.monthlyLimitFormatted}`);
      doc.text(`Status: ${summary.exceeded ? 'Exceeded' : 'Within limit'}`);
    }
    doc.moveDown(0.5);

    doc.font('Helvetica-Bold').text('Category breakdown');
    doc.font('Helvetica');
    const categoryEntries = Object.entries(summary.categories).sort((a, b) => b[1] - a[1]);
    if (categoryEntries.length === 0) {
      doc.text('No category data');
    } else {
      for (const [category, cents] of categoryEntries) {
        doc.text(`${category}: ${formatInr(cents)}`);
      }
    }
    doc.moveDown(0.5);

    doc.font('Helvetica-Bold').text('Expense details');
    doc.font('Helvetica');
    if (expenses.length === 0) {
      doc.text('No expenses in this period.');
    } else {
      for (const e of expenses) {
        doc.text(
          `${formatDate(e.date)} | ${e.category} | ${formatInr(e.amountCents)} | ${e.description} (${e.source || 'MANUAL'})`
        );
      }
    }

    doc.end();
  });
}

export function buildReportFileName({ format, periodStart }) {
  const stamp = formatDate(periodStart).replace(/-/g, '');
  const ext = format === 'PDF' ? 'pdf' : 'csv';
  return `expense-report-${stamp}.${ext}`;
}
