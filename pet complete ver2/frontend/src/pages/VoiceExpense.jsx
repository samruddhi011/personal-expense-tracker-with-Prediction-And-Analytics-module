import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { confirmVoiceSession, createVoiceSession } from '../services/api.js';

const CATEGORIES = [
  'FOOD',
  'TRANSPORT',
  'RENT',
  'ENTERTAINMENT',
  'UTILITIES',
  'HEALTH',
  'SHOPPING',
  'OTHER'
];

function getSpeechRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  return SpeechRecognition ? new SpeechRecognition() : null;
}

export default function VoiceExpense() {
  const navigate = useNavigate();
  const recognitionRef = useRef(null);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [session, setSession] = useState(null);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('FOOD');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [parseWarning, setParseWarning] = useState('');
  const [speechSupported, setSpeechSupported] = useState(true);

  useEffect(() => {
    const recognition = getSpeechRecognition();
    if (!recognition) {
      setSpeechSupported(false);
      return;
    }

    recognition.lang = 'en-IN';
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let text = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        text += event.results[i][0].transcript;
      }
      setTranscript(text.trim());
    };

    recognition.onerror = (event) => {
      setError(event.error === 'not-allowed' ? 'Microphone permission denied' : `Speech error: ${event.error}`);
      setListening(false);
    };

    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;

    return () => {
      recognition.stop();
    };
  }, []);

  function startListening() {
    setError('');
    setParseWarning('');
    setSession(null);
    const recognition = recognitionRef.current;
    if (!recognition) {
      setError('Speech recognition is not supported in this browser. Type your expense instead.');
      return;
    }
    setTranscript('');
    setListening(true);
    recognition.start();
  }

  function stopListening() {
    recognitionRef.current?.stop();
    setListening(false);
  }

  async function handleParse() {
    const text = transcript.trim();
    if (text.length < 3) {
      setError('Say or type at least a few words, e.g. "spent 250 rupees on food at dominos"');
      return;
    }

    setLoading(true);
    setError('');
    setParseWarning('');
    try {
      const res = await createVoiceSession({
        transcriptText: text,
        sttProvider: speechSupported ? 'browser-web-speech' : 'manual-text'
      });
      const s = res.session;
      setSession(s);
      setParseWarning(res.parseWarning || '');
      setAmount(s.draftAmountCents ? (s.draftAmountCents / 100).toFixed(2) : '');
      setDescription(s.draftDescription || '');
      setCategory(s.draftCategory || 'OTHER');
      setDate(s.draftDate ? new Date(s.draftDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to parse voice entry');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm(e) {
    e.preventDefault();
    if (!session?.id) {
      setError('Parse your voice entry first');
      return;
    }

    const amountCents = Math.round(parseFloat(amount || '0') * 100);
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      setError('Enter a valid amount');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await confirmVoiceSession(session.id, {
        amountCents,
        description,
        category,
        date
      });
      if (res.exceeded) {
        alert(`Monthly limit exceeded! Current total: ₹${(res.monthTotalCents / 100).toFixed(2)}`);
      }
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save expense');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-4">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="text-blue-600 hover:text-blue-800 mb-4"
        >
          ← Back to Dashboard
        </button>
      </div>

      <div className="bg-white p-6 rounded shadow space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Voice Expense Entry</h1>
          <p className="text-sm text-gray-600 mt-1">
            Speak naturally, e.g. &quot;spent 250 rupees on food at dominos&quot;. Review and confirm before saving.
          </p>
        </div>

        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        {parseWarning ? <p className="text-sm text-amber-700">{parseWarning}</p> : null}

        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={listening ? stopListening : startListening}
              disabled={!speechSupported || loading}
              className="bg-indigo-600 text-white px-4 py-2 rounded hover:bg-indigo-700 disabled:opacity-60"
            >
              {listening ? 'Stop listening' : 'Start microphone'}
            </button>
            <button
              type="button"
              onClick={handleParse}
              disabled={loading || transcript.trim().length < 3}
              className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-60"
            >
              {loading ? 'Processing...' : 'Parse transcript'}
            </button>
          </div>

          {!speechSupported ? (
            <p className="text-sm text-gray-500">Microphone STT unavailable — type your expense below.</p>
          ) : null}

          <label className="block text-sm font-medium">Transcript</label>
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            rows={3}
            className="w-full border rounded px-3 py-2"
            placeholder="spent 250 rupees on food at dominos"
          />
        </div>

        {session ? (
          <form onSubmit={handleConfirm} className="space-y-4 border-t pt-4">
            <h2 className="text-lg font-medium">Confirm expense</h2>
            {session.aiConfidence != null ? (
              <p className="text-xs text-gray-500">
                AI category confidence: {Math.round(session.aiConfidence * 100)}%
                {session.draftCategory ? ` · suggested ${session.draftCategory}` : ''}
              </p>
            ) : null}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm mb-1">Date</label>
                <input
                  required
                  type="date"
                  value={date}
                  max={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full border rounded px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-sm mb-1">Amount (₹)</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full border rounded px-3 py-2"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm mb-1">Description</label>
                <input
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full border rounded px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-sm mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full border rounded px-3 py-2"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 disabled:opacity-60"
            >
              {loading ? 'Saving...' : 'Confirm & add expense'}
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
