const $ = (id) => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let chats = load('chatbot-99s', []);
let current;
let busy = false;

function newChat() {
  current = chats.find((c) => !c.messages.length);
  if (!current) {
    current = { title: 'Новый чат', messages: [] };
    chats.unshift(current);
  }
  render();
}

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

function bubble(role, text, error) {
  const row = document.createElement('div');
  row.className = 'row' + (role === 'user' ? ' me' : '');
  const box = document.createElement('div');
  box.className = 'msg' + (error ? ' err' : '');
  const who = document.createElement('div');
  who.className = 'who';
  who.textContent = role === 'user' ? 'Ты' : 'Chatbot 99';
  const body = document.createElement('div');
  body.className = 'txt';
  format(body, text);
  box.append(who, body);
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
  current.messages.forEach((m) => bubble(m.role, m.text));
}

const show = (view) => { $('app').dataset.view = view; };

function setBusy(on) {
  busy = on;
  $('send').disabled = on;
  $('status').textContent = on ? 'Бот печатает…' : 'Готов';
}

async function send(text) {
  text = text.trim();
  if (!text || busy) return;
  const chat = current;
  if (!chat.messages.length) chat.title = text.slice(0, 30);
  chat.messages.push({ role: 'user', text });
  $('input').value = '';
  show('chat');
  render();
  setBusy(true);
  try {
    let password = load('aero-pass', '');
    let res, data;
    for (let attempt = 0; attempt < 2; attempt++) {
      res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-site-password': encodeURIComponent(password) },
        body: JSON.stringify({ messages: chat.messages, model: $('model').value, persona: $('persona').value })
      });
      data = await res.json().catch(() => ({ error: 'Сервер не отвечает (' + res.status + ')' }));
      if (res.status !== 401 || attempt) break;
      password = prompt('Пароль от чата:') || '';
      save('aero-pass', password);
    }
    if (!res.ok) throw new Error(data.error || 'Ошибка ' + res.status);
    chat.messages.push({ role: 'model', text: data.text });
    save('chatbot-99s', chats);
    render();
  } catch (e) {
    chat.messages.pop();
    render();
    bubble('model', e.message, true);
    $('input').value = text;
  } finally {
    setBusy(false);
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
  if (busy || !confirm('Удалить этот чат?')) return;
  chats = chats.filter((c) => c !== current);
  save('chatbot-99s', chats);
  chats.length ? (current = chats[0], render()) : newChat();
};
for (const id of ['model', 'persona']) {
  $(id).value = load('aero-' + id, $(id).value);
  $(id).onchange = () => save('aero-' + id, $(id).value);
}
$('fx').checked = load('aero-fx', true);
$('fx').onchange = () => { save('aero-fx', $('fx').checked); $('app').classList.toggle('off', !$('fx').checked); };
$('fx').onchange();
const tick = () => { $('clock').textContent = new Date().toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' }); };
tick();
setInterval(tick, 10000);
newChat();
