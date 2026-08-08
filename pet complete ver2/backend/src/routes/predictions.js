import { Router } from 'express';
import { getNextMonthPrediction } from '../services/predictionService.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/next-month', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const prediction = await getNextMonthPrediction(userId);
    return res.json(prediction);
  } catch (error) {
    console.error('Prediction error:', error);
    return res.status(500).json({ error: 'Failed to generate prediction' });
  }
});

export default router;
