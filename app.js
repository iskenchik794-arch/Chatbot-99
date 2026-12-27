const $ = (id) => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
// Картинки не сохраняются в браузере, чтобы не переполнить память.
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v, (key, value) => (key === 'image' ? undefined : value))); } catch {} };

let chats = load('chatbot-99s', []);
let current;
let trash = load('chatbot-99-trash', []);
let picture = null;
let geminiOff = false; // проверка запасной модели, сбрасывается при обновлении страницы
let tokens = load('chatbot-99-tokens', 30);
function addTokens(n) {
  tokens = Math.max(0, tokens + n);
  save('chatbot-99-tokens', tokens);
  $('tokens').textContent = 'Токены: ' + tokens;
}
let busy = false;

function newChat() {
  current = chats.find((c) => !c.messages.length);
  if (!current) {
    current = { title: 'Новый чат', messages: [] };
    chats.unshift(current);
  }
  render();
}

// Звуки синтезируются прямо в браузере, аудиофайлы не нужны.
let audio;
function play(notes) {
  if (!$('sound').checked) return;
  try {
    audio ??= new AudioContext();
    audio.resume();
    for (const [freq, start, length] of notes) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const t = audio.currentTime + start;
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + length);
    }
  } catch {}
}
const sounds = {
  boot: [[196, 0, 2.6], [392, 0.1, 1.2], [494, 0.35, 1.2], [587, 0.6, 1.4], [784, 0.95, 1.9], [988, 1.2, 1.7]],
  send: [[660, 0, 0.12]],
  answer: [[784, 0, 0.18], [1047, 0.12, 0.28]],
  error: [[220, 0, 0.4], [156, 0.18, 0.6]]
};

let crashedAt = 0;
function crash(message, head = 'Произошла критическая ошибка. Твой текст не потерялся.') {
  $('bsod-head').textContent = head;
  $('bsod-text').textContent = message;
  $('bsod').hidden = false;
  $('bsod').focus();
  crashedAt = Date.now();
  play(sounds.error);
}
function recover() {
  if (Date.now() - crashedAt < 600) return;
  $('bsod').hidden = true;
  $('input').focus();
}
$('bsod').onclick = recover;
document.addEventListener('keydown', (e) => {
  if (!$('bsod').hidden && !e.repeat) { e.preventDefault(); recover(); }
}, true);
window.addEventListener('error', (e) => crash(e.message));

window.addEventListener('unhandledrejection', (e) => crash(String(e.reason)));
$('start').onclick = () => { $('boot').hidden = true; play(sounds.boot); $('input').focus(); };
$('start').focus();

// Простое оформление ответа: блоки кода и жирный текст. HTML из ответа не выполняется.
function format(el, text) {
  text.split('```').forEach((chunk, i) => {
    if (i % 2) {
      const pre = document.createElement('pre');
      pre.textContent = chunk.replace(/^[\w+-]*\n/, '');
      el.append(pre);
    } else {
      chunk.split('**').forEach((part, j) => {
        const node = document.createElement(j % 2 ? 'b' : 'span');
        node.textContent = part;
        el.append(node);
      });
    }
  });
}

function bubble(role, text, error, image, via) {
  const row = document.createElement('div');
  row.className = 'row' + (role === 'user' ? ' me' : '');
  const box = document.createElement('div');
  box.className = 'msg' + (error ? ' err' : '');
  const who = document.createElement('div');
  who.className = 'who';
  who.textContent = role === 'user' ? 'Ты' : 'Chatbot 99' + (via ? ' · ' + via : '');
  const body = document.createElement('div');
  body.className = 'txt';
  if (image) {
    const img = document.createElement('img');
    img.src = `data:${image.type};base64,${image.data}`;
    img.alt = 'Отправленная картинка';
    body.append(img);
  }
  format(body, text);
  box.append(who, body);
  if (role === 'model' && !error) {
    const copy = document.createElement('button');
    copy.className = 'copy';
    copy.textContent = 'Копировать';
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(text); copy.textContent = 'Скопировано'; }
      catch { copy.textContent = 'Не получилось'; }
    };
    box.append(copy);
  }
  row.append(box);
  $('log').append(row);
  $('log').scrollTop = $('log').scrollHeight;
}

function render() {
  $('chats').replaceChildren(...chats.map((c) => {
    const b = document.createElement('button');
    b.textContent = c.title;
    if (c === current) b.setAttribute('aria-current', 'true');
    b.onclick = () => { if (busy) return; current = c; show('chat'); render(); };
    return b;
  }));
  $('title').textContent = 'Chatbot 99 — ' + current.title;
  $('log').replaceChildren();
  bubble('model', 'Привет! Я твой помощник. О чём поговорим?');
  current.messages.forEach((m) => bubble(m.role, m.text, false, m.image, m.via));
}

const show = (view) => { $('app').dataset.view = view; };

function setBusy(on) {
  busy = on;
  $('send').disabled = on;
  $('status').textContent = on ? 'Бот печатает…' : geminiOff ? 'Готов · Gemini отключён для проверки' : 'Готов';
}

