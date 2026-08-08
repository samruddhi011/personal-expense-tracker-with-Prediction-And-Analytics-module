import {
  buildCsvReport,
  buildReportSummary,
  resolveReportPeriod
} from '../src/services/reportService.js';

const period = resolveReportPeriod({ type: 'MONTHLY', year: 2026, month: 5 });
const expenses = [
  {
    date: new Date('2026-05-10'),
    description: 'Lunch',
    category: 'FOOD',
    amountCents: 25000,
    source: 'MANUAL'
  }
];
const user = { name: 'Test User', email: 'test@example.com', monthlyLimit: 500000 };
const summary = buildReportSummary({
  expenses,
  user,
  periodStart: period.periodStart,
  periodEnd: period.periodEnd
});
const csv = buildCsvReport({ user, expenses, summary, title: period.title });
console.log('Period:', period);
console.log('Summary total:', summary.totalFormatted);
console.log('CSV lines:', csv.toString('utf8').split('\n').length);
