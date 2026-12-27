// Общие настройки и помощники. Файл с "_" в начале не открывается как адрес сайта.
import crypto from 'node:crypto';

// Сколько запросов в день показывает шкала. Это примерные числа:
// замени на те, что видишь в своих кабинетах Google AI Studio и Groq.
export const MODEL_LIMITS = {
  'gemini-3.1-flash-lite': { name: 'Flash-Lite', day: 500 },
  'gemini-3.8-flash': { name: '3.8 Flash', day: 20 },
  'openai/gpt-oss-120b': { name: 'Groq GPT-OSS', day: 100 },
  'qwen/qwen3.8-27b': { name: 'Groq Qwen (фото)', day: 100 }
};
// Ограничения для одного посетителя.
export const PER_MINUTE = 5;
export const PER_DAY = 50;

const redisUrl = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const redisToken = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const hasRedis = () => Boolean(redisUrl() && redisToken());

export async function redis(...command) {
  const r = await fetch(redisUrl(), {
    method: 'POST',
    headers: { Authorization: `Bearer ${redisToken()}` },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(5000)
  });
  const data = await r.json();
  if (!r.ok || data.error) throw new Error('Redis: ' + (data.error || r.status));
  return data.result;
}

// Счётчик, который сам исчезает через ttl секунд.
export async function count(key, ttl) {
  const n = await redis('INCR', key);
  if (n === 1) await redis('EXPIRE', key, ttl);
  return n;
}

export const today = () => new Date().toISOString().slice(0, 10);
export const clientIp = (req) => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();

// Пропуск владельца: выдаётся после верного кода и живёт 30 минут.
const secret = () => process.env.ADMIN_SECRET || process.env.GMAIL_APP_PASSWORD;
const sign = (text) => crypto.createHmac('sha256', secret()).update(text).digest('hex');
export function makePass() {
  const until = Date.now() + 30 * 60 * 1000;
  return `${until}.${sign(String(until))}`;
}
export function isOwner(req) {
  const [until, mac] = String(req.headers['x-admin'] || '').split('.');
  if (!secret() || !mac || !(Number(until) > Date.now())) return false;
  const good = sign(until);
  return mac.length === good.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good));
}
