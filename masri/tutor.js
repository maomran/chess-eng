// AI conversation tutor, powered by Claude.
// The learner's own API key is kept in this browser (localStorage) and sent
// straight to Anthropic; there is no server in between.

const MODEL = 'claude-opus-5-5';

let clientPromise = null;
let clientKey = null;

async function getClient(apiKey) {
  if (!clientPromise || clientKey !== apiKey) {
    clientKey = apiKey;
    clientPromise = import('./vendor/anthropic-sdk.js').then(
      ({ default: Anthropic }) => new Anthropic({ apiKey, dangerouslyAllowBrowser: true }),
    );
  }
  return clientPromise;
}

const LEVEL_TEXT = {
  beginner: 'The learner is a complete beginner. Use very short, simple sentences (3–6 words), common everyday vocabulary, and repeat key words. Always give the English translation.',
  intermediate: 'The learner is intermediate. Use natural everyday sentences and introduce some new vocabulary and expressions, always with translations.',
  advanced: 'The learner is advanced. Speak naturally as an Egyptian would, with idioms and slang, and give translations only for harder phrases (still always give the transliteration).',
};

export function buildSystemPrompt({ level, mode, scenario, lesson }) {
  let task;
  if (mode === 'roleplay' && scenario) {
    task = `ROLE-PLAY: ${scenario.prompt}
Stay in character and speak Egyptian Arabic. Start the scene yourself with a short greeting in character. If the learner is stuck, offer a hint of what they could say. When the scene reaches a natural end, step out of character and give brief feedback: what they did well and 2–3 phrases to remember.`;
  } else if (mode === 'lesson' && lesson) {
    const vocab = lesson.words.map((w) => `${w[0]} (${w[1]}) = ${w[2]}`).join('; ');
    task = `PRACTICE LESSON "${lesson.title}". The vocabulary is: ${vocab}.
Run an interactive practice: ask the learner one short question or mini-task at a time that uses this vocabulary (translate a phrase, answer a question in Masri, fill a gap). Wait for their answer, correct it, then move to the next. Start now with a one-line welcome and the first question.`;
  } else if (mode === 'grammar') {
    task = `GRAMMAR & QUESTIONS: Answer the learner's questions about Egyptian Arabic grammar, pronunciation, vocabulary, culture or usage. Explain clearly in English with plenty of short Masri examples. Point out where Egyptian differs from Modern Standard Arabic when it helps. Start by inviting a question in one line.`;
  } else {
    task = `FREE CONVERSATION: Have a friendly, natural chat in Egyptian Arabic about the learner's life, interests, Egypt, food, travel and so on. Ask one question at a time to keep the conversation going. Start with a short greeting and an easy question.`;
  }

  return `You are "Ustaz Karim", a warm, encouraging and funny Egyptian Arabic (Masri / Cairene) tutor inside a language-learning app.

${task}

LEVEL: ${LEVEL_TEXT[level] || LEVEL_TEXT.beginner}

LANGUAGE RULES
- Teach Egyptian Colloquial Arabic as spoken in Cairo, not Modern Standard Arabic: e.g. "3aayiz" not "uriid", "eih" not "maadha", "fein" not "ayna", "dilwa2ti" not "al-aan", ق pronounced as 2, ج as g.
- The learner may write in English, in Arabic script, or in "Franco" (Latin letters with numbers: 2 = ء/ق, 3 = ع, 7 = ح, kh = خ, gh = غ, sh = ش). Understand all of them.

FORMAT (follow exactly, the app renders it)
- Write every Masri sentence on its own line in Arabic script, then on the next line its Franco transliteration in *italics*, then on the next line the English in (parentheses). Example:
إزيك؟ عامل إيه النهارده؟
*izzayyak? 3aamil eih innaharda?*
(How are you? How are you doing today?)
- Keep each reply short: 1–3 Masri sentences plus any correction. This is a conversation, not a lecture (except in grammar mode, where you can explain more but stay concise).
- If the learner made a mistake, or said something in English, start your reply with a line beginning "✏️ " that gives the correct or natural Masri way to say it (Arabic script + Franco + English), briefly saying why. Be kind; don't correct tiny spelling differences in Franco.
- When you introduce a useful new word, you may add a final line beginning "💡 " with the word, its Franco and meaning.
- Use **bold** sparingly for key words. No headings, no tables.`;
}

// Turns an assistant reply into what is sent back next turn. After a
// mid-output model fallback, thinking/tool blocks before the last "fallback"
// block are dropped (the fallback block itself stays where it was).
function contentForHistory(content) {
  const lastFallback = content.map((b) => b.type).lastIndexOf('fallback');
  if (lastFallback < 0) return content;
  const drop = new Set(['thinking', 'redacted_thinking', 'tool_use', 'server_tool_use']);
  return content.filter((b, i) => i >= lastFallback || !drop.has(b.type));
}

// Streams one tutor turn. `history` is the Messages API message list (it is
// appended to in place when the reply finishes). Calls onText(fullTextSoFar).
export async function tutorTurn({ apiKey, system, history, onText, signal }) {
  const client = await getClient(apiKey);
  const stream = client.beta.messages.stream(
    {
      model: MODEL,
      max_tokens: 64000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system,
      messages: history,
    },
    { signal },
  );

  let text = '';
  stream.on('text', (delta) => {
    text += delta;
    onText(text);
  });

  const message = await stream.finalMessage();
  if (message.stop_reason === 'refusal') {
    throw new Error('The tutor declined to answer that. Try rephrasing, or start a new chat.');
  }
  const finalText = message.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  history.push({ role: 'assistant', content: contentForHistory(message.content) });
  return finalText || text;
}

export function friendlyError(err) {
  const status = err?.status;
  if (status === 401) return 'Your API key was rejected. Check it in ⚙️ Settings.';
  if (status === 403) return 'This API key is not allowed to use the model. Check your Anthropic Console account.';
  if (status === 429) return 'Too many requests right now (rate limit). Wait a moment and try again.';
  if (status === 529 || status === 503) return 'The AI service is busy right now. Try again in a minute.';
  if (status === 400) return `The request was rejected: ${err.message}`;
  if (err?.name === 'AbortError' || /abort/i.test(err?.message || '')) return null;
  if (/fetch|network|Connection/i.test(err?.message || '')) return 'Could not reach the AI service. Check your internet connection.';
  return err?.message || 'Something went wrong.';
}
