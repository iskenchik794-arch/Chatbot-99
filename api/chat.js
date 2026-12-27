// Серверная часть: хранит ключи и пересылает сообщения в Gemini или Groq.
import { redis, count, hasRedis, today, clientIp, isOwner, MODEL_LIMITS, PER_MINUTE, PER_DAY } from './_lib.js';
const GEMINI = ['gemini-3.1-flash-lite', 'gemini-3.8-flash'];
const GROQ_TEXT = 'openai/gpt-oss-120b';
const GROQ_VISION = 'qwen/qwen3.8-27b'; // эта модель умеет смотреть картинки
const PERSONAS = {
  friendly: 'Ты Chatbot 99, дружелюбный помощник. Отвечай на языке собеседника, тепло и понятно.',
  business: 'Ты Chatbot 99, деловой помощник. Отвечай на языке собеседника, кратко и по делу.',
  joker: 'Ты Chatbot 99, весёлый помощник. Отвечай на языке собеседника, с добрым юмором, но по существу.'
};
const validImage = (img) => img && ['image/jpeg', 'image/png', 'image/webp'].includes(img.type)
  && typeof img.data === 'string' && img.data.length < 4_000_000;

// Учёт для шкал лимитов. Сбой учёта не должен ломать чат.
async function note(model, full) {
  if (!hasRedis() || !MODEL_LIMITS[model]) return;
  try {
    if (full) await redis('SET', `full:${model}`, '1', 'EX', 120);
    else await count(`use:${today()}:${model}`, 172800);
  } catch (e) { console.error(e.message); }
}

async function tooMany(req) {
  if (!hasRedis() || isOwner(req)) return '';
  const ip = clientIp(req);
  try {
    if (await count(`req:min:${ip}:${Math.floor(Date.now() / 60000)}`, 60) > PER_MINUTE) return `Не больше ${PER_MINUTE} запросов в минуту.`;
    if (await count(`req:day:${ip}:${today()}`, 86400) > PER_DAY) return `Дневной лимит (${PER_DAY} запросов) исчерпан.`;
  } catch (e) { console.error(e.message); }
  return '';
}

async function post(model, url, headers, body) {
  await note(model);
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000) // не ждём зависшую модель бесконечно
  });
  const data = await r.json().catch(() => ({}));
  if (r.status === 429) await note(model, true);
  if (!r.ok) throw Object.assign(new Error(data.error?.message || 'ошибка'), { status: r.status });
  return data;
}

async function askGemini(model, system, history) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('не задан GEMINI_API_KEY');
  const contents = history.map((m) => {
    const parts = [];
    if (m.text) parts.push({ text: m.text });
    if (m.image) parts.push({ inline_data: { mime_type: m.image.type, data: m.image.data } });
    return { role: m.role, parts };
  });
  const data = await post(
    model,
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    { 'x-goog-api-key': key },
    { system_instruction: { parts: [{ text: system }] }, contents }
  );
  const parts = data.candidates?.[0]?.content?.parts || [];
  const text = parts.filter((p) => !p.thought).map((p) => p.text || '').join('');
  if (!text) throw new Error('пустой ответ');
  return { text, by: 'Gemini' };
}

async function askGroq(system, history) {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error('не задан GROQ_API_KEY');
  // У бесплатного Groq маленький лимит токенов в минуту, поэтому берём только свежую часть беседы.
  const recent = [];
  let size = 0;
  for (const m of [...history].reverse()) {
    size += m.text.length;
    if (recent.length && (size > 8000 || recent.length >= 12)) break;
    recent.unshift(m);
  }
  const vision = recent.some((m) => m.image);
  const messages = recent.map((m) => ({
    role: m.role === 'model' ? 'assistant' : 'user',
    content: m.image
      ? [{ type: 'text', text: m.text || 'Что на картинке?' }, { type: 'image_url', image_url: { url: `data:${m.image.type};base64,${m.image.data}` } }]
      : m.text
  }));
  const name = vision ? GROQ_VISION : GROQ_TEXT;
  const data = await post(
    name,
    'https://api.groq.com/openai/v1/chat/completions',
    { Authorization: `Bearer ${key}` },
    { model: name, max_completion_tokens: 2048, messages: [{ role: 'system', content: system }, ...messages] }
  );
  const text = (data.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  if (!text) throw new Error('пустой ответ');
  return { text, by: 'Groq' };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Только POST' });
  const limited = await tooMany(req);
  if (limited) return res.status(429).json({ error: limited, code: 'limit' });
  const password = process.env.SITE_PASSWORD;
  if (password && req.headers['x-site-password'] !== encodeURIComponent(password)) {
    return res.status(401).json({ error: 'Нужен пароль' });
  }

  const { messages, model, persona, offline } = req.body || {};
  if (!Array.isArray(messages)) return res.status(400).json({ error: 'Пустой запрос' });
  const history = messages.slice(-30).map((m) => ({
    role: m?.role === 'model' ? 'model' : 'user',
    text: String(m?.text || '').slice(0, 8000),
    image: m?.role !== 'model' && validImage(m?.image) ? m.image : null
  })).filter((m) => m.text || m.image);
  while (history.length && history[0].role !== 'user') history.shift();
  if (!history.length) return res.status(400).json({ error: 'Пустой запрос' });

  const system = PERSONAS[persona] || PERSONAS.friendly;
  const gemini = GEMINI.includes(model) ? model : GEMINI[0];
  // Команда /gemini-off в чате имитирует отказ Gemini, чтобы проверить запасную модель.
  const tryGemini = () => (offline === true
    ? Promise.reject(new Error('Gemini отключён для проверки'))
    : askGemini(gemini, system, history));
  // Сначала выбранная модель, потом запасная.
  const plan = model === 'groq'
    ? [() => askGroq(system, history), tryGemini]
    : [tryGemini, () => askGroq(system, history)];

  const errors = [];
  for (const ask of plan) {
    try {
      return res.status(200).json(await ask());
    } catch (e) {
      console.error(e.status || '', e.message);
      errors.push(e);
    }
  }
  if (offline === true) {
    // Во время проверки показываем, что именно не так с Groq.
    const groq = errors[model === 'groq' ? 0 : 1];
    return res.status(502).json({ error: 'Проверка не прошла. Groq: ' + (groq.status ? 'ошибка ' + groq.status : groq.message) });
  }
  const limit = errors.some((e) => e.status === 429);
  return res.status(limit ? 429 : 502).json({
    error: limit
      ? 'Лимит бесплатных запросов исчерпан. Попробуй через пару минут.'
      : 'Ни одна модель сейчас не отвечает. Подробности в логах Vercel.'
  });
}
