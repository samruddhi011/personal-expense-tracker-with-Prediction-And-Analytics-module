import { prisma } from '../prisma.js';

const MIN_MONTHS_FOR_PREDICTION = 3;
const MIN_MONTHS_FOR_CONFIDENCE = 6;

function getMonthStartUTC(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0));
}

function getMonthBounds(year, monthIndex) {
  const start = getMonthStartUTC(year, monthIndex);
  const end = getMonthStartUTC(year, monthIndex + 1);
  return { start, end };
}

function ymKey(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function monthsBack(n) {
  const now = new Date();
  const list = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    list.push({ year: d.getUTCFullYear(), month: d.getUTCMonth(), key: ymKey(d) });
  }
  return list;
}

function linearRegressionPredict(series) {
  const values = series.filter((v) => Number.isFinite(v));
  if (values.length < 2) {
    return {
      prediction: values[0] ?? 0,
      slope: 0,
      intercept: values[0] ?? 0,
      rSquared: null,
      standardError: null,
      confidence: 'insufficient_data'
    };
  }
  
  const n = values.length;
  const xs = values.map((_, idx) => idx);
  const sumX = xs.reduce((a, b) => a + b, 0);
  const sumY = values.reduce((a, b) => a + b, 0);
  const sumXX = xs.reduce((a, b) => a + b * b, 0);
  const sumXY = values.reduce((acc, y, idx) => acc + xs[idx] * y, 0);
  const denom = n * sumXX - sumX * sumX;
  
  if (denom === 0) {
    return {
      prediction: values[n - 1],
      slope: 0,
      intercept: values[n - 1],
      rSquared: null,
      standardError: null,
      confidence: 'insufficient_variance'
    };
  }
  
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  const predictions = xs.map((x) => intercept + slope * x);
  const meanY = sumY / n;
  const ssTot = values.reduce((acc, y) => acc + Math.pow(y - meanY, 2), 0);
  const ssRes = values.reduce((acc, y, idx) => acc + Math.pow(y - predictions[idx], 2), 0);
  const rSquared = ssTot === 0 ? null : Math.max(0, 1 - ssRes / ssTot);
  const standardError = n > 2 ? Math.sqrt(ssRes / (n - 2)) : null;
  const nextX = n;
  const nextPred = intercept + slope * nextX;
  
  // Determine confidence level based on data points and R²
  let confidence;
  if (n >= MIN_MONTHS_FOR_CONFIDENCE && rSquared !== null && rSquared > 0.7) {
    confidence = 'high';
  } else if (n >= MIN_MONTHS_FOR_PREDICTION && rSquared !== null && rSquared > 0.5) {
    confidence = 'medium';
  } else if (n >= MIN_MONTHS_FOR_PREDICTION) {
    confidence = 'low';
  } else {
    confidence = 'insufficient_data';
  }
  
  return {
    prediction: Math.max(nextPred, 0),
    slope,
    intercept,
    rSquared,
    standardError,
    confidence
  };
}

export async function getNextMonthPrediction(userId) {
  const now = new Date();
  const historyMonths = monthsBack(12);
  const oldest = getMonthStartUTC(historyMonths[0].year, historyMonths[0].month);
  const newestEnd = getMonthStartUTC(historyMonths[historyMonths.length - 1].year, historyMonths[historyMonths.length - 1].month + 1);
  
  // Get historical expenses
  const historicalExpenses = await prisma.expense.findMany({
    where: { userId, date: { gte: oldest, lt: newestEnd } },
    select: { amountCents: true, date: true }
  });
  
  // Build monthly totals
  const historyMap = new Map(historyMonths.map((m) => [m.key, 0]));
  for (const e of historicalExpenses) {
    const d = new Date(e.date);
    const key = ymKey(getMonthStartUTC(d.getUTCFullYear(), d.getUTCMonth()));
    if (historyMap.has(key)) {
      historyMap.set(key, historyMap.get(key) + e.amountCents);
    }
  }
  
  const history = historyMonths.map((m) => ({
    ym: m.key,
    totalCents: historyMap.get(m.key) || 0
  }));
  
  // Exclude current month (incomplete) from regression
  const currentMonthKey = ymKey(getMonthStartUTC(now.getUTCFullYear(), now.getUTCMonth()));
  const historicalMonthsForRegression = history.filter((h) => {
    return h.ym !== currentMonthKey && h.totalCents > 0;
  });
  
  const monthlyTotals = historicalMonthsForRegression.map((h) => h.totalCents);
  const regression = linearRegressionPredict(monthlyTotals);
  
  // Get user's monthly limit for context
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { monthlyLimit: true }
  });
  const monthlyLimitCents = user?.monthlyLimit ?? null;
  
  // Calculate if prediction exceeds limit
  const exceedsLimit = monthlyLimitCents !== null && regression.prediction > monthlyLimitCents;
  const overByCents = exceedsLimit ? regression.prediction - monthlyLimitCents : null;
  
  return {
    hasEnoughData: regression.confidence !== 'insufficient_data',
    confidence: regression.confidence,
    dataPoints: monthlyTotals.length,
    prediction: {
      nextMonthTotalCents: Math.round(regression.prediction),
      monthlyLimitCents,
      exceedsLimit,
      overByCents,
      regression: {
        slope: Number(regression.slope?.toFixed(2) ?? 0),
        intercept: Number(regression.intercept?.toFixed(2) ?? 0),
        rSquared: regression.rSquared != null ? Number(regression.rSquared.toFixed(3)) : null,
        standardErrorCents: regression.standardError != null ? Math.round(regression.standardError) : null
      }
    },
    historicalData: history
  };
}
