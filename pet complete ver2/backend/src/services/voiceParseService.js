const CATEGORY_KEYWORDS = [
  { category: 'FOOD', words: ['food', 'lunch', 'dinner', 'breakfast', 'grocery', 'restaurant', 'cafe', 'coffee', 'dominos', 'zomato', 'swiggy'] },
  { category: 'TRANSPORT', words: ['uber', 'ola', 'taxi', 'bus', 'metro', 'fuel', 'petrol', 'diesel', 'transport', 'cab', 'auto'] },
  { category: 'RENT', words: ['rent', 'house rent', 'landlord'] },
  { category: 'ENTERTAINMENT', words: ['movie', 'netflix', 'spotify', 'game', 'entertainment', 'concert'] },
  { category: 'UTILITIES', words: ['electricity', 'water bill', 'internet', 'wifi', 'utility', 'utilities', 'phone bill'] },
  { category: 'HEALTH', words: ['medicine', 'pharmacy', 'doctor', 'hospital', 'health', 'gym'] },
  { category: 'SHOPPING', words: ['shopping', 'amazon', 'flipkart', 'clothes', 'mall'] }
];

const VALID_CATEGORIES = new Set([
  'FOOD', 'TRANSPORT', 'RENT', 'ENTERTAINMENT', 'UTILITIES', 'HEALTH', 'SHOPPING', 'OTHER'
]);

function normalizeText(text = '') {
  return String(text).trim().toLowerCase();
}

function extractAmountCents(text) {
  const rupeeMatch = text.match(/(?:rs\.?|inr|₹)\s*(\d+(?:\.\d{1,2})?)/i);
  if (rupeeMatch) {
    return Math.round(parseFloat(rupeeMatch[1]) * 100);
  }

  const rupeesWordMatch = text.match(/(\d+(?:\.\d{1,2})?)\s*(?:rupees|rs|inr)/i);
  if (rupeesWordMatch) {
    return Math.round(parseFloat(rupeesWordMatch[1]) * 100);
  }

  const spentMatch = text.match(/(?:spent|paid|pay|cost|amount)\s*(?:of\s*)?(\d+(?:\.\d{1,2})?)/i);
  if (spentMatch) {
    return Math.round(parseFloat(spentMatch[1]) * 100);
  }

  const loneNumber = text.match(/\b(\d+(?:\.\d{1,2})?)\b/);
  if (loneNumber) {
    return Math.round(parseFloat(loneNumber[1]) * 100);
  }

  return null;
}

function suggestCategory(text) {
  let bestCategory = 'OTHER';
  let bestScore = 0;

  for (const entry of CATEGORY_KEYWORDS) {
    let hits = 0;
    for (const word of entry.words) {
      if (text.includes(word)) hits += 1;
    }
    if (hits > bestScore) {
      bestScore = hits;
      bestCategory = entry.category;
    }
  }

  const confidence = bestScore > 0 ? Math.min(0.95, 0.55 + bestScore * 0.15) : 0.35;
  return { category: bestCategory, confidence };
}

function buildDescription(text, category) {
  const cleaned = text
    .replace(/(?:spent|paid|pay)\s*(?:of\s*)?\d+(?:\.\d{1,2})?/gi, '')
    .replace(/(?:rs\.?|inr|₹)\s*\d+(?:\.\d{1,2})?/gi, '')
    .replace(/\d+(?:\.\d{1,2})?\s*(?:rupees|rs|inr)/gi, '')
    .replace(/\b(for|on|at|in)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length >= 3) return cleaned.slice(0, 200);
  return `${category.toLowerCase()} expense`;
}

export function parseVoiceTranscript(transcriptText) {
  const text = normalizeText(transcriptText);
  if (!text) {
    return {
      draftAmountCents: null,
      draftDescription: null,
      draftCategory: 'OTHER',
      aiConfidence: 0,
      error: 'Empty transcript'
    };
  }

  const draftAmountCents = extractAmountCents(text);
  const { category, confidence } = suggestCategory(text);
  const draftDescription = buildDescription(text, category);

  return {
    draftAmountCents,
    draftDescription,
    draftCategory: VALID_CATEGORIES.has(category) ? category : 'OTHER',
    aiConfidence: confidence,
    error: draftAmountCents ? null : 'Could not detect amount. Please enter it manually.'
  };
}
