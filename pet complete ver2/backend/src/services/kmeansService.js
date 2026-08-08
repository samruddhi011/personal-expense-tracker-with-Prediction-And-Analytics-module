import { kmeans } from 'ml-kmeans';
import { prisma } from '../prisma.js';

const CLUSTER_COUNT = 3;
const MIN_DATASET_SIZE = 5;
const CACHE_TTL_MS = 10 * 60 * 1000;
const MIN_LIMIT_FOR_CLUSTERING = 10000;
const MAX_LIMIT_FOR_CLUSTERING = 200000;

let cachedModel = null;

function safeNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function buildSignature(dataset) {
  const aggregate = dataset.reduce((acc, [salary, expense]) => {
    acc.salary += salary;
    acc.expense += expense;
    return acc;
  }, { salary: 0, expense: 0 });
  return `${dataset.length}:${Math.round(aggregate.salary)}:${Math.round(aggregate.expense)}`;
}

async function fetchTrainingDataset() {
  const rows = await prisma.user.findMany({
    select: { monthlyLimit: true, avgMonthlyExpense: true }
  });

  return rows
    .map((row) => [safeNumber(row.monthlyLimit), safeNumber(row.avgMonthlyExpense)])
    .filter(([salary, expense]) => (
      salary != null &&
      expense != null &&
      salary >= MIN_LIMIT_FOR_CLUSTERING &&
      salary <= MAX_LIMIT_FOR_CLUSTERING &&
      expense > 0
    ));
}

function trainModel(dataset) {
  const signature = buildSignature(dataset);
  const fallbackAverage = Math.round(
    dataset.reduce((sum, [, expense]) => sum + expense, 0) / dataset.length
  );

  if (dataset.length < MIN_DATASET_SIZE) {
    cachedModel = {
      signature,
      trainedAt: Date.now(),
      fallbackAverage,
      useLimitFallback: true,
      centroids: null
    };
    return cachedModel;
  }

  const result = kmeans(dataset, CLUSTER_COUNT);
  // ml-kmeans returns centroids as [[salary, expense], ...] arrays directly
  const centroids = result.centroids;
  cachedModel = {
    signature,
    trainedAt: Date.now(),
    fallbackAverage,
    useLimitFallback: false,
    centroids
  };
  return cachedModel;
}

async function getModel() {
  const dataset = await fetchTrainingDataset();
  if (!dataset.length) {
    return {
      useLimitFallback: true,
      fallbackAverage: 0,
      centroids: null
    };
  }

  const signature = buildSignature(dataset);
  const isFresh = cachedModel && (Date.now() - cachedModel.trainedAt) < CACHE_TTL_MS;
  const canReuse = isFresh && cachedModel.signature === signature;
  if (canReuse) return cachedModel;
  return trainModel(dataset);
}

export async function predictExpenseUsingKMeans(userSalary) {
  const salary = safeNumber(userSalary);
  const model = await getModel();

  if (salary == null || salary <= 0) {
    return 0;
  }

  if (model.useLimitFallback || !model.centroids) {
    return Math.max(0, Math.round(salary * 0.6));
  }

  if (!model.centroids.length) {
    return Math.max(0, Math.round(model.fallbackAverage || 0));
  }

  let bestCentroid = model.centroids[0];
  let bestDistance = Math.abs(salary - safeNumber(bestCentroid?.[0]));

  for (const centroid of model.centroids) {
    const centroidSalary = safeNumber(centroid?.[0]);
    if (centroidSalary == null) continue;
    const distance = Math.abs(salary - centroidSalary);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestCentroid = centroid;
    }
  }

  const centroidSalary = safeNumber(bestCentroid?.[0]);
  const centroidExpense = safeNumber(bestCentroid?.[1]);
  let predictedExpense = centroidExpense ?? model.fallbackAverage ?? 0;

  // Keep nearest-centroid logic, but scale inside that cluster so prediction changes with monthlyLimit.
  if (centroidSalary != null && centroidSalary > 0 && centroidExpense != null) {
    predictedExpense = centroidExpense * (salary / centroidSalary);
  }

  return Math.max(0, Math.round(predictedExpense));
}

