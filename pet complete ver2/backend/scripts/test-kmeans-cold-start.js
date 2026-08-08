/**
 * Cold-start K-Means test (no per-user history required for prediction API).
 * Trains from DB: users with monthlyLimit + avgMonthlyExpense on User.
 *
 * Uses ONLY emails ending in @coldstart.test so other seeded/demo users do not skew centroids.
 * Production service still uses all valid users in DB.
 *
 * Run after: node scripts/seed-kmeans-dummy-users.js
 */
import 'dotenv/config';
import { kmeans } from 'ml-kmeans';
import { PrismaClient } from '@prisma/client';
import { predictExpenseUsingKMeans } from '../src/services/kmeansService.js';

const prisma = new PrismaClient();

const TEST_LIMITS = [23000, 48000, 90000];
const DUMMY_EMAIL_SUFFIX = '@coldstart.test';
const MIN_FOR_KMEANS = 5;

/** Same shape as kmeansService, restricted to synthetic dummy users */
async function fetchDatasetDummyOnly() {
  const rows = await prisma.user.findMany({
    where: { email: { endsWith: DUMMY_EMAIL_SUFFIX } },
    select: { monthlyLimit: true, avgMonthlyExpense: true }
  });

  return rows
    .map((row) => [Number(row.monthlyLimit), Number(row.avgMonthlyExpense)])
    .filter(([limit, exp]) => Number.isFinite(limit) && Number.isFinite(exp) && limit > 0 && exp > 0);
}

function trainKMeansOnce(dataset) {
  if (!dataset.length) {
    return { centroids: null, fallbackAverage: 0, k: 0, iterations: 0, converged: false };
  }
  const fallbackAverage = Math.round(dataset.reduce((s, [, e]) => s + e, 0) / dataset.length);
  if (dataset.length < MIN_FOR_KMEANS) {
    return { centroids: null, fallbackAverage, k: 0, iterations: 0, converged: false };
  }
  const k = Math.min(3, dataset.length);
  const result = kmeans(dataset, k, { seed: 42 });
  return {
    centroids: result.centroids,
    fallbackAverage,
    k,
    iterations: result.iterations,
    converged: result.converged
  };
}

/** Same rule as kmeansService: nearest centroid by monthlyLimit (dim 0), predict expense (dim 1). */
function predictFromModel(monthlyLimit, model) {
  const { centroids, fallbackAverage } = model;
  if (!centroids || monthlyLimit == null || !Number.isFinite(monthlyLimit) || monthlyLimit <= 0) {
    return Math.max(0, fallbackAverage);
  }
  let best = centroids[0];
  let bestD = Math.abs(monthlyLimit - best[0]);
  for (const c of centroids) {
    const d = Math.abs(monthlyLimit - c[0]);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return Math.max(0, Math.round(best[1]));
}

async function main() {
  console.log('--- TASK 2: Training data (@coldstart.test only) ---');
  const datasetDummy = await fetchDatasetDummyOnly();
  console.log('Dummy users [monthlyLimit, avgMonthlyExpense] rows:', datasetDummy.length);
  if (datasetDummy.length === 0) {
    console.error('No training data. Run: node scripts/seed-kmeans-dummy-users.js');
    process.exit(1);
  }

  const modelDummy = trainKMeansOnce(datasetDummy);

  if (datasetDummy.length < MIN_FOR_KMEANS) {
    console.log('TASK 5 EDGE CASE: n <', MIN_FOR_KMEANS, '— fallback = average expense (no centroids).');
    console.log('Fallback average expense:', modelDummy.fallbackAverage);
  } else {
    console.log('K-Means k =', modelDummy.k, 'iterations:', modelDummy.iterations, 'converged:', modelDummy.converged);
    console.log('Centroids [monthlyLimit, avgExpense] (seed=42 for reproducible test):');
    modelDummy.centroids.forEach((c, i) => console.log(`  cluster ${i}: [${c.map((x) => Math.round(x)).join(', ')}]`));
  }

  console.log('\n--- TASK 3: Cold-start predictions ---');
  console.log('A) Isolated prediction (same logic as service, dummy-only training):');
  for (const limit of TEST_LIMITS) {
    const pred = predictFromModel(limit, modelDummy);
    const near = datasetDummy.filter(([l]) => Math.abs(l - limit) <= Math.max(8000, limit * 0.25));
    const refExpenses = near.map(([, e]) => e);
    const minRef = refExpenses.length ? Math.min(...refExpenses) : null;
    const maxRef = refExpenses.length ? Math.max(...refExpenses) : null;
    console.log(JSON.stringify({
      monthlyLimit: limit,
      predictedExpense: pred,
      nonNull: pred != null && Number.isFinite(pred),
      nearbyUsersExpenseRange: minRef != null ? { min: minRef, max: maxRef } : null
    }));
  }

  console.log('\nB) Live service predictExpenseUsingKMeans (uses ALL users in DB with valid pairs):');
  for (const limit of TEST_LIMITS) {
    const pred = await predictExpenseUsingKMeans(limit);
    console.log(JSON.stringify({ monthlyLimit: limit, predictedExpense: pred, note: 'may differ if DB has extra users' }));
  }

  console.log('\n--- TASK 4 notes ---');
  console.log('- predictExpenseUsingKMeans never returns null; it returns a number (0 if no data).');
  console.log('- In production, K-Means path for *next month* is used in insights only when user has no prior-month spend history (see insights route).');
  console.log('- For clean demos, use section A or a DB with only dummy + cold-start users.');

  console.log('\n--- TASK 5: Edge case (in-memory, n < 5) ---');
  const tiny = [
    [20000, 15000],
    [25000, 18000],
    [30000, 20000],
    [35000, 22000]
  ];
  const tinyModel = trainKMeansOnce(tiny);
  const fallbackPred = predictFromModel(23000, tinyModel);
  const expectedAvg = Math.round(tiny.reduce((s, [, e]) => s + e, 0) / tiny.length);
  console.log(JSON.stringify({
    users: tiny.length,
    predictedExpense: fallbackPred,
    expectedAverageFallback: expectedAvg,
    usesAverageNotKMeans: tiny.length < MIN_FOR_KMEANS
  }));

  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
