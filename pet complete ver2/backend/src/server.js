import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import authRouter from './routes/auth.js';
import expensesRouter from './routes/expenses.js';
import usersRouter from './routes/users.js';
import insightsRouter from './routes/insights.js';
import voiceRouter from './routes/voice.js';
import reportsRouter from './routes/reports.js';
import predictionsRouter from './routes/predictions.js';

const app = express();

app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.use('/api/auth', authRouter);
app.use('/api/expenses', expensesRouter);
app.use('/api/users', usersRouter);
app.use('/api/insights', insightsRouter);
app.use('/api/voice', voiceRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/predictions', predictionsRouter);

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Server listening on http://localhost:${PORT}`);
});



