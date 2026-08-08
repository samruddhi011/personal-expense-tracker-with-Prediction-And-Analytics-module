import 'dotenv/config';
import { predictExpenseUsingKMeans } from '../src/services/kmeansService.js';

const salary = Number(process.argv[2]) || 500_000; // cents proxy (monthlyLimit scale)
const pred = await predictExpenseUsingKMeans(salary);
console.log(JSON.stringify({ inputSalaryCents: salary, predictedExpenseCents: pred }, null, 2));
process.exit(0);
