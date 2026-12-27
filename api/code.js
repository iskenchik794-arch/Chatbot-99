// Код-пароль владельца: отправка на Gmail и проверка.
import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { redis, count, hasRedis, clientIp, makePass } from './_lib.js';

const no = (res, status, error, wait) => res.status(status).json({ error, wait });

export default async function handler(req, res) {
  if (req.method !== 'POST') return no(res, 405, 'Только POST');
  const user = process.env.GMAIL_USER;
  const appPassword = process.env.GMAIL_APP_PASSWORD;
  if (!hasRedis() || !user || !appPassword) return no(res, 503, 'Вход по коду ещё не настроен (нужны Redis и Gmail).');

  const ip = clientIp(req);
  const { action, id, code } = req.body || {};
  try {
    const locked = await redis('TTL', `lock:${ip}`);
    if (locked > 0) return no(res, 429, 'Слишком много неверных попыток.', locked);

    if (action === 'send') {
      // Защита почты от спама: пауза 2 минуты и лимиты в час и в день.
      if (await count(`mail:ip:${ip}`, 3600) > 3) return no(res, 429, 'С этого адреса код просили слишком часто. Попробуй через час.');
      if (!(await redis('SET', 'mail:pause', '1', 'NX', 'EX', 120))) {
        return no(res, 429, 'Код уже недавно отправляли.', await redis('TTL', 'mail:pause'));
      }
      if (await count('mail:hour', 3600) > 5 || await count('mail:day', 86400) > 15) {
        return no(res, 429, 'Лимит писем исчерпан. Попробуй позже.');
      }
      const newCode = String(crypto.randomInt(0, 100000)).padStart(5, '0');
      const newId = crypto.randomUUID();
      await redis('SET', `code:${newId}`, newCode, 'EX', 600);
      try {
        await nodemailer.createTransport({ service: 'gmail', auth: { user, pass: appPassword } }).sendMail({
          from: user,
          to: user, // письмо уходит только владельцу, посетитель адрес выбрать не может
          subject: 'Chatbot 99: код доступа',
          text: `Код: ${newCode}\nДействует 10 минут. Запрос пришёл с IP ${ip}.\nЕсли это был не ты, никому его не сообщай.`
        });
      } catch (e) {
        await redis('DEL', `code:${newId}`, 'mail:pause');
        throw e;
      }
      return res.status(200).json({ id: newId });
    }

    if (action === 'check') {
      if (!/^[0-9a-f-]{36}$/.test(String(id)) || !/^\d{5}$/.test(String(code))) return no(res, 400, 'Нужны 5 цифр.');
      const real = await redis('GET', `code:${id}`);
      if (!real) return no(res, 410, 'Код устарел. Запроси новый.');
      // Попытку считаем до сравнения, чтобы нельзя было слать догадки пачкой.
      const tries = await count(`tries:${id}`, 600);
      if (tries <= 3 && crypto.timingSafeEqual(Buffer.from(String(real)), Buffer.from(String(code)))) {
        await redis('DEL', `code:${id}`);
        return res.status(200).json({ pass: makePass() });
      }
      if (tries >= 3) {
        await redis('DEL', `code:${id}`);
        await redis('SET', `lock:${ip}`, '1', 'EX', 120);
        return no(res, 429, 'Три неверные попытки.', 120);
      }
      return no(res, 403, `Неверный код. Осталось попыток: ${3 - tries}.`);
    }
    return no(res, 400, 'Неизвестное действие');
  } catch (e) {
    console.error(e);
    return no(res, 502, 'Не получилось. Подробности в логах Vercel.');
  }
}
