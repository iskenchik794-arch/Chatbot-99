// Серверная часть: хранит ключ и пересылает сообщения в Gemini.
const MODELS = ['gemini-3.8-flash', 'gemini-3.1-flash-lite'];
const PERSONAS = {
  friendly: 'Ты Chatbot 99, дружелюбный помощник. Отвечай на языке собеседника, тепло и понятно.',
  business: 'Ты Chatbot 99, деловой помощник. Отвечай на языке собеседника, кратко и по делу.',
  joker: 'Ты Chatbot 99, весёлый помощник. Отвечай на языке собеседника, с добрым юмором, но по существу.'
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Только POST' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: 'На сервере не задан GEMINI_API_KEY' });

  const password = process.env.SITE_PASSWORD;
  if (password && req.headers['x-site-password'] !== encodeURIComponent(password)) {
    return res.status(401).json({ error: 'Нужен пароль' });
  }

  const { messages, model, persona } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'Пустой запрос' });
  }
  const contents = messages.slice(-30).map((m) => {
    const parts = [];
    const text = String((m && m.text) || '').slice(0, 8000);
    if (text) parts.push({ text });
    const img = m && m.role !== 'model' && m.image;
    if (img && ['image/jpeg', 'image/png', 'image/webp'].includes(img.type) && typeof img.data === 'string' && img.data.length < 4_000_000) {
      parts.push({ inline_data: { mime_type: img.type, data: img.data } });
    }
    return { role: m && m.role === 'model' ? 'model' : 'user', parts };
  }).filter((c) => c.parts.length);
  while (contents.length && contents[0].role !== 'user') contents.shift();
  if (!contents.length) return res.status(400).json({ error: 'Пустой запрос' });

  const id = MODELS.includes(model) ? model : MODELS[0];
  try {
    // При перегрузке (500/503) повторяем запрос, затем пробуем запасную модель.
    const backup = MODELS.find((m) => m !== id);
    let r, data;
    for (const [attempt, name] of [id, id, backup].entries()) {
      if (attempt) await new Promise((done) => setTimeout(done, 1500));
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${name}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: PERSONAS[persona] || PERSONAS.friendly }] },
          contents
        })
      });
      data = await r.json().catch(() => ({}));
      if (r.status !== 500 && r.status !== 503) break;
    }
    if (!r.ok) {
      console.error(r.status, data.error && data.error.message);
      const error = r.status === 429
        ? 'Лимит бесплатных запросов исчерпан. Попробуй позже или выбери другую модель.'
        : r.status === 503
          ? 'Модели Gemini сейчас перегружены. Попробуй через пару минут.'
          : `Gemini вернул ошибку ${r.status}. Подробности в логах Vercel.`;
      return res.status(r.status).json({ error });
    }
    const parts = data.candidates?.[0]?.content?.parts || [];
    const text = parts.filter((p) => !p.thought).map((p) => p.text || '').join('');
    return res.status(200).json({ text: text || 'Модель не дала ответа. Попробуй переформулировать.' });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ error: 'Не удалось связаться с Gemini' });
  }
}
