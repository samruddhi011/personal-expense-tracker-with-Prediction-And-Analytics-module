import { Router } from 'express';
import { prisma } from '../prisma.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function getMonthStartUTC(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0));
}

function getMonthBounds(year, monthIndex) {
  const start = getMonthStartUTC(year, monthIndex);
  const end = getMonthStartUTC(year, monthIndex + 1);
  return { start, end };
}

function getCurrentMonthBounds() {
  const now = new Date();
  return getMonthBounds(now.getUTCFullYear(), now.getUTCMonth());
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

function safeRoundCents(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

function linearRegressionPredict(series) {
  const values = series.filter((v) => Number.isFinite(v));
  if (values.length < 2) {
    return {
      prediction: values[0] ?? 0,
      slope: 0,
      intercept: values[0] ?? 0,
      rSquared: null,
      standardError: null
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
      standardError: null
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
  return {
    prediction: Math.max(nextPred, 0),
    slope,
    intercept,
    rSquared,
    standardError
  };
}

function projectCurrentMonth(currentMonthExpenses, now, historicalMonthlyTotals, monthlyLimitCents) {
  if (!currentMonthExpenses.length) {
    return { totalCentsSoFar: 0, projectedTotalCents: 0, daysObserved: 0, daysInMonth: 0 };
  }
  const totalCentsSoFar = currentMonthExpenses.reduce((acc, e) => acc + e.amountCents, 0);
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const daysObserved = now.getUTCDate();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  
  if (daysObserved <= 0 || !Number.isFinite(daysObserved) || daysInMonth === 0) {
    return { totalCentsSoFar, projectedTotalCents: totalCentsSoFar, daysObserved, daysInMonth };
  }

  // Get historical monthly averages (excluding current month)
  const historicalMonths = historicalMonthlyTotals.filter((h) => h.totalCents > 0);
  const hasHistoricalData = historicalMonths.length > 0;
  
  let projectedTotalCents;
  
  if (!hasHistoricalData) {
    // First month user - use very conservative projection
    // Single large expenses (like rent) shouldn't be extrapolated as daily spending
    if (daysObserved < 7) {
      // Too early in the month - just use current spending, don't project
      projectedTotalCents = totalCentsSoFar;
    } else {
      // Use a conservative daily average
      const dailyAverage = totalCentsSoFar / daysObserved;
      // For first month, be very conservative - only project 1.5x of current spending max
      // This prevents wild extrapolations from single large expenses
      const conservativeMultiplier = Math.min(1.5, 1 + (daysInMonth - daysObserved) / daysObserved * 0.1);
      projectedTotalCents = totalCentsSoFar * conservativeMultiplier;
      
      // Cap projection at 2x the daily average * days in month (very conservative)
      // This prevents assuming a single large expense represents daily spending
      const maxFromDailyAverage = dailyAverage * daysInMonth * 0.5; // Use 50% of daily average projection
      projectedTotalCents = Math.min(projectedTotalCents, Math.max(totalCentsSoFar, maxFromDailyAverage));
    }
  } else {
    // Use historical average as baseline
    const historicalAvg = historicalMonths.reduce((sum, h) => sum + h.totalCents, 0) / historicalMonths.length;
    
    // Calculate current pace
    const dailyAverage = totalCentsSoFar / daysObserved;
    const paceProjection = dailyAverage * daysInMonth;
    
    // Weighted approach: 60% historical average, 40% current pace
    // This prevents wild swings from single large expenses
    projectedTotalCents = (historicalAvg * 0.6) + (paceProjection * 0.4);
    
    // If current spending is very low compared to historical, don't project too low
    // (might be early in the month)
    if (daysObserved < 7 && totalCentsSoFar < historicalAvg * 0.3) {
      projectedTotalCents = Math.max(projectedTotalCents, historicalAvg * 0.7);
    }
    
    // Ensure projection is at least current spending
    projectedTotalCents = Math.max(projectedTotalCents, totalCentsSoFar);
  }
  
  // Cap projection at monthly limit if set (with 10% buffer for safety)
  if (monthlyLimitCents != null) {
    projectedTotalCents = Math.min(projectedTotalCents, monthlyLimitCents * 1.1);
  }
  
  return { totalCentsSoFar, projectedTotalCents: Math.round(projectedTotalCents), daysObserved, daysInMonth };
}

function detectAnomalies(expenses) {
  if (!expenses.length) return [];
  const statsByCategory = new Map();
  for (const exp of expenses) {
    const entry = statsByCategory.get(exp.category) || { count: 0, sum: 0, sumSq: 0 };
    entry.count += 1;
    entry.sum += exp.amountCents;
    entry.sumSq += exp.amountCents * exp.amountCents;
    statsByCategory.set(exp.category, entry);
  }
  const anomalies = [];
  for (const exp of expenses) {
    const stats = statsByCategory.get(exp.category);
    if (!stats || stats.count < 5) continue; // need enough samples for stability
    const mean = stats.sum / stats.count;
    const variance = Math.max(0, stats.sumSq / stats.count - mean * mean);
    const stdDev = Math.sqrt(variance);
    if (stdDev === 0) continue;
    const zScore = (exp.amountCents - mean) / stdDev;
    if (zScore >= 2.5) {
      anomalies.push({
        id: exp.id,
        category: exp.category,
        description: exp.description,
        amountCents: exp.amountCents,
        date: exp.date,
        zScore
      });
    }
  }
  return anomalies
    .sort((a, b) => b.zScore - a.zScore)
    .slice(0, 5)
    .map((a) => ({
      ...a,
      zScore: Number(a.zScore.toFixed(2))
    }));
}

function buildSavingsSuggestions(params) {
  const {
    categoryTotals,
    monthTotalCents,
    currentProjection,
    nextMonthProjectionCents,
    monthlyLimitCents,
    overspends,
    history,
    anomalies
  } = params;

  const suggestions = [];
  const monthTotal = monthTotalCents ?? 0;
  const shareEntries = Object.entries(categoryTotals);

  if (monthlyLimitCents && currentProjection.projectedTotalCents > monthlyLimitCents) {
    const overAmount = currentProjection.projectedTotalCents - monthlyLimitCents;
    suggestions.push({
      type: 'limit_risk',
      priority: 'high',
      title: 'Projected to exceed monthly limit',
      detail: `Based on current pace you may overshoot your limit by ₹${(overAmount / 100).toFixed(2)}. Move discretionary spend to next month or set a weekly cap now.`,
      action: 'Consider lowering non-essential categories by 10% for the remainder of the month.'
    });
  }

  if (shareEntries.length && monthTotal > 0) {
    for (const [category, cents] of shareEntries) {
      const share = cents / monthTotal;
      if (share >= 0.35) {
        suggestions.push({
          type: 'category_focus',
          priority: 'medium',
          title: `High dependence on ${category}`,
          detail: `${(share * 100).toFixed(0)}% of this month's budget is going to ${category}. Split this into smaller sub-budgets and track weekly.`,
          action: `Cap ${category} at ₹${((monthTotal * 0.3) / 100).toFixed(2)} for the rest of the month.`
        });
      }
    }
  }

  if (overspends.length) {
    const mostOverspent = overspends[0];
    if (mostOverspent.deltaVsAvgCents > 0) {
      suggestions.push({
        type: 'trend_alert',
        priority: 'medium',
        title: `${mostOverspent.category} is trending above normal`,
        detail: `Spending is ₹${((mostOverspent.deltaVsAvgCents) / 100).toFixed(2)} higher than your 3-month average.`,
        action: 'Set an automated reminder before you make purchases in this category.'
      });
    }
  }

  if (history.length >= 3) {
    const recentGrowth = history.slice(-3).map((h) => h.totalCents);
    if (recentGrowth[2] > recentGrowth[1] && recentGrowth[1] > recentGrowth[0]) {
      suggestions.push({
        type: 'momentum',
        priority: 'medium',
        title: 'Spending momentum is rising',
        detail: 'Three consecutive months of higher spend detected. Pre-commit savings on payday to counteract the trend.',
        action: 'Automate a transfer to savings as soon as pay hits your account.'
      });
    }
  }

  if (anomalies.length) {
    const top = anomalies[0];
    suggestions.push({
      type: 'anomaly_followup',
      priority: 'high',
      title: 'Review unusual transaction',
      detail: `A recent ${top.category} expense of ₹${(top.amountCents / 100).toFixed(2)} looks atypical (z-score ${top.zScore}).`,
      action: 'Validate if this was expected. If not, dispute or adjust your recurring budget assumptions.'
    });
  }

  if (!suggestions.length && nextMonthProjectionCents < monthTotal) {
    suggestions.push({
      type: 'positive_reinforcement',
      priority: 'low',
      title: 'Trend improving',
      detail: 'Projected next month spending is lower than this month. Keep the same habits going!',
      action: 'Lock in gains by increasing automatic savings by 2-3%.'
    });
  }

  return suggestions;
}

router.get('/summary', requireAuth, async (req, res) => {
  const userId = req.user.id;
  const now = new Date();
  const { start, end } = getCurrentMonthBounds();

  // Current month detailed expenses
  const currentMonthExpenses = await prisma.expense.findMany({
    where: { userId, date: { gte: start, lt: end } },
    select: { id: true, amountCents: true, description: true, category: true, date: true }
  });
  const categoryTotals = currentMonthExpenses.reduce((acc, exp) => {
    acc[exp.category] = (acc[exp.category] ?? 0) + exp.amountCents;
    return acc;
  }, {});

  // Build last 12 months totals (including this month)
  const historyMonths = monthsBack(12);
  const oldest = getMonthStartUTC(historyMonths[0].year, historyMonths[0].month);
  const newestEnd = getMonthStartUTC(historyMonths[historyMonths.length - 1].year, historyMonths[historyMonths.length - 1].month + 1);
  const historicalExpenses = await prisma.expense.findMany({
    where: { userId, date: { gte: oldest, lt: newestEnd } },
    select: { amountCents: true, date: true }
  });
  const historyMap = new Map(historyMonths.map((m) => [m.key, 0]));
  for (const e of historicalExpenses) {
    const d = new Date(e.date);
    const key = ymKey(getMonthStartUTC(d.getUTCFullYear(), d.getUTCMonth()));
    if (historyMap.has(key)) {
      historyMap.set(key, historyMap.get(key) + e.amountCents);
    }
  }
  const history = historyMonths.map((m) => ({ ym: m.key, totalCents: historyMap.get(m.key) || 0 }));

  // Top overspends: compare current month category vs. average of previous 3 months for that category
  const prev3Start = getMonthStartUTC(start.getUTCFullYear(), start.getUTCMonth() - 3);
  const prev3 = await prisma.expense.groupBy({
    by: ['category'],
    _sum: { amountCents: true },
    where: { userId, date: { gte: prev3Start, lt: start } }
  });
  const prev3Avg = Object.fromEntries(prev3.map((g) => [g.category, Math.round((g._sum.amountCents ?? 0) / 3)]));
  const overs = Object.entries(categoryTotals).map(([cat, amt]) => {
    const avg = prev3Avg[cat] ?? 0;
    return { category: cat, amountCents: amt, avgCents: avg, deltaVsAvgCents: amt - avg };
  }).sort((a, b) => (b.deltaVsAvgCents) - (a.deltaVsAvgCents)).slice(0, 3);

  // Prediction for next month via linear regression over monthly totals
  // Exclude current month (incomplete) from regression
  const historicalMonthsForRegression = history.filter((h) => {
    const currentMonthKey = ymKey(getMonthStartUTC(now.getUTCFullYear(), now.getUTCMonth()));
    return h.ym !== currentMonthKey && h.totalCents > 0;
  });
  const monthlyTotals = historicalMonthsForRegression.map((h) => h.totalCents);
  const regression = linearRegressionPredict(monthlyTotals);
  
  // For first-time users (less than 2 months of data), use current month projection as next month estimate
  let nextMonthTotalCents;
  if (historicalMonthsForRegression.length < 2) {
    // Will use current month projection after it's calculated
    nextMonthTotalCents = 0; // Will be set below
  } else {
    nextMonthTotalCents = safeRoundCents(regression.prediction);
  }

  // Fetch user limit for savings alerts
  const user = await prisma.user.findUnique({ where: { id: userId } });
  const monthlyLimitCents = user?.monthlyLimit ?? null;

  // Current month projection using daily pace and historical data
  // Exclude current month from historical data for projection
  const historicalForProjection = history.filter((h) => {
    const currentMonthKey = ymKey(getMonthStartUTC(now.getUTCFullYear(), now.getUTCMonth()));
    return h.ym !== currentMonthKey && h.totalCents > 0;
  });
  const currentProjection = projectCurrentMonth(currentMonthExpenses, now, historicalForProjection, monthlyLimitCents);
  
  // For first-time users, use current month projection as next month estimate
  if (historicalMonthsForRegression.length < 2) {
    nextMonthTotalCents = currentProjection.projectedTotalCents;
  }

  // Anomaly detection on last 90 days
  const anomaliesWindowStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  anomaliesWindowStart.setUTCDate(anomaliesWindowStart.getUTCDate() - 90);
  const recentDetailedExpenses = await prisma.expense.findMany({
    where: { userId, date: { gte: anomaliesWindowStart, lt: end } },
    select: { id: true, amountCents: true, description: true, category: true, date: true }
  });
  const anomalies = detectAnomalies(recentDetailedExpenses);

  // Savings suggestions powered by multiple signals
  const monthTotalCents = currentProjection.totalCentsSoFar;
  const suggestions = buildSavingsSuggestions({
    categoryTotals,
    monthTotalCents,
    currentProjection: currentProjection,
    nextMonthProjectionCents: nextMonthTotalCents,
    monthlyLimitCents,
    overspends: overs,
    history,
    anomalies
  });

  // Summaries for quick glance
  const oversSummary = overs.length
    ? `Top pressures: ${overs.map((o) => `${o.category} (+₹${(Math.max(o.deltaVsAvgCents, 0) / 100).toFixed(2)} vs avg)`).join(', ')}.`
    : 'No categories above recent averages.';
  const predictionSummary = `Projected current month: ₹${((currentProjection.projectedTotalCents ?? 0) / 100).toFixed(2)}. Next month forecast: ₹${(nextMonthTotalCents / 100).toFixed(2)} (linear regression).`;
  const suggestionsSummary = suggestions.length
    ? `${suggestions.length} personalised savings ideas generated.`
    : 'Spending looks steady—no urgent actions suggested.';
  const anomalySummary = anomalies.length
    ? `${anomalies.length} outlier expense${anomalies.length > 1 ? 's' : ''} flagged for review.`
    : 'No unusual expenses detected in the last 90 days.';

  return res.json({
    topOverspends: overs,
    categoryTotalsCents: categoryTotals,
    history,
    prediction: {
      method: 'linear_regression',
      nextMonthTotalCents,
      regression: {
        slope: Number(regression.slope?.toFixed(2) ?? 0),
        intercept: Number(regression.intercept?.toFixed(2) ?? 0),
        rSquared: regression.rSquared != null ? Number(regression.rSquared.toFixed(3)) : null,
        standardErrorCents: regression.standardError != null ? Math.round(regression.standardError) : null
      },
      currentMonth: {
        totalCentsSoFar: currentProjection.totalCentsSoFar,
        projectedTotalCents: currentProjection.projectedTotalCents,
        daysObserved: currentProjection.daysObserved,
        daysInMonth: currentProjection.daysInMonth
      }
    },
    anomalies,
    summaries: {
      overspends: oversSummary,
      prediction: predictionSummary,
      suggestions: suggestionsSummary,
      anomalies: anomalySummary
    },
    suggestions
  });
});

export default router;
