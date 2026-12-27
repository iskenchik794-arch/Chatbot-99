// Сколько запросов сегодня ушло к каждой модели (только через этот сайт).
import { redis, hasRedis, today, MODEL_LIMITS } from './_lib.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!hasRedis()) return res.status(200).json({ models: null });
  try {
    const models = [];
    for (const [id, { name, day }] of Object.entries(MODEL_LIMITS)) {
      const used = Number(await redis('GET', `use:${today()}:${id}`)) || 0;
      const exhausted = Boolean(await redis('GET', `full:${id}`));
      models.push({ name, used, day, exhausted });
    }
    return res.status(200).json({ models });
  } catch (e) {
    console.error(e);
    return res.status(200).json({ models: null });
  }
}