async function send(text) {
  listening?.abort();
  text = text.trim();
  const image = picture;
  if (!text && image) text = 'Что на этой картинке?';
  if (!text || busy) return;
  const command = text.toLowerCase();
  if (command === '/gemini-off' || command === '/gemini-on') {
    geminiOff = command === '/gemini-off';
    $('input').value = '';
    setBusy(false);
    show('chat');
    bubble('model', geminiOff
      ? 'Проверка включена: Gemini «отключён». Напиши что-нибудь, ответить должен Groq. Вернуть: /gemini-on'
      : 'Gemini снова включён.', true);
    return;
  }
  if (tokens < 1 && !ownerPass && text !== '/bsod') {
    $('status').textContent = 'Токены кончились. Выиграй в «Дурака», чтобы получить ещё';
    openWindow('durak', ...APPS.durak);
    return;
  }
  const chat = current;
  if (!chat.messages.length) chat.title = text.slice(0, 30);
  chat.messages.push(image ? { role: 'user', text, image } : { role: 'user', text });
  setPicture(null);
  $('input').value = '';
  show('chat');
  render();
  setBusy(true);
  play(sounds.send);
  if (text === '/bsod') {
    chat.messages.pop();
    setBusy(false);
    render();
    return crash('Проверка синего экрана. Всё в порядке :)');
  }
  try {
    let password = load('aero-pass', '');
    let res, data;
    for (let attempt = 0; attempt < 2; attempt++) {
      res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-site-password': encodeURIComponent(password), 'x-admin': ownerPass },
        body: JSON.stringify({ messages: lastImageOnly(chat.messages), model: $('model').value, persona: $('persona').value, offline: geminiOff })
      });
      data = await res.json().catch(() => ({ error: 'Сервер не отвечает (' + res.status + ')' }));
      if (res.status !== 401 || attempt) break;
      password = prompt('Пароль от чата:') || '';
      save('aero-pass', password);
    }
    if (data.code === 'limit') {
      chat.messages.pop();
      render();
      $('input').value = text;
      setPicture(image);
      lockWindow(data.error + ' Обойти может только владелец.');
      return;
    }
    if (!res.ok) throw new Error(data.error || 'Ошибка ' + res.status);
    chat.messages.push({ role: 'model', text: data.text, via: data.by });
    if (!ownerPass) addTokens(-1);
    save('chatbot-99s', chats);
    render();
    play(sounds.answer);
  } catch (e) {
    chat.messages.pop();
    render();
    crash(e.message);
    $('input').value = text;
    setPicture(image);
  } finally {
    setBusy(false);
    refreshUsage();
  }
}

$('form').onsubmit = (e) => { e.preventDefault(); send($('input').value); };
$('input').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send($('input').value); }
};
document.querySelectorAll('[data-new]').forEach((b) => b.onclick = () => { if (!busy) { show('chat'); newChat(); } });
document.querySelectorAll('[data-idea]').forEach((b) => b.onclick = () => send(b.dataset.idea));
document.querySelectorAll('.tabs [data-view]').forEach((b) => b.onclick = () => show(b.dataset.view));
$('del').onclick = () => {
  if (busy) return;
  if (current.messages.length) {
    trash = [current, ...trash].slice(0, 20);
    save('chatbot-99-trash', trash);
  }
  chats = chats.filter((c) => c !== current);
  save('chatbot-99s', chats);
  chats.length ? (current = chats[0], render()) : newChat();
};
function restoreChat(chat) {
  if (busy) return;
  trash = trash.filter((c) => c !== chat);
  chats.unshift(chat);
  current = chat;
  save('chatbot-99-trash', trash);
  save('chatbot-99s', chats);
  render();
}
function emptyTrash() {
  trash = [];
  save('chatbot-99-trash', trash);
}

function lastImageOnly(messages) {
  const last = messages.findLastIndex((m) => m.image);
  return messages.map(({ role, text, image }, i) => (i === last ? { role, text, image } : { role, text }));
}

function setPicture(image) {
  picture = image;
  $('preview').hidden = !image;
  if (image) $('thumb').src = `data:${image.type};base64,${image.data}`;
}
$('pick').onclick = () => $('file').click();
$('unpick').onclick = () => setPicture(null);
$('file').onchange = async () => {
  const file = $('file').files[0];
  $('file').value = '';
  if (!file) return;
  try {
    // Уменьшаем картинку, чтобы она быстро отправлялась.
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    setPicture({ type: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.85).split(',')[1] });
  } catch {
    crash('Не удалось открыть картинку. Попробуй JPG или PNG.');
  }
};

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let listening = null;
if (!Recognition) $('mic').hidden = true;
$('mic').onclick = () => {
  if (listening) return listening.stop();
  const rec = new Recognition();
  const before = $('input').value;
  rec.lang = 'ru-RU';
  rec.interimResults = true;
  rec.onresult = (e) => {
    $('input').value = (before + ' ' + [...e.results].map((r) => r[0].transcript).join('')).trim();
  };
  rec.onerror = (e) => {
    $('status').textContent = e.error === 'not-allowed' ? 'Разреши доступ к микрофону' : 'Не расслышал, попробуй ещё раз';
  };
  rec.onend = () => { listening = null; $('mic').classList.remove('on'); $('mic').textContent = 'Голос'; };
  listening = rec;
  $('mic').classList.add('on');
  $('mic').textContent = 'Стоп';
  rec.start();
};

for (const id of ['model', 'persona']) {
  $(id).value = load('aero-' + id, $(id).value);
  $(id).onchange = () => save('aero-' + id, $(id).value);
}
$('sound').checked = load('aero-sound', true);
$('sound').onchange = () => save('aero-sound', $('sound').checked);
$('fx').checked = load('aero-fx', true);
$('fx').onchange = () => { save('aero-fx', $('fx').checked); $('app').classList.toggle('off', !$('fx').checked); };
$('fx').onchange();
const tick = () => { $('clock').textContent = new Date().toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' }); };
addTokens(0);
tick();
setInterval(tick, 10000);
newChat();
