import { parseVoiceTranscript } from '../src/services/voiceParseService.js';

const samples = [
  'spent 250 rupees on food at dominos',
  'paid rs 50 for uber ride',
  'electricity bill 1200'
];

for (const text of samples) {
  console.log(text, '=>', parseVoiceTranscript(text));
}
